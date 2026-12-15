# MagicBlock reference (read from docs.magicblock.gg, 2026-12-15)

Condensed from all 137 English pages (llms.txt index). Docs values were last verified by MagicBlock on 2026-11-19.

## Versions (pin these)
- Rust crate `ephemeral-rollups-sdk = { version = "0.18", features = ["anchor", ...] }`
  - extra features: `vrf`, `crank` (0.18.1+), `access-control` (PER)
- npm `@magicblock-labs/ephemeral-rollups-sdk@0.18` (web3.js) or `@magicblock-labs/ephemeral-rollups-kit@0.18` (@solana/kit)
- Do NOT install unpinned: 0.20.x = validator 2.0 line, works only on devnet-us, needs anchor-lang >= 1.2.2, `#[vrf]` fails to compile on 0.20.0, `GetCommitmentSignature` throws "Settlement outbox address not found" on 1.1.1 ERs.
- Toolchain: Solana 3.1.9, Rust 1.89.0, Anchor 1.0.2, Node 24.10.0
- Local validator: `npm i -g @magicblock-labs/ephemeral-validator@1.1.1` (`@latest` = 2.0, rejects `--lifecycle`)
- Session keys: `session-keys = { version = "3.1.1", features = ["no-entrypoint"] }`, npm `@magicblock-labs/gum-react-sdk`
- Cranks: `hydra-api = "0.2"`

## Program IDs
| What | ID |
|---|---|
| Delegation Program | `DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh` |
| VRF Program | `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz` |
| Ephemeral SPL Token | `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2` |
| Session Keys | `KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5` |
| Permission (PER ACL) | `ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1` (security page also lists `BTWAqWNBmF2TboMh3fxMJfgR16xGHYD7Kgr2dPwbRPBi`) |
| Pricing Oracle | `PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd` |
| Hydra ephemeral (cranks) | `hydra_api::ephemeral::ID` (`eHyd5BU8...`) |

## Validators / endpoints
| Region | Devnet RPC | Validator identity |
|---|---|---|
| Asia | devnet-as.magicblock.app | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` |
| EU | devnet-eu.magicblock.app | `MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e` |
| US (validator 2.0) | devnet-us.magicblock.app | `MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd` |
| TEE | devnet-tee.magicblock.app | `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` |
| Local | localhost:7799 / ws 7800 | `mAGicPQYBMvcYveUZA5F5UNNwyHvfYh5xkLS2Fr1mev` |

Mainnet: as / eu / us / as-tyo (`MSHuBweM...`) / sa (`MSARyz2y...`) / mainnet-tee `.magicblock.app`.
Magic Router: `https://devnet-router.magicblock.app`, mainnet `https://router.magicblock.app`.
Router does NOT serve getSlot, getBlockHeight, getHealth, getVersion, getProgramAccounts, getMinimumBalanceForRentExemption, simulateTransaction. Router extras: getRoutes, getIdentity, getDelegationStatus (returns `fqdn`), getBlockhashForAccounts.

## Ephemeral Rollup lifecycle
1. Account must already exist on Solana (cannot create delegated accounts on ER; programs are never delegated, they're cloned).
2. `#[delegate]` struct with `#[account(mut, del)] pda`, call `ctx.accounts.delegate_pda(&payer, &seeds, DelegateConfig { validator: Some(..), ..Default::default() })` on base layer. Pass validator via remaining_accounts.
3. Txs to ER (directly or via router). First ER tx clones the account.
4. Commit only when your program asks (no timer): `MagicIntentBundleBuilder::new(payer, magic_context, magic_program).commit(&[acc]).build_and_invoke()`. Call `acc.exit(&crate::ID)?` first if you mutated it in the same ix. Context struct gets `#[commit]`.
5. Undelegate: `.commit_and_undelegate(&[acc])`. `#[ephemeral]` on the program injects the undelegation callback (discriminator `[196,28,41,206,48,37,51,167]`).
- Client: wait for base-layer commit with `GetCommitmentSignature(sig, erConnection)` before acting on base.
- ER `sendTransaction` doesn't simulate; with `skipPreflight: true` errors only show in signature status.

## Limits
- CU: 200k/ix, 1.4M/tx (same as Solana). Tx size on ER: 64 KB (base: 1,232 B).
- Account max 10 MiB, but only accounts <= 10,240 bytes can be committed/undelegated. Keep delegated state small.
- Slot ~10 ms on ER vs ~400 ms Solana. Docs: do NOT rely on slot duration for timing.

## Fees
- ER tx: 0. Delegation deposit (base): `(bytes+128)*6,960` lamports for record+metadata, ~2.82M–3.32M.
- At undelegate: 3,000,000 session + 1,000,000 per commit after the first, capped at the deposit. Expect ~no refund.
- Without delegated fee payer: max 10 commits, 11th fails `0xA0000000` (final commit_and_undelegate still allowed).
- With fee payer + `magic_fee_vault`: unlimited; commit 26+ costs 1,000,000/account live.
- Base Actions: ceil(CU * 50,000 / 1e6) lamports; callback +5,000.
- Ephemeral accounts (ER-only): rent `(bytes+60)*32`, refundable; `#[ephemeral_accounts]` macro with `sponsor` / `eph` markers.
- Top-up delegated account: `lamportsDelegatedTransferIx(payer, dest, amount, salt)` sent on BASE layer, fresh 32-byte salt each time.

## Magic Actions
- Post-commit base-layer instructions: `CallHandler { destination_program, accounts: Vec<ShortAccountMeta>, args: ActionArgs::new(data), escrow_authority, compute_units }`, `.add_post_commit_actions([..])`.
- NOT atomic with the commit (validator retries commit without actions). A landed commit does not prove payout ran. (The AI-skill page says "atomically"; the Magic Actions pages say otherwise — trust the latter.)
- `#[action]` handlers are publicly callable: must declare `source_program`, `escrow_auth`, `escrow` (signer, `ephemeral_balance_pda_from_payer(escrow_auth, 255)`) and bind `escrow_auth` to your PDA.
- Delegation Actions: `delegate_account_with_actions(..., vec![ix].cleartext(), &[])` runs ix on ER right after delegation.

## Ephemeral SPL Token
- eATA = PDA `[owner, mint]` under SPLxh1..., holds a u64; real tokens in per-mint Global Vault `[mint]`. On ER the eATA shows as a normal SPL account at the owner's ATA.
- Client (SDK 0.18): `delegateSpl(owner, mint, amount, { validator, idempotent:false, payer, initVaultIfMissing })` on base → `transferSpl(from, to, mint, amt, { visibility:"public", fromBalance:"ephemeral", toBalance:"ephemeral" })` on ER → `undelegateIx(owner, mint)` on ER (one per tx) → wait `GetCommitmentSignature` → `withdrawSpl(owner, mint, amt, { idempotent:false })` on base. Default (shuttle) path can withdraw without undelegating.
- Poll ER for the token account before first transfer (delegation confirms on base before ER clones).
- Program custody: custody PDA owns an eATA; delegate it via CPI to SPLxh1 (`data=[4]` + optional validator), transfer on ER with `CpiContext::new_with_signer` (PDA seeds), undelegate via CPI `data=[5]` signed by PDA on ER. Plain PDA-owned ATAs cannot be delegated. `commit_and_undelegate(&[pool])` does NOT undelegate the eATA.
- Alternative: keep tokens on base, delegate only state, pay out via Magic Action (non-atomic, must auth caller).
- SPL Token doesn't understand session tokens → token moves under a session need a one-time approval to a constrained program authority (binary-prediction pattern).
- Hosted API (payments.magicblock.app): /v1/spl/deposit|transfer|withdraw|undelegate-ephemeral-ata|balance|private-balance|challenge|login|stealth-pool|initialize-mint|transfer-queue/ensure-crank, /v1/swap/quote|swap, /v1/transaction/send (honor `sendTo`), /mcp. Private: cluster `devnet-private`/`mainnet-private`, 0.1% fee, setup ~0.00204 SOL mainnet / 0.00454 devnet per transfer; gasless min 0.5 USDC, 0.2 USDC relay fee. Amounts stay visible on base.

## VRF
- `#[vrf]` on request ctx (needs `oracle_queue`), `create_request_randomness_ix_const(RequestRandomnessParams { payer, oracle_queue, callback_program_id: ID, callback_discriminator, caller_seed: [u8;32], accounts_metas, callback_args, .. }, program_identity_pubkey(&crate::ID))`, `ctx.accounts.invoke_signed_vrf(&payer, &ix)`.
- Callback ctx: `#[vrf_callback]` (never add your own `vrf_program_identity` field). Helpers: `vrf::rnd::random_u8_with_range`, `random_u32`, `random_bool`.
- Queues: base `DEFAULT_QUEUE` `Cuj97ggr...` (0.0005–0.0008 SOL/req), ER `DEFAULT_EPHEMERAL_QUEUE` `5hBR571x...` (FREE, <50 ms). Local: `DEFAULT_TEST_QUEUE`, `DEFAULT_EPHEMERAL_TEST_QUEUE`.
- Callbacks can arrive late (no age limit; purgeable after ~120 s). Reject callbacks for closed rounds. Don't let players choose the whole caller_seed.

## Session keys
- Token stores wallet, target program, signer, expiry (max 1 week). No spend/tx limits — your program enforces them.
- Program: `#[derive(Accounts, Session)]`, `#[session(signer = signer, authority = x.authority.key())] session_token: Option<Account<SessionToken>>`, `#[session_auth_or(cond, SessionError::InvalidToken)]` on the handler.
- V1 tokens revocable by any wallet; V2 (`create_session_v2`) only by authority. React SDK creates V1. Mismatch → error 3002.
- Client: `useSessionKeyManager(wallet, connection, cluster)`, `createSession(programId, topUpLamports, expiryMinutes)`, `signAndSendTransaction`, `revokeSession`.

## Cranks (Hydra, SDK 0.18.1)
- `crank::hydra::ephemeral::create` with `CreateArgs { seed, authority, start_slot: Clock slot + interval, interval_slots, remaining, priority_tip, cu_limit, scheduled: &[ScheduledIx] }`, PDA `[b"crank", sponsor, seed]` via `find_ephemeral_crank_pda`.
- Handler must call `require_hydra_crank(&instructions_sysvar, &stored_crank, position)`. No signer metas, don't list crank PDA; pass `Instructions::id()` read-only.
- Sponsor (delegated PDA) pre-funded on base for crank's ephemeral rent. Public cranker runs on devnet/mainnet. Legacy Magic Program cranks end 2027-05-30.

## PER (private rollup)
- Delegate data PDA to TEE validator; on ER create `EphemeralPermission` via `CreateEphemeralPermissionCpi` (PDA-signed, pre-fund rent at initialize). `UpdateEphemeralPermissionCpi` replaces the full member list; `is_private:false` = public regardless of members.
- Client: `verifyTeeRpcIntegrity(url)`, `const { token } = await getAuthToken(url, pubkey, signFn)`, connect `https://devnet-tee.magicblock.app?token=${token}`.
- Token accounts on TEE are readable only by owner. Local: `mb-stack --reset` (QFS on :6699).
- Templates: rock-paper-scissors (hidden moves), sealed-bid auction.

## Oracle
- Feed PDA `["price_feed","pyth-lazer", id_decimal_string]` under PriCems...; read from ER only. Price i64 at offset 73; exponent from feed list (not account). Pin address + owner, require price > 0 and freshness.

## Examples repo
github.com/magicblock-labs/magicblock-engine-examples: counter, anchor-counter, roll-dice, rewards-delegated-vrf, magic-actions, delegation-actions, spl-tokens, binary-prediction, crank-counter, private-counter, rock-paper-scissor, sealed-auction, session-keys, ephemeral-account-chats, oncurve-delegation. Full game: magicblock-labs/solana-generals.
AI skill: `npx skills add https://github.com/magicblock-labs/magicblock-dev-skill`.

## Found while building (2026-12-15)
- Devnet rejects new SBPF v0/v1/v2 deployments ("Detected sbpf_version required by the executable which are not enabled"). Build with Agave 4.0.x `cargo-build-sbf --arch v3` (platform-tools v1.53) and deploy with the 4.x CLI. MagicBlock's own devnet delegation program is v3.
- Anchor 1.0: `CpiContext::new` takes the program `Pubkey`, not an `AccountInfo`.
- Local `mb-test-validator` (agave 3.1.9) + `ephemeral-validator` 1.1.1 can't finalize commits ("failed to deserialize VersionedTransaction"); ephemeral-validator also needs RLIMIT_NOFILE 1,000,000.
- web3.js websocket confirmation doesn't go through HTTP proxies: confirm by polling `getSignatureStatuses`.

## From the MagicBlock dev skill (github.com/magicblock-labs/magicblock-dev-skill)
- Magic Actions, precisely: one attempt commits + runs actions atomically, but if any action fails the committor retries the commit WITHOUT the actions. Treat the ER scheduling signature as intent, not proof of payout. (VENDETTA keeps payout in a base-layer `settle`, so this doesn't affect it.)
- Delegation is not authorization: still check signers/players in every ER instruction (VENDETTA's `report_result` does).
- Session keys: prefer `SessionTokenV2` (anyone can revoke a V1 token); keep withdrawals/settlement wallet-only; treat browser session keys as short-lived hot keys.
