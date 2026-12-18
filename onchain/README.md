# VENDETTA escrow (Anchor + MagicBlock Ephemeral Rollups)

Devnet program: `9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7` (v2, with forfeits; result reports may be signed by the match session key; upgrade authority = deploy wallet `5HjUuaf8KTDnNQdwtLg6eRzfseit8qV8jHtSV3oLtiDJ`)

Old v1 program (no forfeits, retired): `GQZs1UdAi8vFVURBAHmafteLG9SFs4LS3BqwPt7xncih` (authority `9yb5ZJfnnikTpiKJhFMQbXahCqSKukts9ew7qCpUAi97`)

## Flow
| Step | Layer | Instruction | Who |
|---|---|---|---|
| 1 | Solana | `create_match(match_id, stake)` — stake A → vault PDA | player A |
| 2 | Solana | `join_match` — stake B → vault, status Locked | player B |
| 2b | Solana | `cancel_match` — refund A while still Open | player A |
| 3 | Solana | `delegate_match(match_id)` + ER validator as remaining account | either |
| 4 | ER (0 fee) | `report_result(winner 1/2)` — second report commits + undelegates | each player |
| 4b | ER | `claim_forfeit` — one player reported, the other silent > 3 min (left mid-fight): the single report decides, the leaver loses their stake | anyone |
| 4c | ER | `expire_match` — nobody reported within the 30 min fight window: refund both | either player |
| 5 | Solana | `settle` — pot to winner, or refund both (Disputed/Expired) | anyone |

The vault never leaves Solana; only the 106-byte match record is delegated.
Trust model: the fight runs client-side, so the result is the two players' agreement;
a lying player can only force a refund, never take the pot.
Leaving is penalised: if you go silent after your opponent reports, you forfeit your stake.

## AI matches (house-backed) + live move log (v3)
| Step | Layer | Instruction | Who |
|---|---|---|---|
| 0 | Solana | `init_house(referee)` + plain SOL transfers to the house PDA `XqvhVhjNF4Gs3WeUhTSAoGcGACxcTpyAzEtb24X4eXc` | deploy wallet |
| 1 | Solana | `create_ai_match(id, stake ≤ 1 SOL, session)` + `delegate_match` in one tx: stake + the house's half → vault | player |
| 2 | ER (0 fee) | `log_move(actor, kind, value, seq)` for every swing/hit/block/power/heal, signed by the match's session key. The program tracks HP and rounds; when a side takes 2 rounds it decides the match and commits + undelegates it | session key |
| 3 | Solana | `settle_ai(approve)` signed by the referee (Vercel `/api/referee`): win → 1.5× stake to the player; loss or rejected win → half the stake back, half to the house. Expired (player left) → paid as a loss, anyone may call. Referee silent 24 h → full refund | referee |

PvP matches also stream `log_move` (each player logs only their own actions); their result is still decided by the two `report_result` calls.
Referee key (devnet): `HKqnsJ2votVoWYWqUoZx85ThHQ83ZvsVHGa7To9SBt1W`, secret only in the Vercel env `REFEREE_KEY`.

Test: `REFEREE_KEY_FILE=referee.json REFEREE_JS=../vendetta/api/referee.js node tests/ai_flow.mjs`
Last devnet run: 1 SOL win paid 1.5 SOL; 0.1 SOL loss returned 0.05; a 3-second fake win was rejected and paid as a loss. ALL PASSED.

## Build (important: devnet only accepts SBPF v3 for new deploys)
The Solana 3.1.9 toolchain builds SBPF v0 by default, which devnet now rejects with
"Detected sbpf_version required by the executable which are not enabled". Build with
the Agave 4.0.x `cargo-build-sbf` and platform-tools v1.53:

```bash
# Agave 4.0.3 release tarball (github.com/anza-xyz/agave/releases), then:
cargo-build-sbf --arch v3          # -> target/deploy/vendetta_escrow.so (e_flags 3)
anchor idl build -o idl/vendetta_escrow.json   # or `anchor build` (v0) for the IDL only
solana program deploy --use-rpc target/deploy/vendetta_escrow.so \
  --program-id target/deploy/vendetta_escrow-keypair.json -u devnet   # agave 4.x CLI
```

## Test
```bash
npm i
# devnet + MagicBlock EU rollup
BASE=https://api.devnet.solana.com ER=https://devnet-eu.magicblock.app \
VALIDATOR=MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e node tests/flow.mjs
```
Covers: winner paid exactly 2x stake; disputed reports refund both; settle refused on an
open match; cancel before join. Last run on devnet: ALL PASSED (ER reports ~1.2–1.4 s round trip
from this container, including confirmation polling).

Note: the local stack (`mb-test-validator` 3.1.9 + `ephemeral-validator` 1.1.1) fails to
finalize commits ("failed to deserialize VersionedTransaction"), so test on devnet.

### PvP winner decided on-chain (v5)
Head-to-head matches are now decided by the program itself from the rollup move log, the same way AI matches are (2 rounds wins). Each side's logged damage is capped at 40 per second of fight, so a client cannot forge a win. If one side sends no sync packet for 15 s, `claim_silence` (anyone may call it) awards the match to the live side. The old two-report path (`report_result` / `claim_forfeit` / `expire_match`) stays as a fallback.
