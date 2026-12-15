//! VENDETTA escrow: two players lock equal SOL stakes, the match state is delegated to a
//! MagicBlock Ephemeral Rollup while they fight, both report the result there (zero fee),
//! and the program commits + undelegates the match back to Solana. `settle` then pays the
//! pot to the winner from the vault, or refunds both stakes if the reports disagree.
//!
//! Trust model (MVP): the fight runs in the clients, so the winner is decided by the two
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
pub const MAX_STAKE: u64 = 5_000_000_000; // 5 SOL
pub const JOIN_WINDOW: i64 = 60 * 30; // A can cancel if nobody joins within 30 min
pub const FIGHT_WINDOW: i64 = 60 * 30; // after this, a match nobody reported can be refunded
pub const FORFEIT_WINDOW: i64 = 60 * 3; // after the first report, the silent player has this long

#[ephemeral]
#[program]
pub mod vendetta_escrow {
    use super::*;

    /// Player A opens a match and locks their stake in the vault.
    pub fn create_match(ctx: Context<CreateMatch>, match_id: u64, stake: u64) -> Result<()> {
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
        pay_in(&ctx.accounts.player, &ctx.accounts.vault, &ctx.accounts.system_program, stake)?;
        emit!(MatchEvent { match_id, kind: 0 });
        Ok(())
    }

    /// Player B joins with the same stake. The pot is now locked.
    pub fn join_match(ctx: Context<JoinMatch>) -> Result<()> {
        let m = &mut ctx.accounts.game;
        require!(m.status == Status::Open as u8, VdError::BadStatus);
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
        let key = ctx.accounts.payer.key();
        let finished;
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            if key == m.player_a {
                require!(m.report_a == 0, VdError::AlreadyReported);
                m.report_a = winner;
            } else if key == m.player_b {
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

    /// Ephemeral Rollup: after the fight window, either player can send an unfinished
    /// match back to Solana marked Expired (both stakes then refunded by `settle`).
    pub fn expire_match(ctx: Context<ReportResult>) -> Result<()> {
        {
            let m = &mut ctx.accounts.game;
            require!(m.status == Status::Locked as u8, VdError::BadStatus);
            let k = ctx.accounts.payer.key();
            require!(k == m.player_a || k == m.player_b, VdError::NotAPlayer);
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

/// Delegated to the ER during the fight. 8 + 106 bytes (well under the 10,240 B commit cap).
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

#[error_code]
pub enum VdError {
    #[msg("Stake must be between 0.01 and 5 SOL")] BadStake,
    #[msg("Match is not in the right state for this")] BadStatus,
    #[msg("You cannot join your own match")] SamePlayer,
    #[msg("Signer is not a player in this match")] NotAPlayer,
    #[msg("Winner must be 1 or 2")] BadWinner,
    #[msg("You already reported")] AlreadyReported,
    #[msg("The fight window has not ended yet")] TooEarly,
    #[msg("Vault balance too low")] VaultShort,
    #[msg("Nobody has reported yet")] NoReport,
    #[msg("One player reported: use claim_forfeit")] UseForfeit,
}
