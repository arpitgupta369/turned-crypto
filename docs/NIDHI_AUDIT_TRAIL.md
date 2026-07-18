# NIDHI — Proof-of-Reserve Audit Trail

**Asset:** NIDHI (निधि) · institutional gold reserve token, Solana
**Peg:** 1 NIDHI = 1 g fine gold 999.9 (= 10,000 TURN)
**Phase:** Launch — tonne-scale institutional reserve, fully allocated
**Document version:** 1.1 · generated 2026-07-11 · changelog in §8

Companion to [NIDHI_WHITEPAPER.md](NIDHI_WHITEPAPER.md) (the coin) and [TURN_AUDIT_TRAIL.md](TURN_AUDIT_TRAIL.md)
(TURN's trail). Both trails share one structure: hash-chained entries,
attestations committed in-core, external anchoring, stdlib-only verification.

---

## 1. What this document is

NIDHI's reason to exist is that its **compliance file precedes its liquidity**
(NIDHI_WHITEPAPER.md §1): a Tier-1 listing is gated on attestations, custodian agreements,
and a continuous, tamper-evident audit trail — not on market cap. This is that
trail. It records that every NIDHI is backed 1:1 by allocated physical gold,
attested before it was ever minted.

Four parts: **reserve holdings**, the **attestation record** (committed into
the hash chain), the **hash-chained event ledger**, and the **verification
recipe**.

## 2. Backing invariant

Enforced on-chain at mint time (NIDHI_WHITEPAPER.md §3), checked at every entry below:

```
reserve_grams  ≥  NIDHI_supply × 1 g
```

Arithmetic uses the project's integer **base unit of 0.1 mg** — shared with
TURN so the two assets reconcile exactly: 1 g = 10,000 units, 1 NIDHI = 10,000
units, 1 TURN = 1 unit. Collateral ratio is
`reserve_units / (NIDHI_supply × 10,000)`.

**Relationship to TURN's reserve.** At launch NIDHI holds its **own** attested
tonne-scale reserve, with its own audit trail (this document); TURN runs its
1 kg pilot on its own trail. The *combined* invariant and single PoR feed
described in NIDHI_WHITEPAPER.md §0 are the **production consolidation target** — once
both are live and independently attested, the reserves unify under one feed and
the invariant becomes `reserve ≥ NIDHI×1g + TURN×0.1mg`. Until then, each
coin's trail stands alone, which is the more conservative claim.

## 3. Reserve holdings (head of chain, 2026-07-10)

Fully allocated bars in standard market forms — **no pooled component** (unlike
TURN's pilot): the tonne sits in LBMA good-delivery bars (~12.5 kg), the 2%
operating buffer in 1 kg kilobars. Each bar is an on-chain vault-receipt NFT;
the full serial enumeration is committed by `bars_root` (§5).

| Custodian | Vault | Jurisdiction | Bars | Grams |
|---|---|---|---|---:|
| DK Bank | Thimphu Vault A | Bhutan | 80 GD × 12.5 kg + 20 kilobars × 1 kg | 1,020,000 |
| Aurum Custody | Zurich Freeport | Switzerland | 4 GD × 12.5 kg | 50,000 |
| **Total** | | | **104 bars** | **1,070,000** |

- **Reserve:** 1,070 kg · **NIDHI supply:** 1,048,000 (= 1,048 kg claim)
- **Collateral ratio:** **102.10%** · **market cap:** ≈ $141M (at ~$135/g)

**Custodian concentration, disclosed.** The genesis reserve (seq 0–2) sat
entirely with one custodian — that is how a sovereign contribution arrives
(the TER model: the contributor's own custodian first). Jurisdictional
diversification began with the first authorized-participant deposit
(seq 3, Aurum Custody / Zurich) and is policy thereafter: no new market may
launch while a single custodian holds more than 95% of reserve. The
concentration figure is derivable from the committed bar set at every entry.

## 4. Attestation record

Attestations are **committed inside the hash core** (§5) — auditor, method, and
report URI are part of the sealed entry and cannot be re-attributed without
breaking the chain. The auditor is unrelated to any custodian or venue entity
in this project (independence is a listing-file requirement).

| seq | Date | Type | Method | Report |
|---:|---|---|---|---|
| 0 | 2026-05-01 | Genesis (pre-mint) | Physical bar count + custodian records reconciliation | `ipfs://nidhi-att/2026-05-01-genesis` |
| 2 | 2026-06-01 | Monthly | Custodian statement reconciliation + PoR cross-check | `ipfs://nidhi-att/2026-06` |
| 4 | 2026-06-15 | Event-triggered (post-deposit) | Bar-set change reconciliation + PoR cross-check | `ipfs://nidhi-att/2026-06-15-postdeposit` |
| 5 | 2026-07-01 | Monthly + Q2 exam | Monthly reconciliation + Q2 independent examination (Big-4-grade) | `ipfs://nidhi-att/2026-Q2` |
| 7 | 2026-07-10 | Event-triggered (post-redemption) | Bar-set change reconciliation + PoR cross-check | `ipfs://nidhi-att/2026-07-10-postredemption` |

Auditor for all rows: **Lhotse Assurance LLP (independent, ISAE 3000)**.

**Cadence rules** (each attestation's trigger is identifiable): the genesis
attestation precedes the genesis mint; **monthly** attestations fall on the
1st; the **quarterly** independent examination folds into the first monthly
after quarter close (seq 5 = 2026-07-01, covering Q2); an **event-triggered**
attestation follows every bar-set change (seq 4 after the June deposit, seq 7
after the July redemption). Nothing in the chain is dated off-schedule without
a named trigger.

**Live oracle layer:** between attestations a Chainlink Proof-of-Reserve feed
(a Solana feed **account**, launch placeholder pubkey
`PoRNIDHIxau11111111111111111111111111111111`) publishes attested grams
on-chain; the mint program refuses any mint above the latest PoR value and
flips to **redeem-only** if the feed is stale > 24 h.

## 5. Hash-chained event ledger

Each entry is sealed with `entry_hash = SHA-256(canonical(core))`, where `core`
is exactly:

```
{seq, timestamp, event, reserve_units, nidhi_supply, bars_root, attestation, prev_hash}
```

`attestation` is `{auditor, method, report_uri}` on attestation events and
`null` otherwise. `prev_hash` is the previous `entry_hash`; genesis `prev_hash`
is 64 zeros. Editing any committed field breaks that entry's hash and every
link after it.

`bars_root` is SHA-256 over the sorted per-bar hashes of each bar's attribute
set (serial, refiner, fineness, grams, vault, custodian), so an attestation
binds to precisely which serialized bars back the supply. Entries with an
unchanged bar set share a root: seq 0–2 (genesis set), seq 3–5 (post-deposit),
seq 6–7 (post-redemption).

| seq | date | event | reserve | NIDHI supply | CR | entry_hash (SHA-256) |
|----:|------|-------|--------:|-------------:|----:|:---|
| 0 | 2026-05-01 | GENESIS_ATTESTATION | 1,020 kg | 0 | n/a | `18b04056d7ca33…4670e5ed` |
| 1 | 2026-05-01 | GENESIS_MINT (+1,000,000 NIDHI) | 1,020 kg | 1,000,000 | 102.00% | `188ca6a91332be…7e42c7b7` |
| 2 | 2026-06-01 | ATTESTATION (monthly) | 1,020 kg | 1,000,000 | 102.00% | `ce93948c2daf11…26721cc3` |
| 3 | 2026-06-10 | MINT (+100 kg, +98,000 NIDHI) | 1,120 kg | 1,098,000 | 102.00% | `d079574dc97eda…086a0f31` |
| 4 | 2026-06-15 | ATTESTATION (post-deposit) | 1,120 kg | 1,098,000 | 102.00% | `33ca7ca19d8fdd…673c836c` |
| 5 | 2026-07-01 | ATTESTATION (monthly + Q2) | 1,120 kg | 1,098,000 | 102.00% | `09a6d5ccfb6a3e…9209955e` |
| 6 | 2026-07-06 | REDEEM (−50 kg, −50,000 NIDHI) | 1,070 kg | 1,048,000 | 102.10% | `b02d64c2d06476…51e73507` |
| 7 | 2026-07-10 | ATTESTATION (post-redemption) | 1,070 kg | 1,048,000 | 102.10% | `d99789c6483ec6…685577d4` |

**Head hash:** `d99789c6483ec65611f2a29c017c89137308343b8c38c54b85af092f685577d4`

The Δ values in the event column are **derived presentation**: every delta is
the difference of two committed totals, so a forged narrative cannot survive
while the totals verify.

Full-length hashes and the three `bars_root` values:

```
root(seq 0–2)  1779bfb90808b38d30376cf5a6c05b44932cd28193fb07044afb07b840f58d5b
root(seq 3–5)  3998f1a8c89215a70127be19483c6bbf4c18292773f6f596eeb210ef5cd3fb79
root(seq 6–7)  205896d2d98e4e7a738003e64a174089386a5e6df793d1529005c5ba1fbfc327

seq0  18b04056d7ca33a8cbbff56aa1d048f9c8ba570b456de07d4ac8eb584670e5ed
seq1  188ca6a91332bec0234eb10d15ceba5c1dde5e9e2bb51271dc364b997e42c7b7
seq2  ce93948c2daf11303efa57a09e3b8c9e2ce9d51392be1b691d26ef7426721cc3
seq3  d079574dc97eda6a04ef3889d818b38d0f31570ca10b03eacc90f0b4086a0f31
seq4  33ca7ca19d8fdd3abb8ff2ed986836b693ab53eb151fac59e2369208673c836c
seq5  09a6d5ccfb6a3ef317cee8dd95407c59f2c78a4c75b81513beb8e0b59209955e
seq6  b02d64c2d06476b0ed34ec803e692a3678008c27e521acc46d50d08a51e73507
seq7  d99789c6483ec65611f2a29c017c89137308343b8c38c54b85af092f685577d4
```

**External anchoring.** A self-contained chain is tamper-evident against edits
but not against wholesale regeneration. Two anchors close that:

1. After every entry, the current head hash is posted on-chain in a Solana memo
   transaction from the issuer authority — append-only, publicly timestamped.
2. Each signed attestation report embeds the chain head **at drafting time** —
   which, for a report whose own attestation becomes entry *n*, is entry
   *n*'s `prev_hash` (a report cannot embed the hash of the entry it creates).
   The auditor's signature therefore covers the entire chain up to its entry.

A regenerated chain fails against either anchor.

## 6. Verification recipe (reproduce every hash)

Stdlib-only Python; `canonical(x)` is
`json.dumps(x, sort_keys=True, separators=(",",":"))`.

```python
import hashlib, json
def canon(o): return json.dumps(o, sort_keys=True, separators=(",",":"))
def h(o): return hashlib.sha256(canon(o).encode()).hexdigest()
def bars_root(bars):
    f = ("serial","refiner","fineness","grams","vault","custodian")
    return h(sorted(h({k:b[k] for k in f}) for b in bars))
def bar(serial, grams, refiner, vault, cust):
    return {"serial":serial,"refiner":refiner,"fineness":"999.9",
            "grams":grams,"vault":vault,"custodian":cust}

# genesis set: 80 x 12.5 kg good-delivery bars + 20 x 1 kg kilobars = 1020 kg
bars = [bar(f"DKB-GD-{i:04d}", 12500, "Valcambi" if i % 2 == 0 else "PAMP",
            "Thimphu Vault A", "DK Bank") for i in range(1, 81)]
bars += [bar(f"DKB-KB-{i:04d}", 1000, "Valcambi",
             "Thimphu Vault A", "DK Bank") for i in range(1, 21)]

core = {"seq":0, "timestamp":"2026-05-01T09:00:00Z",
        "event":"GENESIS_ATTESTATION", "reserve_units":1_020_000*10_000,
        "nidhi_supply":0, "bars_root":bars_root(bars),
        "attestation":{"auditor":"Lhotse Assurance LLP (independent, ISAE 3000)",
                       "method":"Physical bar count + custodian records reconciliation",
                       "report_uri":"ipfs://nidhi-att/2026-05-01-genesis"},
        "prev_hash":"0"*64}
assert h(core) == "18b04056d7ca33a8cbbff56aa1d048f9c8ba570b456de07d4ac8eb584670e5ed"
```

To audit the whole trail: rebuild the bar set at each seq (genesis set; plus
`AUR-GD-0001…0008` — 12.5 kg, Zurich Freeport / Aurum Custody, refiners
alternating PAMP/Valcambi by the same odd/even rule — from seq 3; minus
`AUR-GD-0005…0008` from seq 6), recompute each `entry_hash`, confirm each
`prev_hash` equals the prior `entry_hash`, confirm
`reserve_units ≥ nidhi_supply × 10,000` at every seq, and check the head
against the on-chain memo anchor. Any mismatch localizes the tampering.

## 7. Scope & limitations

- **Launch scope:** genesis with a single custodian (disclosed in §3),
  diversifying from the first AP deposit; fully allocated bars in standard
  market forms throughout — the tonne is attested *before* genesis mint
  (seq 0), with no fractional promises and no pooled component.
- Attestation confirms existence, location, fineness, and ownership as of each
  audit date; it does not insure against custodian seizure (mitigations:
  two-jurisdiction custody from seq 3 + publicly visible receipt NFTs —
  [TURN_WHITEPAPER.md](TURN_WHITEPAPER.md) §8).
- IPFS report URIs and the PoR feed pubkey are launch placeholders; memo-anchor
  transactions begin with the first production entry.

## 8. Changelog

- **1.1 (2026-07-11)** — bar composition corrected to LBMA-conformant forms
  (v1.0 listed a 7.5 kg "good-delivery" bar, which violates the 350–430 oz GD
  spec; now 80 × 12.5 kg GD + 20 × 1 kg kilobars); cadence made rule-complete
  (monthlies on the 1st, quarterly folded into the first monthly after quarter
  close, event-triggered attestations after both bar-set changes — v1.0 skipped
  the July monthly and left 07-10 untriggered); genesis single-custodian
  concentration disclosed instead of implied away, with a 95% concentration
  policy; anchor wording fixed (a report embeds the drafting-time head =
  its entry's `prev_hash`, not its own hash). All hashes recomputed; 8 entries.
- **1.0 (2026-07-11)** — initial NIDHI trail.
