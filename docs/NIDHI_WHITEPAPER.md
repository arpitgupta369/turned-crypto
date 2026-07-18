# NIDHI — the institutional reserve leg
### A gold-backed settlement token launched at $100M+ cap

Version 0.1 — July 2026. Sibling to [TURN](TURN_WHITEPAPER.md); shares the vault,
the Solana + Chainlink stack, and TURN.X ([TURNX_VENUE.md](TURNX_VENUE.md)).

> **NIDHI** (निधि, Sanskrit "treasure / reserve fund") is the *wholesale* leg.
> **TURN** is the *retail* leg. Same gold, two denominations.

---

## 0. Why a second coin at all

TURN is deliberately cent-scale (1 TURN = 0.1 mg gold ≈ $0.0135) so retail
balances read as whole tokens. That same fineness makes TURN awkward for
institutions: a $10M settlement is 740 million TURN. And TURN's honest launch
path is a **1 kg pilot** — it *cannot* claim a $100M cap on day one without
lying about its reserves.

NIDHI solves the other end of the barbell:

| | **TURN** (retail) | **NIDHI** (wholesale) |
|---|---|---|
| Peg | 1 TURN = 0.0001 g Au | **1 NIDHI = 1 g Au 999.9** |
| Unit value (~$135/g) | ≈ $0.0135 | ≈ **$135** |
| Launch reserve | 1 kg pilot | **1 tonne + 2% buffer (1,020 kg)** |
| Launch supply | 9.8 M TURN | **1,000,000 NIDHI** |
| Launch market cap | ≈ $132 k | **≈ $135 M** (clears the $100M+ target) |
| Bootstrap | organic, additive kilobars | **sovereign / institutional reserve contribution (TER model)** |
| Audience | wallets, payments, remittance | funds, treasuries, exchange settlement |
| SPL decimals | 6 | 9 |

**They are the same metal.** 1 NIDHI = 10,000 TURN by construction (1 g = 0.1 mg
× 10,000). NIDHI is redeemable → TURN (1:10,000), → USDC (at the oracle), or →
physical (≥ 1 kg = 1,000 NIDHI). At launch each coin holds its own attested
reserve and its own audit trail (TURN's 1 kg pilot; NIDHI's tonne); at
production the reserves consolidate under **one** Proof-of-Reserve feed and the
invariant is enforced on their *combined* gold claim:

```
reserve_grams  ≥  supply_NIDHI  +  supply_TURN / 10,000
```

## 1. Why $100M+ is a design decision, not a valuation

From the exchange-listing ladder: **no venue publishes a market-cap minimum.**
The Tier-1 gate (Binance/Coinbase/OKX/Kraken) is not size — it is the
**compliance file**: reserve attestations, custodian agreements, a legal
opinion on commodity-token classification, and a continuous, tamper-evident
**audit trail**. PAXG won its listings on that file, not on its cap.

So NIDHI is built the other way round from a memecoin: **the audit trail exists
before the liquidity.** The $135M cap is simply what 1 tonne of contributed
sovereign gold *is* — it is not a target to pump toward. See
[NIDHI_AUDIT_TRAIL.md](NIDHI_AUDIT_TRAIL.md) for the running, hash-chained
proof-of-reserve ledger with real reproducible SHA-256 hashes and its
verification recipe.

## 2. Reserve & bootstrap (the honest version)

You cannot buy a tonne of gold on the open market as a startup without moving
the price and without a year of settlement risk. Every credible sovereign-scale
gold token was **seeded from existing bullion**:

- **TER** (Bhutan, Dec 2025) — Gelephu Mindfulness City contributed gold reserve,
  DK Bank custody, Matrixdock tokenization.
- **USDKG** (Kyrgyzstan) — state gold/reserves, audited.

NIDHI's launch reserve is **1,020 kg contributed by a sovereign or licensed
bullion institution** (1 tonne backing + a 2% operating buffer, matching TURN's
102% target) into segregated, allocated custody. A sovereign contribution
arrives at the contributor's own custodian, so **genesis is single-custodian by
nature** (disclosed in the trail); a second custodian in a second jurisdiction
comes in with the first authorized-participant flows, and policy caps any
single custodian at 95% of reserve thereafter. The contributor receives the
genesis **1,000,000 NIDHI** (a 1,000 kg claim against the 1,020 kg reserve) and
becomes the first authorized participant. No fractional promises, no "reserve
coming soon" — the reserve is attested **before** genesis mint (audit trail
`seq 0` is the pre-mint attestation, `seq 1` is genesis).

## 3. Stack (identical to TURN, sized up)

- **Chain:** Solana. Sub-cent transfers; a $10M NIDHI settlement costs a fraction
  of a cent and finalizes in ~400 ms.
- **Oracles:** Chainlink **XAU/USD** Data Feed prices mint/redeem; **Proof of
  Reserve** caps combined supply at attested grams; staleness → redeem-only.
- **RWA:** each bar is a vault-receipt NFT (serial, refiner, fineness,
  vault, custodian). The launch reserve holds the tonne in **80 good-delivery
  bars (12.5 kg)** and the 2% buffer in **20 kilobars (1 kg)** — every serial
  enumerated and hash-committed in the audit trail's bar list.
- **Program:** the same Anchor program as TURN ([../program/turn_stablecoin.rs](../program/turn_stablecoin.rs)),
  a second mint with 9 decimals and `NANOGRAMS_PER_UNIT = 1` (1 base unit at 9
  decimals = 1 ng; 1 whole NIDHI = 1 g = 1e9 ng). The PoR check sums both mints.
- **Venue:** NIDHI/USDC is a TURN.X market from day one; NIDHI is the natural
  institutional settlement leg beside TURN's retail leg.

## 4. Governance & listing path

1. **Reserve attested** (auditor + custodian) → audit trail `seq 0`.
2. **Genesis mint** to contributor → `seq 1`.
3. **NIDHI/USDC on TURN.X**; NIDHI/TURN internal convertibility live.
4. **DEX (Raydium/Orca)** pool + CMC/CoinGecko tracking — open at any size.
5. **Tier-2 CEX** (MEXC/Gate) once secondary volume + market-making are in place.
6. **Tier-1** on the strength of the compliance file: quarterly Big-4
   attestations, monthly custodian statements, the continuous audit trail, and
   a commodity-token legal opinion (PAXG precedent).

The audit trail — [NIDHI_AUDIT_TRAIL.md](NIDHI_AUDIT_TRAIL.md) — is the spine of
steps 1 and 6: its `seq 0` is the pre-mint attestation, `seq 1` the genesis
mint, and every subsequent mint/redeem/attestation is hash-chained to it.
