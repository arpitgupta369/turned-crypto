# TURN — fiat, turned crypto
### A sovereign-grade, gold-pegged stablecoin on Solana, secured by Chainlink

Version 0.1 — July 2026

---

## 1. The two-sided problem

**Fiat is stable day-to-day but melts long-term.** A dollar held as cash lost
roughly a fifth of its purchasing power over the last five years; weaker
currencies lost far more. Savers in inflation-prone economies have no neutral,
portable store of value.

**Crypto is portable and neutral but unusable as money.** Bitcoin can move 10%
in a day. Nobody prices rent in an asset with 60% annualized volatility.

**Existing stablecoins only solve half.** USDT/USDC remove crypto volatility
but import fiat debasement — they are dollars, so they melt like dollars, and
they concentrate issuer/banking risk.

**TURN's answer:** peg to the one monetary asset with a 5,000-year track record
and no printer — gold — and deliver it with crypto's settlement properties.

## 2. Precedent: Bhutan's TER

On 17 December 2025, Bhutan's Gelephu Mindfulness City launched **TER**
(Dzongkha for "treasure"), the first sovereign-backed digital gold token:

- issued on **Solana** for speed and cost;
- each token backed by **0.01 g of physical gold** in vaults;
- custodied by **DK Bank**, tokenized with **Matrixdock**;
- positioned as the first digital asset backed by a national gold reserve.

TURN generalizes the TER model into an open, oracle-verified standard rather
than a single-sovereign product. Kyrgyzstan's USDKG shows the same direction of
travel: small states issuing audited, asset-backed digital currencies.

## 3. The peg

> **1 TURN = 0.0001 g (0.1 mg) of fine gold 999.9, redeemable.**

- 1 TURN ≈ **$0.0135** at ~$4,200/oz — a deliberately cent-scale unit, 100×
  finer than TER's 0.01 g, so retail amounts read as whole TURN. 10,000 TURN
  = 1 gram; 10,000,000 TURN = 1 kg bar-equivalent.
- The SPL mint uses 6 decimals: the smallest unit (1e-6 TURN) is 0.1
  *nanogram* of gold — micro-payments stay possible even if gold appreciates.
- TURN is **not** pegged to the dollar. Its USD price floats with gold
  (≈ $135/g at ~$4,200/oz). The peg that never moves is **token : gold mass**.
- Stability claim, stated precisely: TURN removes *crypto-asset volatility*
  (peg arbitrage keeps market price = gold price) and hedges *fiat debasement*
  (gold's long-run purchasing power). It intentionally keeps gold's own
  moderate volatility — that is the asset the holder chose.

### Peg maintenance (arbitrage loop)

| Market state | Arbitrage | Effect |
|---|---|---|
| TURN trades **above** gold | Authorized participants deposit gold/USD, mint at oracle price, sell | Supply up, price down to peg |
| TURN trades **below** gold | APs buy TURN cheap, redeem for gold/USD at oracle price, pocket spread | Supply down, price up to peg |

Because mint and redeem always execute at the **Chainlink XAU/USD fix**, the
band around the peg is bounded by fees + gas (< 30 bps target), exactly like
PAXG/ETF arbitrage but settling in seconds on Solana.

> **v0.2 correction:** arbitrage presumes a liquid secondary venue, which v0.1
> never named — a circular dependency. The venue is now the project's core:
> TURN/USDC is market #2 on **TURN.X** (see [TURNX_VENUE.md](TURNX_VENUE.md)), so the coin
> and the venue de-circularize each other.

## 4. Reserves: RWA tokenization

Every gram behind TURN exists twice, deliberately:

1. **Physical layer** — LBMA good-delivery bars in named vaults (launch target:
   two custodians in different jurisdictions). Quarterly big-4 attestation,
   monthly custodian statements.

   **Phase 0 pilot (current):** exactly **one 999.9 kilobar — 1,000 g — with
   one custodian**, backing **9,800,000 TURN** (980 g at 1:1, CR 102.04%,
   ≈ $135k notional). Growth is additive and mechanical: each additional
   attested kilobar raises issuance headroom by ~9.8M TURN. No parameter of
   the design changes as bars are added — the pilot *is* the system, small.
2. **On-chain layer** — each bar is minted as a **vault-receipt NFT**
   (bar serial, refiner, fineness, grams, vault, custodian signature hash).
   The fungible TURN supply is program-constrained to
   `sum(grams of live vault receipts) ≥ 0.0001 × total TURN supply` — the
   **collateralization invariant**, enforced at mint time, not by policy.

Target collateral ratio ≥ **100%** at all times, operated at ~102% buffer.

## 5. Chainlink plumbing

| Service | Role in TURN |
|---|---|
| **Data Feed XAU/USD** (Solana) | The only price used for mint/redeem quoting. Staleness gate: reject if `now - round.timestamp > 90 s` or round not final |
| **Proof of Reserve** | Independent feed attesting custodian-reported vaulted grams. The program refuses any mint that would push supply above the latest PoR value |
| **CCIP** (phase 2) | Burn-and-mint transport of TURN to EVM chains — no wrapped-asset multisig risk |
| **Automation** (phase 2) | Scheduled invariant sweeps; auto-pause if PoR heartbeat missed |

Circuit breaker: if the PoR feed goes stale (> 24 h) or reserves < supply,
the program flips to **redeem-only mode** — holders can always exit, nobody
can dilute.

## 6. Mint / redeem lifecycle

**Mint (institutional / AP):**
1. AP wires USD or delivers gold to custodian.
2. Custodian confirms; tokenizer mints/updates the vault-receipt NFT.
3. PoR feed updates attested grams.
4. AP calls `mint_turn(usd_amount)` → program reads XAU/USD round, checks
   staleness + PoR headroom, mints `usd / price_per_gram × 10,000` TURN.

**Redeem:**
1. Holder calls `redeem_turn(amount)` → TURN burned immediately.
2. Payout in USDC at the same oracle round, or physical gold delivery above a
   1 kg minimum (= 10,000,000 TURN; TER-style sovereign vault pickup optional).

Retail flow: buys TURN on DEX/CEX at market — arbitrage keeps market ≈ oracle.

## 7. Why Solana

- **Fees**: mint/redeem/transfer each < $0.01 — a remittance-grade cost base.
- **Latency**: ~400 ms slots; peg arbitrage reacts within a block or two.
- **Token extensions**: metadata pointer, optional transfer-hook for
  jurisdictional compliance, permanent-delegate deliberately **not** used
  (holders' TURN cannot be clawed back).
- **Precedent**: TER itself chose Solana; PYUSD and USDC run natively there.

## 8. Risk register (honest version)

| Risk | Mitigation |
|---|---|
| Custodian failure / seizure | Two custodians, two jurisdictions; vault-receipt NFTs make any shortfall publicly visible immediately |
| Oracle failure | Staleness gates + redeem-only circuit breaker; PoR independent of issuer |
| Gold price volatility | Disclosed as designed behavior — TURN is a gold instrument, not a USD instrument |
| Regulatory | Commodity-backed token framing (PAXG precedent); sovereign partnership path (TER precedent) |
| Depeg on venue | Only mint/redeem define the peg; venue price dislocations are arbitrage opportunities, not protocol failures |
| Program exploit | Anchor + audits; mint authority is the program PDA only; upgrade authority behind timelock + multisig |

## 9. Roadmap — superseded

The v0.1 roadmap treated issuance as the product. Issuance fees are one-time
and commoditizing; recurring venue fees on secondary flow are the business.
The current sequencing (venue-first wedge: tokenized T-bill market #1, TURN/USDC
market #2, LLF-backed 24/7 exit, zk-passport compliance rail) lives in
**[TURNX_VENUE.md](TURNX_VENUE.md) §8**, with unit economics in §5. The coin's role:
24/7 settlement leg and guarantee-fund collateral (TURNX_VENUE.md §7).

## 10. Comparison

| | **TURN** | TER (Bhutan) | PAXG | USDT/USDC |
|---|---|---|---|---|
| Anchor asset | Gold, 0.1 mg | Gold, 0.01 g | Gold, 1 oz | USD |
| Chain | Solana | Solana | Ethereum | Multi |
| Fiat-debasement hedge | ✅ | ✅ | ✅ | ❌ |
| Crypto-volatility free | ✅ (peg arb) | ✅ | ✅ | ✅ |
| Oracle-gated supply (PoR) | ✅ program-enforced | attestation-based | attestation-based | attestation-based |
| Fees to transfer | <$0.01 | <$0.01 | $1–20 gas | varies |
| Redeemable for metal | ✅ (≥1 kg) | sovereign program | ✅ (≥1 bar) | n/a |
