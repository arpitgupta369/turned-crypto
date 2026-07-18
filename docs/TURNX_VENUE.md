# TURN.X — the venue where tokenized treasuries actually trade
### RWA secondary liquidity, specified precisely

Version 0.2 — July 2026. Companion to [TURN_WHITEPAPER.md](TURN_WHITEPAPER.md); this
document supersedes its roadmap. **The venue is the wedge; the gold coin is
the settlement leg.**

---

## 0. What changed and why

TURN v0.1 was an issuance-layer design. Issuance is commoditizing — Securitize,
Ondo, Matrixdock and a dozen others will tokenize a fund for basis points, once.
The venue seat is empty, and venues capture recurring fees on every transfer,
forever. So v0.2 inverts the project: **TURN.X, an RFQ + batch-auction market
for tokenized treasuries (and TURN gold), is the product. TURN is its
24/7-settling cash leg.**

## 1. The problem, sized with real numbers (July 2026)

- Tokenized U.S. treasuries: **≈ $14.8B across 82 assets, ~65,700 holders,
  yielding ~3.35%** (rwa.xyz, June 2026). Total tokenized RWA ex-stablecoins
  crossed **$22B** in May 2026, roughly 5× in two years.
- The largest single asset, BlackRock's BUIDL (**~$2.8B**), trades on **zero**
  continuous secondary venues. Exit paths: primary redemption through the
  transfer agent in business-day windows, or Circle's capacity-limited instant
  USDC facility. Every other major asset (BENJI, OUSG, USDY) has the same
  shape: whitelisted wallets, primary windows, no order book.
- Academic and industry reviews agree on the defect: low secondary volumes,
  long holding periods, regulatory gating, and **the absence of compliant
  secondary markets** — not absence of demand. 65,700 holders is a market
  with no exchange.
- Projection spread, stated honestly: BCG's bull case is **$16T tokenized by
  2030**; McKinsey's conservative case is **~$2T ex-stablecoins**. The venue
  thesis clears its hurdle rate even at the McKinsey number (see §5).

**Precision about what "illiquidity" means here.** The underlying asset (a
T-bill fund) is one of the most liquid instruments on earth. The token wrapper
is illiquid for exactly three removable reasons:

| Cause | Mechanism | TURN.X removal |
|---|---|---|
| Whitelist gating | Transfers revert unless both wallets are on the issuer's list | zk-passport: one credential standard accepted across issuers (§6) |
| Primary-window-only exit | NAV redemption T+0/T+1, business hours, via transfer agent | 24/7 RFQ + auctions; LLF guarantees the clock never matters (§4) |
| No price discovery | No venue ⇒ no bid ⇒ holders don't sell ⇒ no venue | Batch auctions anchored to the Chainlink NAV feed bootstrap a two-sided book (§3) |

## 2. Market structure: what TURN.X is

Not a CLOB, not an AMM. Tokenized treasuries are NAV-anchored instruments —
their fair value is *published* (Chainlink SmartData NAV feeds). Price
discovery is about **basis around NAV** (0–50 bps), which is an RFQ/auction
problem, not an order-book problem. AMM LPs would be adversely selected on
every NAV update; a CLOB needs continuous MM attention the market can't pay
for yet.

**Two mechanisms, one book:**

1. **RFQ (block flow, ≥ $250k).** Requester broadcasts size+side; whitelisted
   MMs respond within a 500 ms window; best price wins; atomic DvP settles
   asset-vs-TURN (or USDC) in one Solana transaction. MMs pre-post margin
   (110% of max open quote notional) in the clearing PDA, so a winning quote
   *cannot* fail to settle — it executes against escrowed balances or not at all.
2. **Frequent sealed batch auction (retail/continuous, every 5 s).** All
   orders in a window clear at one uniform price. Sealed + uniform kills MEV,
   sniping, and latency racing; 5 s cadence matches Solana finality and NAV
   update frequency. Reference band: clearing price must sit inside
   **NAV ± 50 bps** or the auction fails over to LLF/halt (§4).

**Oracle wiring (the Chainlink plumbing, precisely):**
- **SmartData NAV feed** per listed asset → auction reference band + LLF strike.
- **XAU/USD Data Feed** → TURN cash-leg conversion (unchanged from v0.1).
- **Proof of Reserve** → listing requirement: no PoR, no listing.
- Staleness gates as in the v0.1 program: stale NAV ⇒ that market halts
  new auctions; open positions and withdrawals unaffected.

## 3. Fee engine (recurring, the whole point)

| Flow | Fee | Note |
|---|---|---|
| Batch auction taker | **2.0 bps** | uniform-price fills |
| RFQ taker | **1.5 bps** | block size discount |
| Maker | 0 | subsidize the scarce side |
| LLF fill | **25 bps** (the NAV haircut) | priced inventory risk, not a fee (§4) |
| Listing | flat, at-cost | listings are demand generation, not revenue |

**Split: 60% to the guarantee fund (stakers) / 40% to venue treasury.**
The token monetization *is* this split — staking TURN into the fund earns the
fee stream in exchange for backstopping the venue (§4). Fees accrue per-fill,
on-chain, auditable.

## 4. The guarantee fund, specified honestly

Two corrections to the casual version of the venue thesis:

**(a) Atomic DvP means classic settlement failure is not a real risk.** Both
legs sit in escrow before the match; the swap is one transaction. A fund that
"insures settlement" on an atomic venue insures nothing. What actually needs
insurance:

| Covered event | Real-world analogue | Payout trigger |
|---|---|---|
| **LLF inventory loss** | Specialist's obligation to quote | Fund warehouses tokens bought at NAV−25 bps; if primary redemption Monday nets < purchase price (NAV error, gate, fund halt), the fund eats the difference |
| **Oracle error fills** | Clearly-erroneous-trade rules | Fill executed on a NAV round later voided by the feed operator ⇒ counterparty made whole from the fund |
| **Issuer action mid-flow** | Transfer-agent freeze | Tokens frozen/blacklisted between auction match and redemption ⇒ holder compensated at last NAV |

**(b) "No inventory risk" is true only while MMs are quoting.** The product
being sold — *guaranteed* exit on a Sunday night — requires a buyer of last
resort when they aren't. That is the **Liquidity-of-Last-Resort Facility
(LLF)**: if no RFQ/auction bid ≥ NAV − 25 bps exists, the guarantee fund
itself bids **NAV − 25 bps**, warehouses the tokens, and redeems at the next
primary window (T+1 to T+3). The 25 bps haircut prices 1–3 days of T-bill
NAV risk (daily σ of a 3-month bill fund ≈ 1–2 bps — a ~10× cushion) plus
gate risk. This converts "best-effort liquidity" into a **priced, capped,
collateralized guarantee** — the thing the fee actually pays for.

**Sizing (cover-2, CCP-style):** fund TVL ≥ 2 × the aggregate LLF caps of all
live markets. **Pilot parameters (current, matching the 1 kg coin pilot):**
LLF cap $25k on the single sandbox market ⇒ fund floor 2 × $25k = **$50k**
(≈ 3.7M TURN staked). Launch parameters: LLF cap $5M per market, two markets ⇒
2 × (2 × $5M) = fund floor **$20M**; per-window LLF utilization capped at 20% of fund; utilization > 60%
⇒ LLF haircut widens to 50 bps; > 85% ⇒ LLF suspends (venue degrades to
best-effort, disclosed on-status-page, exactly like an exchange circuit breaker).

**Waterfall on a covered loss:** defaulting/erroneous MM's margin → guarantee
fund (stakers, pro-rata) → venue treasury buffer → socialized haircut on the
affected market only. Stakers earn 60% of venue fees for bearing tranche 2;
unstaking has a 7-day notice so the fund can't run during stress.

**What stakers earn (worked):** at $10B annual matched volume and ~1.8 bps
blended fee ⇒ $1.8M venue revenue ⇒ $1.08M to a $20M fund ⇒ **5.4% base APY**
in fees, on top of the staked asset's own nature (TURN = gold). LLF haircut
capture adds cyclical upside (it earns most in the stress weeks when the
venue's guarantee is doing its job).

## 5. Unit economics & sensitivity (show the arithmetic)

Revenue = AUM × annual turnover velocity × blended fee (1.8 bps), venue-wide.

| Tokenized AUM | Velocity 0.2× | 0.5× | 1.0× | 2.0× |
|---|---|---|---|---|
| $15B (today) | $0.5M | $1.4M | $2.7M | $5.4M |
| $100B (2027–28 path) | $3.6M | $9.0M | $18M | $36M |
| $500B | $18M | $45M | $90M | $180M |
| $2T (McKinsey 2030) | $72M | $180M | $360M | $720M |

Context: US equities turn over > 1× annually; money-market funds far less.
Even the **pessimistic cell that matters** ($100B AUM, 0.2× velocity, ~15%
venue share ⇒ ~$0.5M) funds a lean team; the base case ($500B, 0.5×, 30%
share) is a **$13M/yr** run-rate business with ~75% gross margins and no
balance-sheet growth requirement outside the fund. Gross margin is structural:
marginal cost of a fill is a Solana transaction.

**Why this beats credit on risk-adjusted basis (kept, sharpened):** lending
earns NIM but eats defaults, and cross-jurisdiction recourse is a legal
problem no protocol fixes (Celsius, Genesis, early Maple). The venue's loss
exposure is capped at the LLF (§4) — bounded, priced, collateralized — vs
credit's unbounded tail. Credit is phase 3, entered with the flow/settlement
data the venue accumulates (who redeems, who gates, realized basis vol per
issuer — the underwriting dataset nobody else will have).

**A caveat the thesis needs (gap fixed):** "venues out-earn issuers" is a
tendency, not a law — it holds where the venue owns liquidity *and* the
listing is undifferentiated. The defensible claim: recurring bps on flow with
capped downside beats one-time bps on issuance and beats NIM-minus-defaults
per unit of risk. That is sufficient, so it is the claim we make.

## 6. zk-passport: the compliance rail (phase 1, not phase 2)

Institutions cannot post orders on a public venue that leaks their positions,
and issuers cannot accept transfers outside their whitelist. Both dissolve
with one primitive:

- **Credential:** a KYC provider (regulated verifier) issues a Verifiable
  Credential off-chain. The holder generates a zk-proof of the *predicate*
  `{KYC-verified ∧ sanctions-screened ≤ 30 days ∧ jurisdiction ∈ asset's
  allowlist ∧ accreditation tier ≥ asset's floor}` — revealing nothing else.
  Proof lives in the wallet; re-proved per epoch (30 days) and on revocation-
  list update.
- **Enforcement:** each listed asset is Token-2022 with a **transfer hook**
  that verifies the proof against the asset's policy PDA on every transfer —
  *including* auction settlement. The issuer's compliance requirement is
  satisfied mechanically; the venue never learns who traded; the issuer never
  learns positions, only that every holder satisfies the policy.
- **Why issuers adopt it:** one integration replaces their per-wallet
  whitelist ops, *and* it is the listing requirement for the only venue with
  exit liquidity. The credential standard is itself a moat — asset #83
  launches compliant with TURN.X on day one.

## 7. How TURN (the coin) fits now

1. **Settlement leg / quote currency.** Every market quotes vs TURN and USDC.
   TURN is the leg that itself never closes: gold NAV publishes 24/7 via
   XAU/USD, unlike a T-bill fund's business-day NAV — the natural weekend
   numéraire.
2. **Guarantee-fund collateral.** Staked TURN is productive gold: base fee
   APY (§4) denominated in an asset that is itself the venue's cash leg.
3. **Fixes v0.1's circular peg argument:** the whitepaper assumed arbitrage
   holds the peg but named no venue. TURN's own 24/7 exit *is* TURN.X market
   #2 (TURN/USDC). The coin and the venue de-circularize each other.

## 8. Sequencing (narrow wedge, in order)

1. **Market #1: the deepest tokenized T-bill fund vs TURN/USDC.** One asset,
   one habit: "exit at NAV±bps, any hour." LLF live from day one — the
   guarantee *is* the marketing.
2. **Market #2: TURN/USDC** (the coin's own secondary liquidity).
3. **Markets #3–n:** remaining treasury funds (BENJI/USDY/OUSG-class) — same
   NAV-band template, listing gated on PoR + NAV feed + zk-passport policy.
4. **Phase 2:** tokenized gold cross (TURN/PAXG basis), repo-style lending of
   warehoused LLF inventory.
5. **Phase 3:** credit, underwritten by venue flow data (§5).

Regulatory path, stated without hand-waving: US-persons access requires
ATS/broker-dealer registration (the Securitize ATS precedent) — slow, so
phase 1 launches in MiCA's DLT-pilot / ADGM / VARA perimeter with US persons
geo-fenced *by the zk-passport jurisdiction predicate itself* (the compliance
rail is also the geo-fence). The venue's order in each jurisdiction follows
its credential verifiers.

## 9. What the simulator now demonstrates

The dashboard ([web/index.html](../web/index.html)) runs at pilot scale (1 kg
vault, 9.8M TURN, $50k fund) and compresses time ~400× — each 3 s auction tick
stands for a ~20-minute window — so the fee/APY figures annualize to the §5
model rather than to nonsense. It has a venue section:
live NAV-banded batch auctions for a model T-bill token (tUSTB), best
bid/ask from three simulated MMs, one-click **"Sunday-night exit"** that fills
at best bid — and a **stress toggle** that pulls all MM quotes so you can
watch the LLF catch the same order at NAV − 25 bps, the guarantee fund absorb
the inventory, and the fee/APY counters keep accruing. The claim of §4 is
watchable: liquidity is guaranteed *because* someone identifiable is paid to
warehouse the tail.
