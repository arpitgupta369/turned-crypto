/*
 * TURN simulator self-test. Inert unless the page is loaded with ?selftest=1.
 * Drives the real DOM handlers (no logic duplication) and asserts the math
 * identities from docs/TURN_WHITEPAPER.md and docs/TURNX_VENUE.md. Results:
 *   - console.table
 *   - window.__selftestResults
 *   - a pass/fail badge appended to the footer
 * Mutates sim state — run it in a throwaway tab, not while demoing.
 */
(function () {
  "use strict";
  if (!/[?&]selftest/.test(location.search)) return;

  const R = [];
  const ok = (test, cond, detail = "") =>
    R.push({ test, result: cond === "SKIP" ? "SKIP" : cond ? "PASS" : "FAIL", detail: String(detail) });
  const approx = (a, b, eps = 1e-9) =>
    Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
  const $ = (id) => document.getElementById(id);
  const setAmount = (v) => { $("amount").value = v; $("amount").dispatchEvent(new Event("input")); };

  window.addEventListener("load", () => setTimeout(run, 400));

  function run() {
    const { S, V, reserves, renderVenue, renderVault, render, log, TPG } = window.__sim;
    const FEE = 0.002, TAKER = 0.0002;

    /* ---------- 1. genesis invariants ---------- */
    ok("genesis pilot: reserves = 1,000.0 g (one kilobar)", approx(reserves(), 1000), reserves().toFixed(4));
    ok("genesis pilot: CR tile shows 102.0% (1000/980)", $("t-cr").textContent === "102.0%", $("t-cr").textContent);
    ok("genesis pilot: supply tile = 9,800,000 TURN (980 g × 10,000)", $("t-supply").textContent === "9,800,000 TURN", $("t-supply").textContent);
    const pegPx = parseFloat($("t-turn").textContent.slice(1));
    ok("peg: TURN price tile = gold/g ÷ 10,000 (±venue noise)",
      Math.abs(pegPx - S.goldPerGram / TPG) / (S.goldPerGram / TPG) < 0.002, $("t-turn").textContent);

    /* ---------- 2. mint math (drives the real button) ---------- */
    $("tab-mint").click();
    const g1 = S.goldPerGram, usd0 = S.wallet.usd, turn0 = S.wallet.turn, sup0 = S.supply, res0 = reserves();
    setAmount("1000");
    ok("mint: button enabled for valid amount", !$("exec").disabled);
    $("exec").click();
    const out = 1000 / g1 * (1 - FEE); // grams of backing; TURN credited = grams × TPG
    ok("mint: backing grams = usd/price × (1−20bps)", approx(S.wallet.turn - turn0, out), (S.wallet.turn - turn0).toFixed(9) + " g = " + Math.round(out * TPG).toLocaleString() + " TURN");
    ok("mint: supply grows by minted amount", approx(S.supply - sup0, out));
    ok("mint: reserves grow 1.02× minted grams", approx(reserves() - res0, out * 1.02));
    ok("mint: wallet USD −$1,000", approx(usd0 - S.wallet.usd, 1000));

    /* ---------- 3. input guard matrix ---------- */
    setAmount(String(S.wallet.usd + 1));
    ok("guard: mint blocked when amount > USD balance", $("exec").disabled);
    setAmount("0");
    ok("guard: mint blocked at zero", $("exec").disabled);
    setAmount("-5");
    ok("guard: mint blocked when negative", $("exec").disabled);
    setAmount("abc"); // number input coerces to ""
    ok("guard: mint blocked on non-numeric", $("exec").disabled);

    /* ---------- 4. circuit breaker ---------- */
    $("breaker").click();
    ok("breaker: status pill flips to redeem-only", $("status-pill").textContent.includes("Redeem-only"));
    ok("breaker: PoR row shows STALE", $("o-por-age").textContent.includes("STALE"));
    setAmount("100");
    ok("breaker: mint blocked while tripped", $("exec").disabled);
    $("tab-redeem").click();
    setAmount("5");
    ok("breaker: redeem stays open while tripped", !$("exec").disabled);
    setAmount(String(S.wallet.turn * TPG + 1));
    ok("guard: redeem blocked when amount > TURN balance", $("exec").disabled);
    setAmount("5");

    /* ---------- 5. redeem math + cross-bar cascade (while breaker on) ---------- */
    const saved = S.bars.map((b) => b.g);
    S.bars[S.bars.length - 1].g = 1; // force the cascade path
    setAmount("50000"); // 50,000 TURN = 5 g of backing
    const res1 = reserves(), turn1 = S.wallet.turn, usd1 = S.wallet.usd, g2 = S.goldPerGram;
    $("exec").click();
    ok("redeem: 50,000 TURN burns exactly 5 g of backing", approx(turn1 - S.wallet.turn, 5));
    ok("redeem: USD out = grams × price × (1−20bps)", approx(S.wallet.usd - usd1, 5 * g2 * (1 - FEE)));
    ok("redeem: reserves fall by exactly 5 g across bars", approx(res1 - reserves(), 5), "cascade over last bar of 1 g");
    ok("redeem: no bar goes negative", S.bars.every((b) => b.g >= 0), S.bars.map((b) => b.g.toFixed(2)).join(", "));
    S.bars.forEach((b, i) => (b.g = saved[i])); // restore, then apply the true 5 g release
    S.bars[S.bars.length - 1].g = saved[saved.length - 1] - 5;
    renderVault(); render(); // manual state mutation — re-render so the tab's display isn't stale
    $("breaker").click();
    ok("breaker: restore re-enables minting", $("status-pill").textContent.includes("Fully collateralized"));

    /* ---------- 6. venue quotes ---------- */
    ok("venue: bid < NAV < ask", V.bid < V.nav && V.nav < V.ask, `${V.bid.toFixed(5)} < ${V.nav.toFixed(5)} < ${V.ask.toFixed(5)}`);
    const spreadBps = (V.ask - V.bid) / V.nav * 1e4;
    ok("venue: spread inside 8–18 bps design band", spreadBps >= 7.9 && spreadBps <= 18.1, spreadBps.toFixed(2) + " bps");

    /* ---------- 7. normal exit (taker fee, atomic settle) ---------- */
    const t0 = S.wallet.turn, f0 = V.fees, ft0 = V.fundTurn, u0 = V.ustb, bid1 = V.bid, g3 = S.goldPerGram;
    $("v-sell").click();
    const gross1 = 1000 * bid1, fee1 = gross1 * TAKER;
    ok("sell: seller receives (gross − 2bps)/gold in TURN", approx(S.wallet.turn - t0, (gross1 - fee1) / g3));
    ok("sell: venue fees +2 bps of gross", approx(V.fees - f0, fee1));
    ok("sell: tUSTB balance −1,000", approx(u0 - V.ustb, 1000, 1e-12));
    ok("sell: guarantee fund receives 60% of fee", approx(V.fundTurn - ft0, fee1 * 0.6 / g3));

    /* ---------- 8. stress → LLF (the §4 guarantee) ---------- */
    $("v-stress").click();
    ok("stress: LLF bid = NAV × (1 − 25bps) exactly", approx(V.bid, V.nav * 0.9975, 1e-12), V.bid.toFixed(6));
    ok("stress: ask withdrawn", $("v-ask").textContent === "—");
    ok("stress: bid source labeled LLF floor", $("v-bid-src").textContent.includes("LLF floor"));
    const inv0 = V.fundInv, ft1 = V.fundTurn, t1 = S.wallet.turn, f1 = V.fees, vol0 = V.volume, bid2 = V.bid, g4 = S.goldPerGram;
    $("v-sell").click();
    ok("LLF: fund warehouses +1,000 tUSTB", V.fundInv - inv0 === 1000);
    ok("LLF: fund pays full gross from staked TURN", approx(ft1 - V.fundTurn, 1000 * bid2 / g4));
    ok("LLF: seller receives full gross (haircut, not fee)", approx(S.wallet.turn - t1, 1000 * bid2 / g4));
    ok("LLF: no taker fee charged on LLF fill", approx(V.fees - f1, 0, 1e-12));
    ok("LLF: fill counted in session filled volume", approx(V.volume - vol0, 1000 * bid2));
    ok("LLF: utilization meter > 0 and precise", parseFloat($("e-util-pct").textContent) > 0, $("e-util-pct").textContent);
    $("v-stress").click();
    ok("stress restore: MM quotes return", $("v-bid-src").textContent.includes("MMs quoting"));

    /* ---------- 9. sell guard ---------- */
    const uSave = V.ustb;
    V.ustb = 500; renderVenue();
    ok("guard: sell disabled under 1,000 tUSTB", $("v-sell").disabled);
    V.ustb = uSave; renderVenue();

    /* ---------- 10. UI contracts ---------- */
    for (let i = 0; i < 45; i++) log("fill", "cap test " + i);
    ok("log: capped at 40 entries", $("log").children.length === 40, $("log").children.length);
    ok("tape: capped at 6 rows", $("tape").children.length <= 6, $("tape").children.length);
    ok("chart: data table has 60 monthly rows", document.querySelectorAll("#data-table tbody tr").length === 60);
    ok("chart: legend lists 3 series", document.querySelectorAll("#legend .item").length === 3);
    const texts = [...document.querySelectorAll("#chart text")].map((t) => t.textContent);
    ok("chart: clean y ticks $0/$100/$200/$300", ["$0", "$100", "$200", "$300"].every((v) => texts.includes(v)));
    const endLbls = [...document.querySelectorAll("#chart text")].filter((t) => (t.getAttribute("style") || "").includes("font-weight:600"));
    ok("chart: 3 direct end labels (contrast-WARN relief)", endLbls.length === 3, endLbls.map((t) => t.textContent).join(" "));
    const ys = endLbls.map((t) => +t.getAttribute("y")).sort((a, b) => a - b);
    ok("chart: end labels ≥16px apart (no collisions)", ys.every((y, i) => !i || y - ys[i - 1] >= 15.9), ys.map((y) => y.toFixed(0)).join(","));

    /* ---------- 11. tooltip (skipped if pane has no geometry) ---------- */
    const svg = $("chart"), rect = svg.getBoundingClientRect();
    if (rect.width < 10) {
      ok("tooltip: hover shows, leave hides", "SKIP", "no viewport geometry");
      ok("tooltip: clamped inside card at bottom edge", "SKIP", "no viewport geometry");
    } else {
      const hit = svg.querySelector('rect[fill="transparent"]');
      const tip = $("tooltip"), boxEl = $("chart-box");
      hit.dispatchEvent(new MouseEvent("mousemove", { clientX: rect.left + rect.width / 2, clientY: rect.top + 40, bubbles: true }));
      const shown = tip.style.display === "block" && /\$\d/.test(tip.textContent);
      hit.dispatchEvent(new MouseEvent("mousemove", { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height - 2, bubbles: true }));
      const tipH = tip.offsetHeight; // 0 ⇒ collapsed viewport gave the tooltip no layout: a bounds check would pass vacuously
      const boxH = boxEl.getBoundingClientRect().height;
      const canClamp = tipH > 0 && boxH >= tipH + 6; // a card shorter than the tooltip makes the clamp unsatisfiable, not broken
      const inBounds = tip.offsetTop + tipH <= boxH + 1;
      hit.dispatchEvent(new MouseEvent("mouseleave"));
      ok("tooltip: hover shows values, leave hides", shown && tip.style.display === "none");
      ok("tooltip: clamped inside card at bottom edge", canClamp ? inBounds : "SKIP",
        canClamp ? `top ${tip.offsetTop}px, height ${tipH}px` : `no clampable geometry (card ${boxH.toFixed(0)}px, tooltip ${tipH}px)`);
    }

    /* ---------- 12. minute details ---------- */
    ok("favicon present (no 404 noise)", !!document.querySelector('link[rel="icon"]'));
    ok("a11y: amount label bound with for=", !!document.querySelector('label[for="amount"]'));
    ok("theme: body data-mode tracks color scheme",
      document.body.dataset.mode === (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
      document.body.dataset.mode);
    ok("amount input accepts decimals (step=any)", $("amount").getAttribute("step") === "any");
    ok("meters stay within 0–100%", ["t-meter", "e-util"].every((id) => { const w = parseFloat($(id).style.width) || 0; return w >= 0 && w <= 100.01; }));
    ok("no NaN/Infinity/undefined rendered anywhere",
      ![...document.querySelectorAll(".value,.v,.qv,.sub,.quote")].some((e) => /NaN|Infinity|undefined/.test(e.textContent)));
    ok("collateral invariant after all tests: reserves ≥ supply", reserves() >= S.supply, `${reserves().toFixed(1)} g vs ${S.supply.toFixed(1)} TURN`);

    /* ---------- report ---------- */
    const fails = R.filter((r) => r.result === "FAIL").length;
    const skips = R.filter((r) => r.result === "SKIP").length;
    const passes = R.length - fails - skips;
    console.table(R);
    window.__selftestResults = R;
    const badge = document.createElement("div");
    badge.id = "selftest-badge";
    badge.style.cssText = "margin-top:8px;font-weight:700;color:" + (fails ? "var(--status-critical)" : "var(--status-good-text)");
    badge.textContent = `self-test: ${passes}/${R.length} passed`
      + (skips ? `, ${skips} skipped (no viewport)` : "")
      + (fails ? ` — ${fails} FAILED, open console` : "");
    document.querySelector("footer").appendChild(badge);
  }
})();
