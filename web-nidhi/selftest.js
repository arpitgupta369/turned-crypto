/*
 * NIDHI console self-test. Inert unless loaded with ?selftest=1.
 * Drives the real DOM handlers and asserts the coin math, the venue block flow,
 * and — the signature check — that the in-browser SHA-256 hash chain reproduces
 * the published NIDHI_AUDIT_TRAIL.md head and detects tampering.
 * Mutates sim state — run it in a throwaway tab.
 */
(function () {
  "use strict";
  if (!/[?&]selftest/.test(location.search)) return;

  const R = [];
  const ok = (test, cond, detail = "") =>
    R.push({ test, result: cond === "SKIP" ? "SKIP" : cond ? "PASS" : "FAIL", detail: String(detail) });
  const approx = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
  const $ = (id) => document.getElementById(id);
  const setAmount = (v) => { $("amount").value = v; $("amount").dispatchEvent(new Event("input")); };

  window.addEventListener("load", () => setTimeout(run, 500));

  async function run() {
    const s = window.__sim;
    const { S, V } = s;
    const FEE = 0.002;

    /* ---------- 1. head-of-trail invariants ---------- */
    ok("head state: supply = 1,048,000 NIDHI", $("t-supply").textContent === "1,048,000 NIDHI", $("t-supply").textContent);
    ok("head state: reserve = 1,070.0 kg", approx(S.reserve, 1_070_000), (S.reserve/1000).toFixed(1)+" kg");
    ok("head state: CR = 102.10%", $("t-cr").textContent === "102.10%", $("t-cr").textContent);
    const pegPx = parseFloat($("t-nidhi").textContent.slice(1));
    ok("peg: NIDHI price ≈ gold/g (±venue noise)", Math.abs(pegPx - S.goldPerGram)/S.goldPerGram < 0.002, $("t-nidhi").textContent);
    ok("invariant: reserve ≥ supply at head", S.reserve >= S.supply);

    /* ---------- 2. mint math ---------- */
    $("tab-mint").click();
    const g1 = S.goldPerGram, usd0 = S.wallet.usd, n0 = S.wallet.nidhi, sup0 = S.supply, res0 = S.reserve;
    setAmount("1000000");
    ok("mint: button enabled for valid amount", !$("exec").disabled);
    $("exec").click();
    const out = 1_000_000 / g1 * (1 - FEE);
    ok("mint: NIDHI out = usd/price × (1−20bps)", approx(S.wallet.nidhi - n0, out), (S.wallet.nidhi - n0).toFixed(4) + " NIDHI");
    ok("mint: supply grows by minted NIDHI", approx(S.supply - sup0, out));
    ok("mint: reserve grows 1.02× minted grams", approx(S.reserve - res0, out * 1.02));
    ok("mint: wallet USDC −$1,000,000", approx(usd0 - S.wallet.usd, 1_000_000));

    /* ---------- 3. guard matrix ---------- */
    setAmount(String(S.wallet.usd + 1)); ok("guard: mint blocked over USDC balance", $("exec").disabled);
    setAmount("0"); ok("guard: mint blocked at zero", $("exec").disabled);
    setAmount("-5"); ok("guard: mint blocked when negative", $("exec").disabled);
    setAmount("abc"); ok("guard: mint blocked on non-numeric", $("exec").disabled);

    /* ---------- 4. circuit breaker ---------- */
    $("breaker").click();
    ok("breaker: pill flips to redeem-only", $("status-pill").textContent.includes("Redeem-only"));
    ok("breaker: PoR row STALE", $("o-por-age").textContent.includes("STALE"));
    setAmount("1000"); ok("breaker: mint blocked while tripped", $("exec").disabled);
    $("tab-redeem").click(); setAmount("1000");
    ok("breaker: redeem stays open", !$("exec").disabled);
    setAmount(String(S.wallet.nidhi + 1)); ok("guard: redeem blocked over NIDHI balance", $("exec").disabled);

    /* ---------- 5. redeem math ---------- */
    setAmount("2000");
    const n1 = S.wallet.nidhi, usd1 = S.wallet.usd, res1 = S.reserve, sup1 = S.supply, g2 = S.goldPerGram;
    $("exec").click();
    ok("redeem: burns exactly 2,000 NIDHI", approx(n1 - S.wallet.nidhi, 2000));
    ok("redeem: USD out = nidhi × price × (1−20bps)", approx(S.wallet.usd - usd1, 2000 * g2 * (1 - FEE)));
    ok("redeem: reserve falls by 2,000 g", approx(res1 - S.reserve, 2000));
    ok("redeem: supply falls by 2,000", approx(sup1 - S.supply, 2000));
    $("breaker").click();
    ok("breaker: restore re-enables minting", $("status-pill").textContent.includes("Fully collateralized"));

    /* ---------- 6. venue block RFQ ---------- */
    ok("venue: bid < NAV < ask", V.bid < V.nav && V.nav < V.ask, `${V.bid.toFixed(4)} < ${V.nav.toFixed(4)} < ${V.ask.toFixed(4)}`);
    const nb = S.wallet.nidhi, vol0 = V.vol, bid1 = V.bid;
    $("v-sell").click();
    ok("venue: sell 5,000 NIDHI block reduces balance", approx(nb - S.wallet.nidhi, 5000));
    ok("venue: block volume += 5,000 × bid", approx(V.vol - vol0, 5000 * bid1));
    $("v-stress").click();
    ok("venue stress: LLF bid = NAV × (1 − 25bps)", approx(V.bid, V.nav * 0.9975, 1e-9), V.bid.toFixed(4));
    ok("venue stress: ask withdrawn", $("v-ask").textContent === "—");
    $("v-stress").click();

    /* ---------- 7. AUDIT TRAIL — live hash chain vs the published document ---------- */
    const chain = await s.computeChain();
    ok("audit: chain has 8 entries", chain.length === 8, chain.length);
    ok("audit: genesis hash matches NIDHI_AUDIT_TRAIL.md seq 0",
      chain[0].hash === "18b04056d7ca33a8cbbff56aa1d048f9c8ba570b456de07d4ac8eb584670e5ed", chain[0].hash.slice(0,16)+"…");
    ok("audit: HEAD hash matches the published document",
      chain[7].hash === s.PUBLISHED_HEAD, chain[7].hash.slice(0,16)+"…");
    ok("audit: head-hash tile shows the published head", $("head-hash").textContent === s.PUBLISHED_HEAD);
    // every prev_hash links to the prior entry_hash
    let linked = true;
    for (let i = 0; i < chain.length; i++){
      const exp = i === 0 ? "0".repeat(64) : chain[i-1].hash;
      if (chain[i].prev !== exp) linked = false;
    }
    ok("audit: every prev_hash links to prior entry_hash", linked);
    // invariant at every entry
    ok("audit: reserve ≥ supply at every entry", chain.every(e => e.reserve_g >= e.supply));
    // the two committed bar-set roots that repeat (0-2, 3-5, 6-7) collapse to 3 distinct roots
    const roots = new Set();
    for (let seq = 0; seq < 8; seq++) roots.add(await s.barsRoot(s.barsAt(seq)));
    ok("audit: exactly 3 distinct bar-set roots across the trail", roots.size === 3, roots.size);
    // verifier reports PASS on the untampered chain
    const clean = await s.verifyChain();
    ok("audit: verifyChain() PASS on untampered chain", clean.ok && clean.headMatch);
    // TAMPER: forge seq 3's reserve → head must diverge and verifier must FAIL
    const tampered = await s.verifyChain({ tamper: { seq: 3, reserve_g: 9_999_999 } });
    ok("audit: tamper detected — head no longer matches", !tampered.headMatch);
    ok("audit: verifyChain() FAILS on tampered chain", !tampered.ok, tampered.detail);
    // clicking the real Verify button paints the good verdict
    $("verify").click();
    await new Promise(r => setTimeout(r, 200));
    ok("audit: Verify button shows green verdict", $("verdict").className.includes("good") && $("verdict").style.display !== "none");

    /* ---------- 8. UI contracts ---------- */
    ok("trail table renders 8 rows", document.querySelectorAll("#trail tbody tr").length === 8);
    ok("vault ledger shows allocated bar rows", document.querySelectorAll("#vault tbody tr").length >= 2);
    for (let i = 0; i < 35; i++) s.log("fill", "cap " + i);
    ok("log capped at 30 entries", $("log").children.length === 30, $("log").children.length);
    ok("meter within 0–100%", (() => { const w = parseFloat($("t-meter").style.width) || 0; return w >= 0 && w <= 100.01; })());
    ok("no NaN/Infinity/undefined rendered", ![...document.querySelectorAll(".value,.v,.qv,.sub,.quote,.headhash")].some(e => /NaN|Infinity|undefined/.test(e.textContent)));
    ok("favicon present", !!document.querySelector('link[rel="icon"]'));
    ok("a11y: amount label bound with for=", !!document.querySelector('label[for="amount"]'));

    /* ---------- report ---------- */
    const fails = R.filter(r => r.result === "FAIL").length;
    const skips = R.filter(r => r.result === "SKIP").length;
    console.table(R);
    window.__selftestResults = R;
    const badge = document.createElement("div");
    badge.id = "selftest-badge";
    badge.style.cssText = "margin-top:8px;font-weight:700;color:" + (fails ? "var(--status-critical)" : "var(--status-good-text)");
    badge.textContent = `self-test: ${R.length - fails - skips}/${R.length} passed`
      + (skips ? `, ${skips} skipped` : "") + (fails ? ` — ${fails} FAILED, open console` : "");
    document.querySelector("footer").appendChild(badge);
  }
})();
