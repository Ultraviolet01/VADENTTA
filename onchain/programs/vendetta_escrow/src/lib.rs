//! VENDETTA escrow: two players lock equal SOL stakes, the match state is delegated to a
//! MagicBlock Ephemeral Rollup while they fight, both report the result there (zero fee),
//! and the program commits + undelegates the match back to Solana. `settle` then pays the
//! pot to the winner from the vault, or refunds both stakes if the reports disagree.
//!
//! v5: PvP winners are decided by the program from the rollup move log (like AI matches), with a
//! per-second damage cap, and `claim_silence` awards the match to the live side when the other
//! has sent nothing for 15 s. The report/forfeit path below remains as a fallback.
//!
//! Fallback trust model: the fight runs in the clients, so the winner is decided by the two
//! players' reports. Matching reports pay the winner; mismatched reports refund both.
//! Leaving costs your stake: once one player has reported, the other has FORFEIT_WINDOW
//! to report too; after that anyone can `claim_forfeit` and the single report decides the
//! match. If nobody reports at all, `expire_match` refunds both after FIGHT_WINDOW.
use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;

declare_id!("9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7");

pub const MATCH_SEED: &[u8] = b"match";
pub const VAULT_SEED: &[u8] = b"vault";
pub const MIN_STAKE: u64 = 10_000_000; // 0.01 SOL
pub const MAX_STAKE: u64 = 1_000_000_000_000_000; // 1,000,000 SOL: effectively no cap, bounded by the wallet balance
pub const JOIN_WINDOW: i64 = 60 * 30; // A can cancel if nobody joins within 30 min
pub const FIGHT_WINDOW: i64 = 60 * 30; // after this, a match nobody reported can be refunded
pub const FORFEIT_WINDOW: i64 = 60 * 3; // after the first report, the silent player has this long
pub const HOUSE_SEED: &[u8] = b"house";
pub const AI_MAX_STAKE: u64 = 1_000_000_000; // 1 SOL against the AI (for now)
pub const REFEREE_WINDOW: i64 = 60 * 60 * 24; // referee silent this long after an AI decision -> full refund
pub const SILENCE_WINDOW: i64 = 15; // PvP: a side silent this long mid-fight forfeits (claim_silence)
pub const MAX_DPS: u32 = 40; // PvP: plausibility cap on damage a side can log per second of fight
pub const HP: u8 = 100;
pub const ROUNDS_TO_WIN: u8 = 2;
pub const MAX_HIT: u8 = 40; // no single move deals more
pub const MAX_HEAL: u8 = 25;
pub const MODE_PVP: u8 = 0;
pub const MODE_AI: u8 = 1;
// log_move kinds
pub const MV_ATTACK: u8 = 0; // swing started (value = move index)
pub const MV_HIT: u8 = 1; // landed (value = damage dealt to the other side)
pub const MV_BLOCK: u8 = 2; // blocked (value = chip damage)
pub const MV_POWER: u8 = 3; // power used (value = power index)
pub const MV_HEAL: u8 = 4; // healed self (value = hp)

#[ephemeral]
#[program]
pub mod vendetta_escrow {
    use super::*;

    /// Player A opens a match and locks their stake in the vault.
    pub fn create_match(ctx: Context<CreateMatch>, match_id: u64, stake: u64, session: Pubkey) -> Result<()> {
        require!((MIN_STAKE..=MAX_STAKE).contains(&stake), VdError::BadStake);
        let now = Clock::get()?.unix_timestamp;
        let m = &mut ctx.accounts.game;
        m.match_id = match_id;
        m.player_a = ctx.accounts.player.key();
        m.player_b = Pubkey::default();
        m.stake = stake;
        m.status = Status::Open as u8;
        m.report_a = 0;
        m.report_b = 0;
        m.winner = 0;
        m.created_at = now;
        m.deadline = now + JOIN_WINDOW;
        m.bump = ctx.bumps.game;
        m.vault_bump = ctx.bumps.vault;
        m.first_report_at = 0;
        m.init_fight(MODE_PVP, session);
        pay_in(&ctx.accounts.player, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;
        emit!(MatchEvent { match_id, kind: 0 });
        Ok(())
    }

    /// Player B joins with the same stake. The pot is now locked.
    pub fn join_match(ctx: Context<JoinMatch>, session: Pubkey) -> Result<()> {
        let m = &mut ctx.accounts.game;
        require!(m.status == Status::Open as u8, VdError::BadStatus);
        require!(m.mode == MODE_PVP, VdError::WrongMode);
        m.session_b = session;
        require_keys_neq!(ctx.accounts.player.key(), m.player_a, VdError::SamePlayer);
        m.player_b = ctx.accounts.player.key();
        m.status = Status::Locked as u8;
        m.deadline = Clock::get()?.unix_timestamp + FIGHT_WINDOW;
        let stake = m.stake;
        pay_in(&ctx.accounts.player, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;
        emit!(MatchEvent { match_id: m.match_id, kind: 1 });
        Ok(())
    }

    /// Player A cancels an unjoined match and takes the stake back.
    pub fn cancel_match(ctx: Context<CancelMatch>) -> Result<()> {
        let m = &ctx.accounts.game;
        require!(m.status == Status::Open as u8, VdError::BadStatus);
        let stake = m.stake;
        pay_out(&ctx.accounts.vault, &ctx.accounts.player_a.to_account_info(), stake)?;
        emit!(MatchEvent { match_id: m.match_id, kind: 4 });
        Ok(()) // `close = player_a` returns rent of both accounts
    }

    /// Base layer: hand the locked match to the Ephemeral Rollup validator
    /// (pass the validator identity as the first remaining account).
    pub fn delegate_match(ctx: Context<DelegateMatch>, match_id: u64) -> Result<()> {
        {
            let data = ctx.accounts.game.try_borrow_data()?;
            let m = Match::try_deserialize(&mut &data[..])?;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
        }
        ctx.accounts.delegate_game(
            &ctx.accounts.payer,
            &[MATCH_SEED, &match_id.to_le_bytes()],
            DelegateConfig {
                validator: ctx.remaining_accounts.first().map(|a| a.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Ephemeral Rollup: a player reports the winner (1 = A, 2 = B). When both have
    /// reported, the match is finalised and committed + undelegated back to Solana.
    pub fn report_result(ctx: Context<ReportResult>, winner: u8) -> Result<()> {
        require!(winner == 1 || winner == 2, VdError::BadWinner);
        require!(ctx.accounts.game.mode == MODE_PVP, VdError::WrongMode);
        let key = ctx.accounts.payer.key();
        let finished;
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            // a player may report with their wallet or with the match's session key
            // (so no wallet pop-up is needed once the fight is over)
            if key == m.player_a || key == m.session_a {
                require!(m.report_a == 0, VdError::AlreadyReported);
                m.report_a = winner;
            } else if key == m.player_b || key == m.session_b {
                require!(m.report_b == 0, VdError::AlreadyReported);
                m.report_b = winner;
            } else {
                return err!(VdError::NotAPlayer);
            }
            if m.first_report_at == 0 {
                m.first_report_at = Clock::get()?.unix_timestamp;
            }
            finished = m.report_a != 0 && m.report_b != 0;
            if finished {
                if m.report_a == m.report_b {
                    m.winner = m.report_a;
                    m.status = Status::Decided as u8;
                } else {
                    m.status = Status::Disputed as u8;
                }
            }
            emit!(MatchEvent { match_id: m.match_id, kind: 2 });
        }
        if finished {
            ctx.accounts.game.exit(&crate::ID)?;
            MagicIntentBundleBuilder::new(
                ctx.accounts.payer.to_account_info(),
                ctx.accounts.magic_context.to_account_info(),
                ctx.accounts.magic_program.to_account_info(),
            )
            .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
            .build_and_invoke()?;
        }
        Ok(())
    }

    /// Ephemeral Rollup: a PvP side has gone silent (no sync packets) for SILENCE_WINDOW
    /// while the other is live. The live side wins. Anyone may call.
    pub fn claim_silence(ctx: Context<ReportResult>) -> Result<()> {
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            require!(m.mode == MODE_PVP, VdError::WrongMode);
            let last_a = i64::from_le_bytes(m.box_a[16..24].try_into().unwrap());
            let last_b = i64::from_le_bytes(m.box_b[16..24].try_into().unwrap());
            require!(last_a > 0 && last_b > 0, VdError::TooEarly);   // both have been in the arena
            let now = Clock::get()?.unix_timestamp;
            let (sa, sb) = (now - last_a > SILENCE_WINDOW, now - last_b > SILENCE_WINDOW);
            require!(sa != sb, VdError::TooEarly);   // exactly one side is silent
            m.winner = if sa { 2 } else { 1 };
            m.status = Status::Decided as u8;
            m.decided_at = now;
            emit!(MatchEvent { match_id: m.match_id, kind: 5 });
        }
        ctx.accounts.game.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Ephemeral Rollup: after the fight window, either player can send an unfinished
    /// match back to Solana marked Expired (both stakes then refunded by `settle`).
    pub fn expire_match(ctx: Context<ReportResult>) -> Result<()> {
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            let k = ctx.accounts.payer.key();
            // AI matches: the house can't sign, so anyone may expire (it counts as a loss).
            require!(m.mode == MODE_AI || k == m.player_a || k == m.player_b, VdError::NotAPlayer);
            require!(m.report_a == 0 && m.report_b == 0, VdError::UseForfeit);
            require!(Clock::get()?.unix_timestamp > m.deadline, VdError::TooEarly);
            m.status = Status::Expired as u8;
        }
        ctx.accounts.game.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Ephemeral Rollup: one player reported and the other stayed silent past
    /// FORFEIT_WINDOW (left mid-fight). The single report decides the match. Anyone may call.
    pub fn claim_forfeit(ctx: Context<ReportResult>) -> Result<()> {
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            require!(m.mode == MODE_PVP, VdError::WrongMode);
            let only = match (m.report_a, m.report_b) {
                (0, 0) => return err!(VdError::NoReport),
                (a, 0) => a,
                (0, b) => b,
                _ => return err!(VdError::BadStatus),
            };
            require!(Clock::get()?.unix_timestamp > m.first_report_at + FORFEIT_WINDOW, VdError::TooEarly);
            m.winner = only;
            m.status = Status::Decided as u8;
            emit!(MatchEvent { match_id: m.match_id, kind: 5 });
        }
        ctx.accounts.game.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Base layer (after undelegation): pay the pot to the winner, or refund both.
    /// Anyone may call it; funds can only go to the recorded players.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        let m = &ctx.accounts.game;
        require!(m.mode == MODE_PVP, VdError::WrongMode);
        let stake = m.stake;
        match m.status {
            s if s == Status::Decided as u8 => {
                let to = if m.winner == 1 { ctx.accounts.player_a.to_account_info() } else { ctx.accounts.player_b.to_account_info() };
                pay_out(&ctx.accounts.vault, &to, stake * 2)?;
            }
            s if s == Status::Disputed as u8 || s == Status::Expired as u8 => {
                pay_out(&ctx.accounts.vault, &ctx.accounts.player_a.to_account_info(), stake)?;
                pay_out(&ctx.accounts.vault, &ctx.accounts.player_b.to_account_info(), stake)?;
            }
            _ => return err!(VdError::BadStatus),
        }
        emit!(MatchEvent { match_id: m.match_id, kind: 3 });
        Ok(()) // match + vault closed to player_a (the creator paid their rent)
    }

    /// Ephemeral Rollup (zero fee, signed by a player's session key): one fight event.
    /// Every swing, hit, block, power and heal lands here in real time. The program keeps
    /// HP, rounds and per-side totals. In an AI match the player's client logs both sides,
    /// and the match is decided (and sent back to Solana) the moment a side wins 2 rounds.
    pub fn log_move(ctx: Context<LogMove>, actor: u8, kind: u8, value: u8, seq: u32) -> Result<()> {
        // `seq` (the client's running move counter) makes every move's transaction unique,
        // so two identical hits in a row are never dropped as duplicates.
        let _ = seq;
        require!(actor == 1 || actor == 2, VdError::BadWinner);
        require!(kind <= MV_HEAL, VdError::BadMove);
        let decided;
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            let k = ctx.accounts.signer.key();
            let side = if k == m.session_a || k == m.player_a { 1 } else if k == m.session_b || k == m.player_b { 2 } else { 0 };
            require!(side != 0, VdError::NotAPlayer);
            // PvP: each player logs only their own actions. AI: player A logs both sides.
            require!(side == actor || (m.mode == MODE_AI && side == 1), VdError::NotAPlayer);
            let now = Clock::get()?.unix_timestamp;
            if m.decided_at == 0 { m.decided_at = now; }   // until the match is decided this holds the fight's start time
            m.log_hash = m.log_hash.wrapping_mul(0x100000001b3) ^ (((actor as u64) << 16) | ((kind as u64) << 8) | value as u64);
            if actor == 1 { m.moves_a = m.moves_a.saturating_add(1) } else { m.moves_b = m.moves_b.saturating_add(1) }
            match kind {
                MV_HIT | MV_BLOCK => {
                    require!(value <= MAX_HIT, VdError::BadMove);
                    if m.mode == MODE_PVP {
                        // a client cannot log more damage than a real fight allows
                        let so_far = if actor == 1 { m.dmg_a } else { m.dmg_b };
                        let budget = MAX_HIT as u32 + MAX_DPS * (now - m.decided_at).max(0) as u32;
                        require!(so_far + value as u32 <= budget, VdError::BadMove);
                    }
                    if actor == 1 { m.dmg_a = m.dmg_a.saturating_add(value as u32); m.hp_b = m.hp_b.saturating_sub(value); }
                    else { m.dmg_b = m.dmg_b.saturating_add(value as u32); m.hp_a = m.hp_a.saturating_sub(value); }
                    if m.hp_a == 0 || m.hp_b == 0 {
                        if m.hp_b == 0 { m.rounds_a += 1 } else { m.rounds_b += 1 }
                        m.hp_a = HP; m.hp_b = HP;
                    }
                }
                MV_HEAL => {
                    require!(value <= MAX_HEAL, VdError::BadMove);
                    if actor == 1 { m.hp_a = m.hp_a.saturating_add(value).min(HP) } else { m.hp_b = m.hp_b.saturating_add(value).min(HP) }
                }
                _ => {}
            }
            decided = m.rounds_a >= ROUNDS_TO_WIN || m.rounds_b >= ROUNDS_TO_WIN;   // AI and PvP: the move log decides
            if decided {
                m.winner = if m.rounds_a >= ROUNDS_TO_WIN { 1 } else { 2 };
                m.status = Status::Decided as u8;
                m.decided_at = Clock::get()?.unix_timestamp;
                emit!(MatchEvent { match_id: m.match_id, kind: 6 });
            }
        }
        if decided {
            ctx.accounts.game.exit(&crate::ID)?;
            MagicIntentBundleBuilder::new(
                ctx.accounts.signer.to_account_info(),
                ctx.accounts.magic_context.to_account_info(),
                ctx.accounts.magic_program.to_account_info(),
            )
            .commit_and_undelegate(&[ctx.accounts.game.to_account_info()])
            .build_and_invoke()?;
        }
        Ok(())
    }

    /// Ephemeral Rollup (zero fee, session key): a player's live input/state packet for a
    /// head-to-head fight. Each side writes its own box; the other side's client reads it
    /// (account subscription) and drives the opponent with it. Older packets are ignored.
    pub fn sync(ctx: Context<LogMove>, seq: u32, data: [u8; 24]) -> Result<()> {
        let m = &mut ctx.accounts.game;
        require!(m.status == Status::Locked as u8, VdError::BadStatus);
        require!(m.mode == MODE_PVP, VdError::WrongMode);
        let k = ctx.accounts.signer.key();
        // the program stamps bytes 16..24 of the sender's box with the rollup clock (the client
        // only uses bytes 0..10), so `claim_silence` can tell when a side last spoke
        let now = Clock::get()?.unix_timestamp.to_le_bytes();
        let mut data = data; data[16..24].copy_from_slice(&now);
        if k == m.session_a || k == m.player_a {
            if seq > m.seq_a { m.seq_a = seq; }
            m.box_a = data;
        } else if k == m.session_b || k == m.player_b {
            if seq > m.seq_b { m.seq_b = seq; }
            m.box_b = data;
        } else {
            return err!(VdError::NotAPlayer);
        }
        Ok(())
    }

    /// Deploy wallet: create the house pool that backs AI matches, naming the referee key.
    /// Fund it with a plain SOL transfer to the house PDA.
    pub fn init_house(ctx: Context<InitHouse>, referee: Pubkey) -> Result<()> {
        let h = &mut ctx.accounts.house;
        h.authority = ctx.accounts.authority.key();
        h.referee = referee;
        h.bump = ctx.bumps.house;
        Ok(())
    }

    pub fn set_referee(ctx: Context<HouseAdmin>, referee: Pubkey) -> Result<()> {
        ctx.accounts.house.referee = referee;
        Ok(())
    }

    /// Deploy wallet: take SOL out of the house pool (it always keeps its rent).
    pub fn withdraw_house(ctx: Context<HouseAdmin>, amount: u64) -> Result<()> {
        let h = ctx.accounts.house.to_account_info();
        let keep = Rent::get()?.minimum_balance(h.data_len());
        require!(h.lamports().saturating_sub(amount) >= keep, VdError::VaultShort);
        **h.try_borrow_mut_lamports()? -= amount;
        **ctx.accounts.authority.to_account_info().try_borrow_mut_lamports()? += amount;
        Ok(())
    }

    /// Player vs AI: lock the stake (max 1 SOL) and the house's matching half in the vault.
    /// Win: stake + half back (1.5x). Lose: half the stake back, the other half to the house.
    pub fn create_ai_match(ctx: Context<CreateAiMatch>, match_id: u64, stake: u64, session: Pubkey) -> Result<()> {
        require!((MIN_STAKE..=AI_MAX_STAKE).contains(&stake), VdError::BadStake);
        let bonus = stake / 2;
        {
            let h = ctx.accounts.house.to_account_info();
            let keep = Rent::get()?.minimum_balance(h.data_len());
            require!(h.lamports().saturating_sub(bonus) >= keep, VdError::HouseEmpty);
        }
        let now = Clock::get()?.unix_timestamp;
        let m = &mut ctx.accounts.game;
        m.match_id = match_id;
        m.player_a = ctx.accounts.player.key();
        m.player_b = ctx.accounts.house.key();
        m.stake = stake;
        m.status = Status::Locked as u8;
        m.report_a = 0;
        m.report_b = 0;
        m.winner = 0;
        m.created_at = now;
        m.deadline = now + FIGHT_WINDOW;
        m.bump = ctx.bumps.game;
        m.vault_bump = ctx.bumps.vault;
        m.first_report_at = 0;
        m.init_fight(MODE_AI, session);
        pay_in(&ctx.accounts.player, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;
        // the house's half moves after the CPI (direct lamport edits can't precede a CPI)
        **ctx.accounts.house.to_account_info().try_borrow_mut_lamports()? -= bonus;
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? += bonus;
        emit!(MatchEvent { match_id, kind: 7 });
        Ok(())
    }

    /// Base layer, AI match back from the rollup: pay out.
    /// Decided: the referee signs and approves (or rejects a suspicious win -> paid as a loss).
    ///          If the referee stays silent for REFEREE_WINDOW, anyone can refund both sides.
    /// Expired (player left mid-fight): paid as a loss, anyone may call.
    pub fn settle_ai(ctx: Context<SettleAi>, approve: bool) -> Result<()> {
        let m = &ctx.accounts.game;
        require!(m.mode == MODE_AI, VdError::WrongMode);
        let stake = m.stake;
        let half = stake / 2;
        let player = ctx.accounts.player_a.to_account_info();
        let house = ctx.accounts.house.to_account_info();
        let referee_signed = ctx.accounts.referee.as_ref().map_or(false, |r| r.is_signer && r.key() == ctx.accounts.house.referee);
        let now = Clock::get()?.unix_timestamp;
        // returns (to player, to house); the vault's leftover rent goes to the player on close
        let (to_player, to_house) = match m.status {
            s if s == Status::Decided as u8 => {
                if referee_signed {
                    if m.winner == 1 && approve { (stake + half, 0) } else { (half, stake) }
                } else {
                    require!(now > m.decided_at + REFEREE_WINDOW, VdError::NeedReferee);
                    (stake, half)
                }
            }
            s if s == Status::Expired as u8 => (half, stake),
            _ => return err!(VdError::BadStatus),
        };
        pay_out(&ctx.accounts.vault, &player, to_player)?;
        pay_out(&ctx.accounts.vault, &house, to_house)?;
        emit!(MatchEvent { match_id: m.match_id, kind: if to_house == 0 { 8 } else { 9 } });
        Ok(())
    }
}

fn pay_in<'info>(from: &Signer<'info>, vault: &Account<'info, Vault>, sys: &Program<'info, System>, amount: u64) -> Result<()> {
    anchor_lang::system_program::transfer(
        CpiContext::new(sys.key(), anchor_lang::system_program::Transfer {
            from: from.to_account_info(),
            to: vault.to_account_info(),
        }),
        amount,
    )
}

fn pay_out<'info>(vault: &Account<'info, Vault>, to: &AccountInfo<'info>, amount: u64) -> Result<()> {
    let v = vault.to_account_info();
    **v.try_borrow_mut_lamports()? = v.lamports().checked_sub(amount).ok_or(VdError::VaultShort)?;
    **to.try_borrow_mut_lamports()? = to.lamports().checked_add(amount).ok_or(VdError::VaultShort)?;
    Ok(())
}

#[repr(u8)]
pub enum Status { Open = 0, Locked = 1, Decided = 2, Disputed = 3, Expired = 4 }

/// Delegated to the ER during the fight. 8 + 205 bytes (well under the 10,240 B commit cap).
#[account]
#[derive(InitSpace)]
pub struct Match {
    pub match_id: u64,
    pub player_a: Pubkey,
    pub player_b: Pubkey,
    pub stake: u64,
    pub status: u8,
    pub report_a: u8,
    pub report_b: u8,
    pub winner: u8,
    pub created_at: i64,
    pub deadline: i64,
    pub bump: u8,
    pub vault_bump: u8,
    pub first_report_at: i64,
    // ---- live fight state (v3), appended so older readers still decode the prefix ----
    pub mode: u8,
    pub session_a: Pubkey,
    pub session_b: Pubkey,
    pub hp_a: u8,
    pub hp_b: u8,
    pub rounds_a: u8,
    pub rounds_b: u8,
    pub moves_a: u16,
    pub moves_b: u16,
    pub dmg_a: u32,
    pub dmg_b: u32,
    pub decided_at: i64,
    pub log_hash: u64,
    // ---- live netcode (v4): each player's latest input/state packet, read by the other ----
    pub seq_a: u32,
    pub seq_b: u32,
    pub box_a: [u8; 24],
    pub box_b: [u8; 24],
}

impl Match {
    fn init_fight(&mut self, mode: u8, session_a: Pubkey) {
        self.mode = mode;
        self.session_a = session_a;
        self.session_b = Pubkey::default();
        self.hp_a = HP;
        self.hp_b = HP;
        self.rounds_a = 0;
        self.rounds_b = 0;
        self.moves_a = 0;
        self.moves_b = 0;
        self.dmg_a = 0;
        self.dmg_b = 0;
        self.decided_at = 0;
        self.log_hash = 0xcbf29ce484222325;
        self.seq_a = 0;
        self.seq_b = 0;
        self.box_a = [0; 24];
        self.box_b = [0; 24];
    }
}

/// AI-match bank. Its lamports are the pool; `referee` signs AI results.
#[account]
#[derive(InitSpace)]
pub struct House {
    pub authority: Pubkey,
    pub referee: Pubkey,
    pub bump: u8,
}

/// Holds both stakes on Solana. Never delegated, so payouts never depend on the ER.
#[account]
#[derive(InitSpace)]
pub struct Vault {}

#[event]
pub struct MatchEvent { pub match_id: u64, pub kind: u8 }

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(init, payer = player, space = 8 + Match::INIT_SPACE, seeds = [MATCH_SEED, &match_id.to_le_bytes()], bump)]
    pub game: Account<'info, Match>,
    #[account(init, payer = player, space = 8 + Vault::INIT_SPACE, seeds = [VAULT_SEED, &match_id.to_le_bytes()], bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(mut, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
    #[account(mut, seeds = [VAULT_SEED, &game.match_id.to_le_bytes()], bump = game.vault_bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelMatch<'info> {
    #[account(mut, address = game.player_a @ VdError::NotAPlayer)]
    pub player_a: Signer<'info>,
    #[account(mut, close = player_a, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
    #[account(mut, close = player_a, seeds = [VAULT_SEED, &game.match_id.to_le_bytes()], bump = game.vault_bump)]
    pub vault: Account<'info, Vault>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct DelegateMatch<'info> {
    pub payer: Signer<'info>,
    /// CHECK: the match PDA (must be Locked; checked by seeds + owner via the delegation CPI)
    #[account(mut, del, seeds = [MATCH_SEED, &match_id.to_le_bytes()], bump)]
    pub game: UncheckedAccount<'info>,
}

#[commit]
#[derive(Accounts)]
pub struct ReportResult<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    /// CHECK: receives payout/refund + rent; must be the recorded player A
    #[account(mut, address = game.player_a @ VdError::NotAPlayer)]
    pub player_a: UncheckedAccount<'info>,
    /// CHECK: receives payout/refund; must be the recorded player B
    #[account(mut, address = game.player_b @ VdError::NotAPlayer)]
    pub player_b: UncheckedAccount<'info>,
    #[account(mut, close = player_a, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
    #[account(mut, close = player_a, seeds = [VAULT_SEED, &game.match_id.to_le_bytes()], bump = game.vault_bump)]
    pub vault: Account<'info, Vault>,
}

#[commit]
#[derive(Accounts)]
pub struct LogMove<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(mut, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
}

#[derive(Accounts)]
pub struct InitHouse<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + House::INIT_SPACE, seeds = [HOUSE_SEED], bump)]
    pub house: Account<'info, House>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct HouseAdmin<'info> {
    #[account(mut, address = house.authority @ VdError::NotAPlayer)]
    pub authority: Signer<'info>,
    #[account(mut, seeds = [HOUSE_SEED], bump = house.bump)]
    pub house: Account<'info, House>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CreateAiMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(mut, seeds = [HOUSE_SEED], bump = house.bump)]
    pub house: Account<'info, House>,
    #[account(init, payer = player, space = 8 + Match::INIT_SPACE, seeds = [MATCH_SEED, &match_id.to_le_bytes()], bump)]
    pub game: Account<'info, Match>,
    #[account(init, payer = player, space = 8 + Vault::INIT_SPACE, seeds = [VAULT_SEED, &match_id.to_le_bytes()], bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SettleAi<'info> {
    /// CHECK: receives the payout + rent; must be the recorded player
    #[account(mut, address = game.player_a @ VdError::NotAPlayer)]
    pub player_a: UncheckedAccount<'info>,
    #[account(mut, seeds = [HOUSE_SEED], bump = house.bump, address = game.player_b @ VdError::NotAPlayer)]
    pub house: Account<'info, House>,
    #[account(mut, close = player_a, seeds = [MATCH_SEED, &game.match_id.to_le_bytes()], bump = game.bump)]
    pub game: Account<'info, Match>,
    #[account(mut, close = player_a, seeds = [VAULT_SEED, &game.match_id.to_le_bytes()], bump = game.vault_bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: optional; counts only if it signs and equals house.referee
    pub referee: Option<UncheckedAccount<'info>>,
}

#[error_code]
pub enum VdError {
    #[msg("Stake out of range (0.01-5 SOL, max 1 SOL against the AI)")] BadStake,
    #[msg("Match is not in the right state for this")] BadStatus,
    #[msg("You cannot join your own match")] SamePlayer,
    #[msg("Signer is not a player in this match")] NotAPlayer,
    #[msg("Winner must be 1 or 2")] BadWinner,
    #[msg("You already reported")] AlreadyReported,
    #[msg("The fight window has not ended yet")] TooEarly,
    #[msg("Vault balance too low")] VaultShort,
    #[msg("Nobody has reported yet")] NoReport,
    #[msg("One player reported: use claim_forfeit")] UseForfeit,
    #[msg("Not allowed in this match mode")] WrongMode,
    #[msg("Bad move")] BadMove,
    #[msg("The house pool is too low for this stake")] HouseEmpty,
    #[msg("The referee must sign this result")] NeedReferee,
}
