# VENDETTA escrow (Anchor + MagicBlock Ephemeral Rollups)

Devnet program: `9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7` (v2, with forfeits; upgrade authority = deploy wallet `5HjUuaf8KTDnNQdwtLg6eRzfseit8qV8jHtSV3oLtiDJ`)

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
