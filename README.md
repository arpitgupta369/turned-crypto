# turned-crypto — the TURN & NIDHI gold stack

**Two projects, one repo, one gold standard.** Both coins are backed by the
same kind of vaulted gold (base unit 0.1 mg), share the Solana + Chainlink
stack and the TURN.X venue, and every file is prefixed with the asset it
belongs to — `TURN_*` / `TURNX_*` (retail coin + venue) and `NIDHI_*`
(institutional coin). Modeled on Bhutan's **TER** (launched 17 Dec 2025 on
Solana, 0.01 g vaulted gold per token, DK Bank custody).

| | **Project 1 — TURN + TURN.X** (retail) | **Project 2 — NIDHI** (institutional) |
|---|---|---|
| Peg | 1 TURN = 0.0001 g Au ≈ $0.0135 | 1 NIDHI = 1 g Au ≈ $135 (= 10,000 TURN) |
| Scale | 1 kg pilot → 9.8M TURN (~$132k) | 1,020 kg sovereign genesis → 1M NIDHI (~$135M) |
| Role | payments, remittance + the TURN.X RWA venue | fund/treasury settlement, Tier-1 listing path |
| Docs | `docs/TURN_*` | `docs/NIDHI_*` |
| Runnable | `web/` simulator (port 8899) + 56-check self-test | `web-nidhi/` console (port 8897) + 47-check self-test |

**The venue is shared, not duplicated.** `docs/TURNX_VENUE.md` and the TURN.X
market layer serve *both* coins — NIDHI/USDC and TURN/USDC are both markets on
the one venue. TURN.X (the product) is the secondary-liquidity venue for
tokenized RWAs: RFQ + sealed batch auctions NAV-banded via Chainlink, with a
staked guarantee fund that makes 24/7 exit a *priced guarantee*. Venues earn
recurring bps on flow; issuance is one-time and commoditizing. TURN is the
venue's 24/7 retail settlement leg; NIDHI is the wholesale leg that launches at
$100M+ scale on a contributed sovereign reserve.

## The stack

| Layer | Choice | Why |
|---|---|---|
| Value anchor | Physical gold (RWA) | Solves *both* problems: crypto volatility **and** fiat debasement — gold has no issuer that can print it |
| Tokenization | RWA vault receipts (per-bar NFTs) + fungible SPL mint | Every gram on-chain traces to a serialized bar in a named vault |
| Chain | Solana | ~400 ms blocks, <$0.01 fees — the same reason Bhutan picked it for TER |
| Oracles | Chainlink XAU/USD Data Feed + Proof of Reserve | Mint/redeem always prices at the live gold fix; supply can never exceed attested reserves |
| Cross-chain | Chainlink CCIP (later phase) | TURN moves to other chains without wrapped-token trust |

## Repository layout

### Project 1 — TURN (retail coin) · `TURN_*`

- [docs/TURN_WHITEPAPER.md](docs/TURN_WHITEPAPER.md) — the coin: peg mechanics, mint/redeem lifecycle, reserve policy, oracle wiring, risk register, comparison with TER / PAXG / USDT.
- [docs/TURN_AUDIT_TRAIL.md](docs/TURN_AUDIT_TRAIL.md) — **TURN proof-of-reserve audit trail (v1.2)**: 1 kg pilot, hash-chained event ledger with real reproducible SHA-256 hashes, attestations committed in-core, external anchoring, stdlib-only verification recipe.
- [web-turn/index.html](web-turn/index.html) — **runnable simulator, port 8899** (TURN + TURN.X): peg dashboard, live tUSTB/TURN batch auctions, one-click "Sunday-night exit," MM-stress toggle showing the LLF floor, venue fee accrual, guarantee-fund TVL/APY. Self-test: [web-turn/selftest.js](web-turn/selftest.js) (56 checks).

### Project 2 — NIDHI (institutional coin) · `NIDHI_*`

- [docs/NIDHI_WHITEPAPER.md](docs/NIDHI_WHITEPAPER.md) — the **$100M+ wholesale sibling** (1 NIDHI = 1 g = 10,000 TURN): why the cap is a design decision, sovereign-contribution bootstrap (TER model), listing path where the compliance file precedes the liquidity.
- [docs/NIDHI_AUDIT_TRAIL.md](docs/NIDHI_AUDIT_TRAIL.md) — **NIDHI proof-of-reserve audit trail (v1.1)** at tonne scale: 80 good-delivery bars + 20 kilobars at genesis, 8 hash-chained entries, rule-complete attestation cadence, custodian-concentration disclosure, ~$141M head, all hashes verified.
- [web-nidhi/index.html](web-nidhi/index.html) — **runnable console, port 8897**: institutional AP mint/redeem desk, NIDHI/USDC block RFQ on the shared TURN.X venue, vault-receipt ledger — and a **live audit-trail verifier** that recomputes the published hash chain in-browser with SHA-256 and proves the head matches the document (plus a tamper demo). Self-test: [web-nidhi/selftest.js](web-nidhi/selftest.js) (47 checks).

### Shared infrastructure (serves both coins)

- [docs/TURNX_VENUE.md](docs/TURNX_VENUE.md) — **the TURN.X venue, the core design (v0.2)**: market structure (RFQ + 5s sealed batch auctions in a NAV ± 50 bps band), fee engine and 60/40 staker split, the honestly-specified guarantee fund (LLF at NAV − 25 bps, cover-2 sizing, waterfall), unit-economics sensitivity table, zk-passport credential spec, sequencing and regulatory path. Both TURN/USDC and NIDHI/USDC list here.
- [program/turn_stablecoin.rs](program/turn_stablecoin.rs) — Anchor program sketch serving both coins (TURN mint; NIDHI reuses it as a second mint per NIDHI_WHITEPAPER.md §3): oracle-priced mint/redeem, Proof-of-Reserve gate, staleness checks, circuit breaker.

## Run the simulators

No build step — each is a single static page. Two separate consoles, one per coin:

```
# TURN (retail) + TURN.X venue
python -m http.server 8899 --directory turned-crypto/web-turn  # → http://localhost:8899

# NIDHI (institutional)
python -m http.server 8897 --directory turned-crypto/web-nidhi # → http://localhost:8897
```

**Self-tests** — append `?selftest=1` to either URL; results show as a footer
badge + `console.table` + `window.__selftestResults`. Both mutate sim state, so
don't demo in the self-test tab.

- **TURN** (`web-turn/selftest.js`, 56 checks): mint/redeem math to 1e-9, cross-bar
  reserve cascade, breaker semantics, NAV-band quoting, LLF pricing at exactly
  NAV − 25 bps, fee splits, guard rails, chart/table/tooltip contracts.
- **NIDHI** (`web-nidhi/selftest.js`, 47 checks): institutional mint/redeem
  math, guard rails, breaker, NIDHI/USDC block RFQ — and the audit-trail checks
  that recompute the published hash chain in-browser, assert the head equals
  `NIDHI_AUDIT_TRAIL.md`'s, and prove a forged entry is detected.

## Status

**Phase 0 pilot configuration:** the vault holds exactly **one 1 kg kilobar
(999.9)**; supply is **9,800,000 TURN** (980 g backed 1:1, CR 102%,
≈ $135k notional). Scaling is additive — every new attested kilobar adds
~9.8M TURN of issuance headroom, with no design change at any size.

Design + simulator stage. The Anchor program is a reference sketch — it compiles
conceptually against Anchor 0.30 idioms but has not been built on this machine
(no Rust/Solana toolchain installed). Next steps in the whitepaper §9.
