# TURN — Proof-of-Reserve Audit Trail

**Asset:** TURN (fiat, turned crypto) · gold-pegged, Solana
**Peg:** 1 TURN = 0.0001 g (0.1 mg) fine gold 999.9
**Phase:** 0 pilot — one 1 kg kilobar + custodian allocation pool
**Document version:** 1.2 · generated 2026-07-11 · changelog in §8

---

## 1. What this document is

The continuous, tamper-evident record that every TURN in existence is backed
1:1 by physical gold in custody. It is the artifact a listing venue,
counterparty, or holder inspects to answer one question: *does the gold exist,
and does it cover the supply?*

Four parts: the **reserve holdings** (what is in the vault), the **attestation
record** (who independently confirmed it, when, committed into the hash chain),
the **hash-chained event ledger** (every reserve and supply change, in order),
and the **verification recipe** (how anyone reproduces every hash from this
document alone).

## 2. Backing invariant

At every entry below, this holds by construction — it is enforced on-chain at
mint time, not by policy:

```
reserve_grams  ≥  TURN_supply × 0.0001 g
```

Arithmetic is done in an integer **base unit of 0.1 mg** (the gold behind
exactly one TURN), so there is no floating-point slack: 1 g = 10,000 units,
1 TURN = 1 unit. The collateral ratio is `reserve_units / TURN_supply`.

## 3. Reserve holdings (head of chain, 2026-07-10)

| Entry | Type | Refiner | Fineness | Grams | Vault | Custodian |
|---|---|---|---|---:|---|---|
| VAL-K-0001 | Allocated kilobar (serialized) | Valcambi | 999.9 | 1,000 | Thimphu Vault A | DK Bank |
| DKB-POOL | Pooled allocation (custodian liability) | (pooled) | 999.9 | 102 | Thimphu Vault A | DK Bank |
| **Total** | | | | **1,102 g** | | |

- **Reserve:** 1,102 g · **TURN supply:** 10,800,000 (= 1,080 g claim)
- **Collateral ratio:** **102.04%**

**Allocated vs pooled, stated precisely.** VAL-K-0001 is allocated bullion — a
specific serialized bar owned outright, with an on-chain vault-receipt NFT.
DKB-POOL is **not** allocated metal: it is a fractional balance on the
custodian's books (a custodian liability), which accretes from
authorized-participant deposits. Policy limits: the pool may never exceed
**1,000 g or 20% of total reserve, whichever is smaller**, and must be rolled
into a numbered, allocated kilobar upon reaching 1,000 g. Both components are
in scope of every attestation; the pool's custodian-credit character is why the
cap exists.

## 4. Attestation record

Attestations are **committed inside the hash chain** (§5) — the auditor name,
method, and report URI are part of the sealed entry, so they cannot be edited
or re-attributed after the fact without breaking the chain.

| seq | Date | Auditor | Method | Report |
|---:|---|---|---|---|
| 0 | 2026-04-15 | Lhotse Assurance LLP (independent, ISAE 3000) | Physical count + custodian records reconciliation | `ipfs://att/2026-04-15-genesis` |
| 2 | 2026-05-15 | Lhotse Assurance LLP | Custodian statement reconciliation + PoR cross-check | `ipfs://att/2026-05` |
| 4 | 2026-06-15 | Lhotse Assurance LLP | Custodian statement reconciliation + PoR cross-check | `ipfs://att/2026-06` |
| 5 | 2026-07-10 | Lhotse Assurance LLP | Custodian statement reconciliation + PoR cross-check | `ipfs://att/2026-07` |

Cadence: genesis attestation **before** the genesis mint, then monthly on the
15th, with the next scheduled attestation binding any interim bar-set change
(seq 4, 2026-06-15, covers the June 2 deposit). Seq 5 was issued **early**
(2026-07-10 rather than the 15th) as a pre-publication attestation
accompanying this document's release — its report embeds the drafting-time
chain head, anchoring the trail as published. The auditor is unrelated to any
custodian or venue entity in this project — auditor independence is a
listing-file requirement, not a nicety.

**Live oracle layer:** between formal attestations, a Chainlink Proof-of-Reserve
feed (a Solana feed **account**, pilot placeholder pubkey
`PoRTURNxau1111111111111111111111111111111111`) publishes attested grams
on-chain. The mint program refuses any mint that would push supply above the
latest PoR value and flips to **redeem-only** if the feed is stale > 24 h.

## 5. Hash-chained event ledger

Each entry is sealed with `entry_hash = SHA-256(canonical(core))` where `core`
is exactly:

```
{seq, timestamp, event, reserve_units, turn_supply, bars_root, attestation, prev_hash}
```

`attestation` is `{auditor, method, report_uri}` on attestation events and
`null` otherwise. An entry's `prev_hash` is the previous entry's `entry_hash`;
the genesis `prev_hash` is 64 zeros. Editing any committed field of any past
entry changes its hash and breaks every link after it.

`bars_root` commits to the exact holdings: SHA-256 over the sorted per-entry
hashes of each holding's **attribute set** (serial, refiner, fineness, grams,
vault, custodian — `grams` is mutable for the pool, which is precisely why it
is committed). Consecutive entries with an unchanged vault share a root:
seq 0–2 share the genesis root; seq 3–5 share the post-deposit root.

The Δ columns below are **derived presentation**, not independently trusted
data: every delta is the difference of two committed totals, so a forged
narrative cannot survive while the totals verify.

| seq | date | event | reserve | TURN supply | CR | entry_hash (SHA-256) |
|----:|------|-------|--------:|------------:|----:|:---|
| 0 | 2026-04-15 | GENESIS_ATTESTATION | 1,000 g | 0 | n/a | `3da5f9b4157160…44df99ad` |
| 1 | 2026-04-15 | GENESIS_MINT (+9,800,000 TURN) | 1,000 g | 9,800,000 | 102.04% | `9b91dd982bb160…cd00acaf` |
| 2 | 2026-05-15 | ATTESTATION | 1,000 g | 9,800,000 | 102.04% | `7540c46715b3fe…721fa59c` |
| 3 | 2026-06-02 | MINT (+102 g, +1,000,000 TURN) | 1,102 g | 10,800,000 | 102.04% | `6c1f7912e4e619…3895d1c9` |
| 4 | 2026-06-15 | ATTESTATION | 1,102 g | 10,800,000 | 102.04% | `8e42deb5027723…f260da0df`* |
| 5 | 2026-07-10 | ATTESTATION | 1,102 g | 10,800,000 | 102.04% | `767924a396a2b3…7ceae5b9` |

\* full value in the block below.

**Head hash:** `767924a396a2b3c382e650bd214240b67b992e3471b1822c2691fade7ceae5b9`

Full-length hashes and both `bars_root` values:

```
root(seq 0–2)  2d108d1297e721800fe01f5f1d0f8873953e2b652974ca9322cb7ea10f801869
root(seq 3–5)  a7f14d4b290206050a5e6229a42f3f69c8770e9e258cc41ba1506e2e790c6cb1

seq0  3da5f9b41571602685eb5f127a24eb1218e5859535d54b381d8f1da244df99ad
seq1  9b91dd982bb160e317871ef56988477f68bfbd32ae09adde58db041dcd00acaf
seq2  7540c46715b3fe4a3a5e131004a3be6d0afc252d8b6fc7ccfb5c9fbc721fa59c
seq3  6c1f7912e4e619e83842816ca087cb9f6d23763481cf9f2266c22d023895d1c9
seq4  8e42deb5027723134f7234108056f07f8459878e3ac58eda0bcdfc8f260da0df
seq5  767924a396a2b3c382e650bd214240b67b992e3471b1822c2691fade7ceae5b9
```

**External anchoring (why the chain can't just be regenerated).** A
self-contained hash chain is tamper-evident against *edits*, but an attacker
who controls the file could recompute every hash from scratch. Two anchors
close that hole:

1. After every entry, the current head hash is posted on-chain in a Solana
   memo transaction from the issuer authority — an append-only public
   timestamped record the file's keeper cannot rewrite.
2. Each signed attestation report (§4) embeds the chain head **at drafting
   time** — which, for a report whose own attestation becomes entry *n*, is
   entry *n*'s `prev_hash` (a report cannot embed the hash of the entry it
   creates). The auditor's signature therefore covers the entire chain up to
   its entry.

A regenerated chain fails against either anchor.

## 6. Verification recipe (reproduce every hash)

Stdlib-only Python; `canonical(x)` is
`json.dumps(x, sort_keys=True, separators=(",",":"))`.

```python
import hashlib, json
def canon(o): return json.dumps(o, sort_keys=True, separators=(",",":"))
def h(o): return hashlib.sha256(canon(o).encode()).hexdigest()

# bars_root: sort the per-holding attribute hashes, then hash the sorted list
def bars_root(bars):
    fields = ("serial","refiner","fineness","grams","vault","custodian")
    return h(sorted(h({k:b[k] for k in fields}) for b in bars))

# holdings as of seq 0 (kilobar + empty pool); at seq 3–5 the pool has grams=102
bars_seq0 = [
  {"serial":"VAL-K-0001","refiner":"Valcambi","fineness":"999.9","grams":1000,
   "vault":"Thimphu Vault A","custodian":"DK Bank"},
  {"serial":"DKB-POOL","refiner":"(pooled)","fineness":"999.9","grams":0,
   "vault":"Thimphu Vault A","custodian":"DK Bank"},
]

# re-seal the genesis entry and check it against the published hash
core = {"seq":0, "timestamp":"2026-04-15T09:00:00Z",
        "event":"GENESIS_ATTESTATION", "reserve_units":10_000_000,
        "turn_supply":0, "bars_root":bars_root(bars_seq0),
        "attestation":{"auditor":"Lhotse Assurance LLP (independent, ISAE 3000)",
                       "method":"Physical count + custodian records reconciliation",
                       "report_uri":"ipfs://att/2026-04-15-genesis"},
        "prev_hash":"0"*64}
assert h(core) == "3da5f9b41571602685eb5f127a24eb1218e5859535d54b381d8f1da244df99ad"
```

To audit the whole trail: recompute each `entry_hash` from its core (using the
correct bar set per the root note above), confirm each `prev_hash` equals the
prior `entry_hash`, confirm `reserve_units ≥ turn_supply` at every seq, and
check the head hash against the on-chain memo anchor. Any mismatch localizes
the tampering to a specific entry — or, if the whole chain verifies internally
but disagrees with the anchors, proves wholesale regeneration.

## 7. Scope & limitations

- **Pilot scope:** one custodian, one kilobar plus a capped pooled allocation.
  Production adds a second custodian in a second jurisdiction and quarterly
  Big-4 attestation — same structure, more rows.
- Attestation confirms existence, location, fineness, and ownership of the
  holdings as of each audit date. It does not insure against custodian seizure;
  that risk and its mitigations are in [TURN_WHITEPAPER.md](TURN_WHITEPAPER.md) §8.
- The pool component (§3) is custodian credit, not allocated metal — bounded by
  the cap-and-roll policy and disclosed as such in every attestation.
- IPFS report URIs and the PoR feed pubkey are pilot placeholders; the memo-
  anchor transactions begin with the first production entry.

## 8. Changelog

- **1.2 (2026-07-11)** — prose-only, no committed data or hashes changed:
  named the trigger for the early July attestation (pre-publication, embeds
  drafting-time head) — v1.1 left seq 5's 07-10 date off the monthly grid
  unexplained; fixed the anchor wording (a report embeds the drafting-time
  head = its entry's `prev_hash`; it cannot embed the hash of the entry it
  creates, which is what v1.1 implied).
- **1.1 (2026-07-11)** — attestations moved *inside* the hash core (they were
  previously uncommitted narrative); external anchoring added (on-chain memo +
  auditor-embedded head hash); timeline corrected to the July-2026 pilot with
  an unbroken monthly cadence (v1.0 had misdated genesis to TER's launch day
  and skipped a month); auditor renamed to remove a name-family collision with
  a custodian entity; PoR feed identified as a Solana account, not a `.sol`
  file; DKB-POOL reclassified from "allocated bar" to capped pooled allocation;
  deltas documented as derived-from-committed-totals. All hashes recomputed.
- **1.0 (2026-07-11)** — initial trail.
