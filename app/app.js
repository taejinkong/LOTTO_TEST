"use strict";

const D = window.LOTTO;
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

/* draw row: [round,date,n1..n6,bonus,winners,amountEok] */
const numsOf = (r) => r.slice(2, 8);
const bonusOf = (r) => r[8];
const winnersOf = (r) => r[9];
const amtOf = (r) => r[10];
const oddOf = (r) => numsOf(r).filter((n) => n % 2 === 1).length;
const oeOf = (r) => `${oddOf(r)}:${6 - oddOf(r)}`;
const ballClass = (n) => (n <= 10 ? "c1" : n <= 20 ? "c2" : n <= 30 ? "c3" : n <= 40 ? "c4" : "c5");
const ballsHtml = (nums, fixed = [], cls = "") => {
  const f = new Set(fixed);
  return (
    '<div class="balls">' +
    nums.map((n) => `<div class="ball ${cls} ${ballClass(n)}${f.has(n) ? " fixed" : ""}">${n}</div>`).join("") +
    "</div>"
  );
};
const lerpHex = (a, b, t) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/* ── SVG 차트 ─────────────────────────── */
function barSVG(items, { maxY, fmt = (v) => v } = {}) {
  const W = 420, H = 240, pl = 38, pr = 10, pt = 12, pb = 40;
  const iw = W - pl - pr, ih = H - pt - pb;
  const max = maxY || Math.max(...items.map((i) => i.value), 1);
  const bw = (iw / items.length) * 0.62;
  const gap = (iw / items.length) * 0.38;
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const y = pt + (ih * k) / 4;
    const val = max * (1 - k / 4);
    g += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${W - pr}" y2="${y.toFixed(1)}" stroke="#eef1f5"/>`;
    g += `<text x="${pl - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#9aa3b2">${fmt(Math.round(val))}</text>`;
  }
  let bars = "";
  items.forEach((it, idx) => {
    const x = pl + idx * (iw / items.length) + gap / 2;
    const h = (it.value / max) * ih;
    const y = pt + ih - h;
    const col = it.color || "#60a5fa";
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" rx="3" fill="${col}"><title>${it.label}: ${it.value}</title></rect>`;
    bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - pb + 14}" text-anchor="middle" font-size="10" fill="#6b7280">${it.label}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${g}${bars}</svg>`;
}

function lineSVG(points, { fmt = (v) => v } = {}) {
  const W = 460, H = 240, pl = 40, pr = 12, pt = 12, pb = 34;
  const iw = W - pl - pr, ih = H - pt - pb;
  if (points.length === 0) return `<svg viewBox="0 0 ${W} ${H}"></svg>`;
  const xs = points.map((p) => p.x);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const maxY = Math.max(...points.map((p) => p.y), 1);
  const sx = (x) => pl + (maxX === minX ? iw / 2 : ((x - minX) / (maxX - minX)) * iw);
  const sy = (y) => pt + ih - (y / maxY) * ih;
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const y = pt + (ih * k) / 4;
    g += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${W - pr}" y2="${y.toFixed(1)}" stroke="#eef1f5"/>`;
    g += `<text x="${pl - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#9aa3b2">${Math.round(maxY * (1 - k / 4))}</text>`;
  }
  const line = points.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
  const area = `M${sx(minX).toFixed(1)},${(pt + ih).toFixed(1)} ` +
    points.map((p) => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ") +
    ` L${sx(maxX).toFixed(1)},${(pt + ih).toFixed(1)} Z`;
  // x 라벨 ~5개
  const ticks = 5;
  let xl = "";
  for (let i = 0; i < ticks; i++) {
    const p = points[Math.round((points.length - 1) * (i / (ticks - 1)))];
    if (!p) continue;
    xl += `<text x="${sx(p.x).toFixed(1)}" y="${H - pb + 16}" text-anchor="middle" font-size="9.5" fill="#6b7280">${p.x}회</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${g}<path d="${area}" fill="#dbeafe" opacity="0.7"/><path d="${line}" fill="none" stroke="#2563eb" stroke-width="2" stroke-linejoin="round"/>${xl}</svg>`;
}

function donutSVG(slices, opts = {}) {
  const W = 420, H = 220, cx = 120, cy = 110, r = 82, ir = 50;
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  let a0 = -Math.PI / 2;
  let arcs = "";
  slices.forEach((s) => {
    const a1 = a0 + (s.value / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const xi0 = cx + ir * Math.cos(a1), yi0 = cy + ir * Math.sin(a1);
    const xi1 = cx + ir * Math.cos(a0), yi1 = cy + ir * Math.sin(a0);
    arcs += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} L${xi0.toFixed(1)},${yi0.toFixed(1)} A${ir},${ir} 0 ${large} 0 ${xi1.toFixed(1)},${yi1.toFixed(1)} Z" fill="${s.color}"><title>${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)</title></path>`;
    a0 = a1;
  });
  let legend = "";
  slices.forEach((s, i) => {
    const y = 34 + i * 32;
    const pct = Math.round((s.value / total) * 100);
    legend += `<rect x="250" y="${y - 10}" width="12" height="12" rx="3" fill="${s.color}"/>`;
    legend += `<text x="270" y="${y}" font-size="12" fill="#374151">${s.label}</text>`;
    legend += `<text x="408" y="${y}" font-size="12" fill="#6b7280" text-anchor="end">${pct}%</text>`;
  });
  const centerBig = (opts.centerTop ?? total).toLocaleString();
  const centerSub = opts.centerSub ?? "합계";
  const center =
    `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="24" font-weight="800" fill="#1f2937">${centerBig}</text>` +
    `<text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="11" fill="#6b7280">${centerSub}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${arcs}${center}${legend}</svg>`;
}

/* ── 대시보드 상태/필터 ───────────────── */
const state = {
  range: 0,          // 0 = 전체 회차. 대시보드 기본 분석 표본은 1~1240회 전부다.
  oe: "all",
  include: null,
  tableSearch: "",
  sort: { key: "round", dir: -1 },
};

function filteredDraws() {
  let rows = D.draws; // 회차 오름차순
  if (state.range > 0) rows = rows.slice(-state.range);
  return rows.filter((r) => {
    if (state.oe !== "all" && oeOf(r) !== state.oe) return false;
    if (state.include != null && !numsOf(r).includes(state.include)) return false;
    return true;
  });
}

const GBANDS = [
  { label: "1~10 (G1)", lo: 1, hi: 10, color: "#3b82f6" },
  { label: "11~20 (G2)", lo: 11, hi: 20, color: "#60a5fa" },
  { label: "21~30 (G3)", lo: 21, hi: 30, color: "#93c5fd" },
  { label: "31~40 (G4)", lo: 31, hi: 40, color: "#34d399" },
  { label: "41~45 (G5)", lo: 41, hi: 45, color: "#fbbf24" },
];

function renderKPIs(rows) {
  const n = rows.length;
  const winners = rows.map(winnersOf);
  const avgW = n ? winners.reduce((a, b) => a + b, 0) / n : 0;
  const maxW = n ? Math.max(...winners) : 0;
  const avgAmt = n ? rows.reduce((a, r) => a + amtOf(r), 0) / n : 0;
  // 핫넘버
  const freq = numberFreq(rows);
  let hot = 1, hotC = -1;
  for (let k = 1; k <= 45; k++) if (freq[k] > hotC) { hotC = freq[k]; hot = k; }
  const cards = [
    { big: `${n}<small>회</small>`, lbl: "분석 회차" },
    { big: `${avgW.toFixed(1)}<small>명</small>`, lbl: "평균 1등 당첨자" },
    { big: `${avgAmt.toFixed(1)}<small>억</small>`, lbl: "평균 1인당 당첨금" },
    { big: `${maxW}<small>명</small>`, lbl: "최다 당첨자(회차)" },
    { big: `${hot}<small>번</small>`, lbl: `최다 출현 (${hotC}회)` },
  ];
  $("#kpis").innerHTML = cards
    .map((c) => `<div class="kpi"><div class="big">${c.big}</div><div class="lbl">${c.lbl}</div></div>`)
    .join("");
}

function numberFreq(rows) {
  const f = {};
  for (let k = 1; k <= 45; k++) f[k] = 0;
  rows.forEach((r) => numsOf(r).forEach((n) => f[n]++));
  return f;
}

function renderHeatmap(rows) {
  const f = numberFreq(rows);
  const vals = Object.values(f);
  const min = Math.min(...vals), max = Math.max(...vals, 1);
  let html = "";
  for (let n = 1; n <= 45; n++) {
    const t = max === min ? 0.5 : (f[n] - min) / (max - min);
    const bg = lerpHex("#dbe7ff", "#1d4ed8", t);
    const fg = t > 0.55 ? "#fff" : "#0b2a6b";
    const active = state.include === n ? " active" : "";
    html += `<div class="hm-cell${active}" data-n="${n}" style="background:${bg};color:${fg}"><div class="n">${n}</div><div class="c">${f[n]}</div></div>`;
  }
  $("#heatmap").innerHTML = html;
  $$(".hm-cell").forEach((c) =>
    c.addEventListener("click", () => {
      const n = Number(c.dataset.n);
      state.include = state.include === n ? null : n;
      $("#fInclude").value = state.include || "";
      renderDashboard();
    })
  );
  $("#legendClear").hidden = state.include == null;
}

function renderCharts(rows) {
  // 홀짝 막대
  const oeOrder = ["0:6", "1:5", "2:4", "3:3", "4:2", "5:1", "6:0"];
  const oeCount = {};
  oeOrder.forEach((k) => (oeCount[k] = 0));
  rows.forEach((r) => (oeCount[oeOf(r)] = (oeCount[oeOf(r)] || 0) + 1));
  const oeMax = Math.max(...Object.values(oeCount), 1);
  $("#chartOE").innerHTML = barSVG(
    oeOrder.map((k) => ({ label: k, value: oeCount[k], color: oeCount[k] === oeMax ? "#2563eb" : "#93c5fd" }))
  );

  // 회차별 당첨자 라인
  const pts = rows.map((r) => ({ x: r[0], y: winnersOf(r) }));
  $("#chartLine").innerHTML = lineSVG(pts);

  // 번호대 도넛
  const band = GBANDS.map((b) => ({ label: b.label, color: b.color, value: 0 }));
  rows.forEach((r) =>
    numsOf(r).forEach((n) => {
      const idx = GBANDS.findIndex((b) => n >= b.lo && n <= b.hi);
      if (idx >= 0) band[idx].value++;
    })
  );
  $("#chartDonut").innerHTML = donutSVG(band, { centerSub: "총 출현 번호" });
}

function renderTable(rows) {
  const q = state.tableSearch.trim();
  let shown = rows;
  if (q) {
    shown = rows.filter((r) =>
      `${r[0]}회 ${r[1]} ${numsOf(r).join(" ")} 보너스${bonusOf(r)}`.includes(q)
    );
  }
  const { key, dir } = state.sort;
  const getKey = {
    round: (r) => r[0],
    date: (r) => r[1],
    sum: (r) => numsOf(r).reduce((total, number) => total + number, 0),
    winners: winnersOf,
    amount: amtOf,
  }[key];
  const sorted = [...shown].sort((a, b) => {
    const va = getKey(a), vb = getKey(b);
    return va < vb ? -dir : va > vb ? dir : 0;
  });
  const body = sorted
    .map((r) => {
      const total = numsOf(r).reduce((sum, number) => sum + number, 0);
      return (
        `<tr><td data-label="회차"><b>${r[0]}</b>회</td><td data-label="추첨일">${r[1]}</td>` +
        `<td data-label="당첨번호">${ballsHtml(numsOf(r))}</td>` +
        `<td data-label="합계">${total}</td>` +
        `<td data-label="홀짝">${oeOf(r)}</td><td data-label="1등">${winnersOf(r)}명</td>` +
        `<td data-label="1인당" class="amt">${amtOf(r)}억</td></tr>`
      );
    })
    .join("");
  $("#drawTbody").innerHTML = body;
  $("#tableCount").textContent = q ? `${sorted.length} / ${rows.length}회` : `총 ${rows.length}회`;
  $$("#drawTable thead th[data-sort]").forEach((th) => {
    th.classList.toggle("sorted", th.dataset.sort === key);
  });
}

function renderNotes() {
  $("#notes").innerHTML =
    `데이터: 동행복권 공식 당첨 결과 ${D.meta.firstRound}~${D.meta.lastRound}회, ${D.meta.count}회.<br>` +
    `필터는 표·차트·KPI·히트맵에 함께 적용됩니다.<br>` +
    `후보 생성 모델: ${D.prediction.name}, 대상 ${upcomingRound()}회 (학습 자료 ${D.meta.lastRound}회까지).<br>` +
    `모든 단일 조합의 1등 확률은 1/8,145,060으로 같습니다.`;
}

function renderDashboard() {
  const rows = filteredDraws();
  renderKPIs(rows);
  renderHeatmap(rows);
  renderCharts(rows);
  renderTable(rows);
  $("#legendClear").hidden = state.include == null;
}

/* 필터 이벤트 */
function bindFilters() {
  // 홀짝 옵션 채우기
  ["0:6", "1:5", "2:4", "3:3", "4:2", "5:1", "6:0"].forEach((k) => {
    $("#fOE").appendChild(new Option(`${k}`, k));
  });
  $("#fRange").addEventListener("change", (e) => { state.range = Number(e.target.value); renderDashboard(); });
  $("#fOE").addEventListener("change", (e) => { state.oe = e.target.value; renderDashboard(); });
  $("#fInclude").addEventListener("input", (e) => {
    const v = parseInt(e.target.value, 10);
    state.include = Number.isInteger(v) && v >= 1 && v <= 45 ? v : null;
    renderDashboard();
  });
  $("#tableSearch").addEventListener("input", (e) => {
    state.tableSearch = e.target.value;
    renderTable(filteredDraws());
  });
  $("#fReset").addEventListener("click", () => {
    Object.assign(state, { range: 0, oe: "all", include: null, tableSearch: "" });
    $("#fRange").value = "0"; $("#fOE").value = "all";
    $("#fInclude").value = ""; $("#tableSearch").value = "";
    renderDashboard();
  });
  $("#legendClear").addEventListener("click", () => {
    state.include = null; $("#fInclude").value = ""; renderDashboard();
  });
  $$("#drawTable thead th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (state.sort.key === k) state.sort.dir *= -1;
      else state.sort = { key: k, dir: k === "date" || k === "round" ? -1 : -1 };
      renderTable(filteredDraws());
    });
  });
}

/* ── 상단 내비 ────────────────────────── */
if (typeof document !== "undefined") {
  $$(".topnav button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".topnav button").forEach((b) => {
        b.classList.remove("active");
        b.removeAttribute("aria-current");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-current", "page");
      const tab = btn.dataset.tab;
      $$(".tab").forEach((s) => (s.hidden = s.id !== `tab-${tab}`));
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

/* ── 번호 생성 ────────────────────────── */
function parseNumberList(raw) {
  if (!raw.trim()) return [];
  const out = [];
  for (const part of raw.split(/[,\s]+/)) {
    if (!part) continue;
    const value = parseInt(part, 10);
    if (!Number.isInteger(value) || value < 1 || value > 45) throw new Error(`잘못된 번호: "${part}"`);
    if (!out.includes(value)) out.push(value);
  }
  return out;
}
function randomInt(max, rng = null) {
  if (rng) return Math.floor(rng() * max);
  if (window.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    do window.crypto.getRandomValues(values); while (values[0] >= limit);
    return values[0] % max;
  }
  return Math.floor(Math.random() * max);
}
function sample(arr, count, rng = null) {
  const copy = [...arr];
  for (let i = 0; i < count; i++) {
    const j = i + randomInt(copy.length - i, rng); [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}
function createSeededRandom(seedText) {
  let hash = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    hash = Math.imul(hash ^ seedText.charCodeAt(i), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  let state = (hash ^ (hash >>> 16)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const consecutiveCount = (numbers) => numbers.slice(1).filter((number, i) => number - numbers[i] === 1).length;
function maxConsecutiveRun(numbers) {
  let longest = 1, current = 1;
  for (let i = 1; i < numbers.length; i++) {
    current = numbers[i] === numbers[i - 1] + 1 ? current + 1 : 1;
    longest = Math.max(longest, current);
  }
  return longest;
}
function experimentalRuleChecks(numbers, previousNumbers = D.prediction.previousNumbers) {
  const odd = numbers.filter((number) => number % 2).length;
  const bands = new Set(numbers.map((number) => Math.floor((number - 1) / 10)));
  const previous = new Set(previousNumbers);
  return {
    sum_100_175: numbers.reduce((sum, number) => sum + number, 0) >= 100 &&
      numbers.reduce((sum, number) => sum + number, 0) <= 175,
    mixed_odd_even: odd > 0 && odd < 6,
    tail_sum_13_38: numbers.reduce((sum, number) => sum + (number % 10), 0) >= 13 &&
      numbers.reduce((sum, number) => sum + (number % 10), 0) <= 38,
    no_three_run: maxConsecutiveRun(numbers) < 3,
    three_bands: bands.size >= 3,
    carry_max_two: numbers.filter((number) => previous.has(number)).length <= 2,
  };
}
function matchesExperimentalRules(numbers, activeRuleIds) {
  const checks = experimentalRuleChecks(numbers);
  return activeRuleIds.every((ruleId) => checks[ruleId]);
}
/* ── 1~10 제외 모드 · 우세 후보 규칙 ─────
   1~1249회에서 '1~10이 하나도 없는 1등 조합 272개'를 11~45 조합 1,623,160개 전수와
   비교해 이론보다 자주 나온 요소(no_low_features.py, no_low_periods.py).
   A: 250회 기간 5개 모두 1배 초과 · B: 5개 중 4개.
   같은 데이터로 고른 것이라 확정 규칙이 아니라 후보이며, NO_LOW_FOUND_THROUGH 이후 회차로 전향 검증한다.
   조건을 걸어도 조합 하나의 1등 확률(1/8,145,060)은 그대로다. share는 11~45 조합 중 만족 비율(정확값). */
const NO_LOW_FOUND_THROUGH = 1249;
const NO_LOW_TOTAL = 1623160;
const NO_LOW_PERIOD = 250;
const acSeen = new Int32Array(46);
let acStamp = 0;
function acOf(numbers) {
  acStamp++;
  let distinct = 0;
  for (let i = 0; i < numbers.length; i++) {
    for (let j = i + 1; j < numbers.length; j++) {
      const d = numbers[j] - numbers[i];
      if (acSeen[d] !== acStamp) { acSeen[d] = acStamp; distinct++; }
    }
  }
  return distinct - (numbers.length - 1);
}
const NO_LOW_RULES = [
  /* 예전 연번 규칙 두 개는 저장된 생성 결과·예측 원장이 당시 의미(3쌍 '이상')를 유지하도록 남겨 두고
     메뉴에서만 숨긴다(legacy). 새 연번 조건은 아래 nl_pairs_* 로 따로 둔다. */
  { id: "nl_consec_0_or_3", tier: "A", legacy: true, label: "연번 0쌍 또는 3쌍 이상", share: 636580,
    description: "붙은 번호 쌍이 아예 없거나 3쌍 이상인 조합", test: (n) => { const c = consecutiveCount(n); return c === 0 || c >= 3; } },
  { id: "nl_consec_3", tier: "A", legacy: true, label: "연번 3쌍 이상", share: 42805,
    description: "예: 22-23-24 + 27-28. 조합의 2.6%만 남는 좁은 조건", test: (n) => consecutiveCount(n) >= 3 },
  { id: "nl_last_44", tier: "A", section: "compose", label: "44 또는 45가 하나 이상 포함", share: 515592,
    description: "가장 큰 번호가 44~45인 것과 같은 뜻. 44·45가 함께 있으면 44–45도 연속 1쌍", test: (n) => n[n.length - 1] >= 44 },
  { id: "nl_ac_4_5", tier: "B", label: "AC값 4~5", share: 128324,
    description: "번호 간 차이의 종류가 적은(간격이 반복되는) 조합", test: (n) => { const a = acOf(n); return a === 4 || a === 5; } },
  { id: "nl_sum_lt_140", tier: "B", label: "합계 140 미만", share: 177255,
    description: "6개 합이 139 이하 (11~45 조합 평균은 168)", test: (n) => n.reduce((s, x) => s + x, 0) < 140 },
  { id: "nl_high_3", tier: "B", section: "compose", label: "31~45에서 정확히 3개", share: 518700,
    description: "큰 번호 절반 구성", test: (n) => n.filter((x) => x >= 31).length === 3 },
  /* 같은 group 안의 규칙은 '또는'으로, group끼리와 나머지 규칙은 '그리고'로 묶는다. */
  { id: "nl_pairs_0", section: "pairs", group: "pairs", label: "0쌍", share: 593775,
    description: "붙은 번호 쌍이 하나도 없음", test: (n) => consecutiveCount(n) === 0 },
  { id: "nl_pairs_3", section: "pairs", group: "pairs", label: "정확히 3쌍", share: 40600,
    description: "예: 11-12-13 + 31-32. 4쌍 이상은 제외", test: (n) => consecutiveCount(n) === 3 },
];
const NO_LOW_SECTIONS = [
  { key: "pairs", title: "연속 번호 쌍 수", note: "둘 다 고르면 0쌍 또는 정확히 3쌍(1·2·4·5쌍 제외)" },
  { key: "compose", title: "번호 구성", note: "고른 조건을 모두 만족" },
  { key: "other", title: "기타 우세 후보", note: "고른 조건을 모두 만족" },
];
const NO_LOW_PAIR_LABELS = { nl_pairs_0: "연속 0쌍", nl_pairs_3: "연속 정확히 3쌍" };
const noLowRuleById = (id) => NO_LOW_RULES.find((rule) => rule.id === id);
const noLowLabel = (id) => NO_LOW_PAIR_LABELS[id] || noLowRuleById(id)?.label || id;
/* 선택 규칙을 '그리고' 비트와 group별 '또는' 비트로 나눈다. */
function noLowParts(ruleIds) {
  let all = 0;
  const groups = new Map();
  for (const id of ruleIds) {
    const index = NO_LOW_RULES.findIndex((rule) => rule.id === id);
    if (index < 0) throw new Error(`알 수 없는 1~10 제외 규칙입니다: ${id}`);
    const group = NO_LOW_RULES[index].group;
    if (group) groups.set(group, (groups.get(group) || 0) | (1 << index));
    else all |= 1 << index;
  }
  return { all, any: [...groups.values()] };
}
function noLowMatcher(ruleIds) {
  const { all, any } = noLowParts(ruleIds);
  return (mask) => (mask & all) === all && any.every((bits) => (mask & bits) !== 0);
}
function matchesNoLowRules(numbers, ruleIds) {
  const and = [], groups = new Map();
  for (const id of ruleIds) {
    const rule = noLowRuleById(id);
    if (!rule) return false;
    if (rule.group) groups.set(rule.group, [...(groups.get(rule.group) || []), rule]);
    else and.push(rule);
  }
  return and.every((rule) => rule.test(numbers)) && [...groups.values()].every((rules) => rules.some((rule) => rule.test(numbers)));
}
/* 저장·TXT·원장에 남길 사람이 읽는 설명. 연번 그룹은 '또는'으로 묶어 보여 준다. */
function describeNoLowRules(ruleIds = []) {
  const pairs = ruleIds.filter((id) => noLowRuleById(id)?.group === "pairs");
  const rest = ruleIds.filter((id) => !pairs.includes(id)).map(noLowLabel);
  const pairText = pairs.length ? [`연속 ${pairs.map((id) => noLowRuleById(id).label).join(" 또는 ")}`] : [];
  return [...pairText, ...rest].join(" · ");
}
/* 11~45 조합 전수 표(약 10MB). 여러 규칙을 함께 켰을 때의 정확한 비중과, 좁은 조건에서도
   막힘 없이 후보를 뽑기 위해 처음 쓸 때 한 번만 만든다. */
let noLowCache = null;
function noLowTable() {
  if (noLowCache) return noLowCache;
  const combos = new Uint8Array(NO_LOW_TOTAL * 6);
  const masks = new Uint8Array(NO_LOW_TOTAL);
  const n = [0, 0, 0, 0, 0, 0];
  let k = 0;
  for (n[0] = 11; n[0] <= 40; n[0]++)
    for (n[1] = n[0] + 1; n[1] <= 41; n[1]++)
      for (n[2] = n[1] + 1; n[2] <= 42; n[2]++)
        for (n[3] = n[2] + 1; n[3] <= 43; n[3]++)
          for (n[4] = n[3] + 1; n[4] <= 44; n[4]++)
            for (n[5] = n[4] + 1; n[5] <= 45; n[5]++) {
              let mask = 0;
              for (let r = 0; r < NO_LOW_RULES.length; r++) if (NO_LOW_RULES[r].test(n)) mask |= 1 << r;
              masks[k] = mask;
              combos.set(n, k * 6);
              k++;
            }
  noLowCache = { combos, masks, count: k };
  return noLowCache;
}
function noLowCombinedShare(ruleIds) {
  if (!ruleIds.length) return NO_LOW_TOTAL;
  if (ruleIds.length === 1) return noLowRuleById(ruleIds[0]).share;
  const { masks, count } = noLowTable();
  const pass = noLowMatcher(ruleIds);
  let passed = 0;
  for (let i = 0; i < count; i++) if (pass(masks[i])) passed++;
  return passed;
}
/* 고정·제외수와 선택 조건(연번 없음 옵션 포함)을 함께 만족하는 11~45 조합 수를 세고,
   0개면 무엇을 풀었을 때 몇 개가 생기는지 알려 준다. */
function noLowFeasibility({ ruleIds = [], fix = [], exclude = [], noConsec = false }) {
  const { combos, masks, count: total } = noLowTable();
  const blocked = new Uint8Array(46), want = new Uint8Array(46);
  exclude.forEach((number) => { blocked[number] = 1; });
  fix.forEach((number) => { want[number] = 1; });
  const fixOk = new Uint8Array(total), noConsecOk = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    let ok = true, hasFix = 0, pairs = 0;
    for (let j = i * 6; j < i * 6 + 6; j++) {
      if (blocked[combos[j]]) ok = false;
      hasFix += want[combos[j]];
      if (j > i * 6 && combos[j] - combos[j - 1] === 1) pairs++;
    }
    fixOk[i] = ok && hasFix === fix.length ? 1 : 0;
    noConsecOk[i] = pairs === 0 ? 1 : 0;
  }
  const countWith = (ids, useFix, useNoConsec) => {
    const pass = noLowMatcher(ids);
    let n = 0;
    for (let i = 0; i < total; i++) {
      if (useFix && !fixOk[i]) continue;
      if (useNoConsec && !noConsecOk[i]) continue;
      if (pass(masks[i])) n++;
    }
    return n;
  };
  const passed = countWith(ruleIds, true, noConsec);
  const options = [];
  if (!passed) {
    const pairIds = ruleIds.filter((id) => noLowRuleById(id)?.group === "pairs");
    const tries = ruleIds.filter((id) => !pairIds.includes(id)).map((id) => ({ label: `'${noLowLabel(id)}' 해제`, ids: ruleIds.filter((x) => x !== id) }));
    if (pairIds.length) tries.unshift({ label: `연속 번호 쌍 조건(${describeNoLowRules(pairIds)}) 해제`, ids: ruleIds.filter((x) => !pairIds.includes(x)) });
    if (pairIds.length === 1) {
      const other = pairIds[0] === "nl_pairs_0" ? "nl_pairs_3" : "nl_pairs_0";
      tries.push({ label: `연속 '${noLowRuleById(other).label}'도 허용`, ids: [...ruleIds, other] });
    }
    for (const t of tries) options.push({ label: t.label, count: countWith(t.ids, true, noConsec) });
    if (noConsec) options.push({ label: "'연번 제외' 옵션 해제", count: countWith(ruleIds, true, false) });
    if (fix.length || exclude.some((n) => n > 10)) options.push({ label: "고정·제외수 비우기", count: countWith(ruleIds, false, noConsec) });
  }
  return { passed, options };
}
function noLowFeasibilityMessage({ options }) {
  const helpful = options.filter((o) => o.count > 0).sort((a, b) => b.count - a.count);
  const head = "고정·제외수와 선택한 조건을 함께 만족하는 11~45 조합이 없습니다.";
  if (!helpful.length) return `${head} 조건을 두 개 이상 줄이거나 고정·제외수를 줄여 주세요.`;
  return `${head} 다음 중 하나를 완화하면 만들 수 있습니다: ` +
    helpful.map((o) => `${o.label} → ${o.count.toLocaleString()}개`).join(" / ");
}
/* 과거 '1~10 없는 1등'에서 규칙(들)을 동시에 만족한 비율. 발견 구간(≤1249)과 이후(전향)를 나눠 센다. */
function noLowHistory(ruleIds) {
  const found = { n: 0, pass: 0 }, forward = { n: 0, pass: 0, rounds: [] };
  const periods = new Map();
  for (const row of D.draws) {
    const numbers = [...numsOf(row)].sort((a, b) => a - b);
    if (numbers[0] <= 10) continue;
    const ok = matchesNoLowRules(numbers, ruleIds);
    if (row[0] <= NO_LOW_FOUND_THROUGH) {
      found.n++; found.pass += ok;
      const key = Math.floor((row[0] - 1) / NO_LOW_PERIOD);
      const p = periods.get(key) || { n: 0, pass: 0 };
      p.n++; p.pass += ok;
      periods.set(key, p);
    } else {
      forward.n++; forward.pass += ok;
      forward.rounds.push({ round: row[0], ok });
    }
  }
  return { found, forward, periods: [...periods.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p) };
}
function selectedNoLowRuleIds() {
  if (!$("#noLowMode")?.checked) return [];
  return $$("#noLowRules input[data-nolow]:checked").map((input) => input.dataset.nolow);
}
function renderNoLowRules() {
  const box = $("#noLowRules");
  if (!box) return;
  box.className = "nolow-groups";
  const ruleHtml = (rule) => {
    const h = noLowHistory([rule.id]);
    const theory = rule.share / NO_LOW_TOTAL;
    const obs = h.found.n ? h.found.pass / h.found.n : 0;
    const above = h.periods.filter((p) => p.n && p.pass / p.n > theory).length;
    return `<div class="experiment-rule">` +
      `<input type="checkbox" id="nolow-${rule.id}" data-nolow="${rule.id}" disabled />` +
      `<label for="nolow-${rule.id}">${rule.tier ? `<span class="tier tier-${rule.tier}">${rule.tier}</span> ` : ""}${escapeHtml(rule.label)}<small>${escapeHtml(rule.description)}</small></label>` +
      `<div class="rates">과거 ${(obs * 100).toFixed(1)}%<br>이론 ${(theory * 100).toFixed(1)}% · ${(obs / theory).toFixed(2)}배<br>기간 ${above}/${h.periods.length}</div>` +
    `</div>`;
  };
  box.innerHTML = NO_LOW_SECTIONS.map((section) => {
    const order = { nl_high_3: 0, nl_last_44: 1 };
    const rules = NO_LOW_RULES.filter((rule) => !rule.legacy && (rule.section || "other") === section.key)
      .sort((a, b) => (order[a.id] ?? 9) - (order[b.id] ?? 9));
    return `<div class="nolow-group"><div class="nolow-group-head"><b>${escapeHtml(section.title)}</b><small>${escapeHtml(section.note)}</small></div>` +
      `<div class="experiment-rules">${rules.map(ruleHtml).join("")}</div></div>`;
  }).join("");
  $$("#noLowRules input[data-nolow]").forEach((input) => input.addEventListener("change", renderNoLowRisk));
  renderNoLowRisk();
}
function renderNoLowRisk() {
  const on = $("#noLowMode").checked;
  $$("#noLowRules input[data-nolow]").forEach((input) => { input.disabled = !on; });
  const ids = selectedNoLowRuleIds();
  $("#noLowSummary").textContent = on ? (ids.length ? `켜짐 · ${describeNoLowRules(ids)}` : "켜짐 · 조건 없음") : "꺼짐";
  const box = $("#noLowRisk");
  const all = noLowHistory([]);
  const baseRate = all.found.n / NO_LOW_FOUND_THROUGH;
  if (!on) {
    box.innerHTML = "켜면 1~10을 제외 번호에 넣고 11~45 안에서만 조합합니다. 규칙은 모드를 켠 뒤 고를 수 있습니다.";
    return;
  }
  const head = `<b>11~45 조합 ${NO_LOW_TOTAL.toLocaleString()}개에서 고릅니다.</b> 1~10이 없는 1등은 이론 19.9%, ` +
    `1~${NO_LOW_FOUND_THROUGH}회 실측 ${(baseRate * 100).toFixed(1)}%(${all.found.n}회)입니다. 조합 하나의 1등 확률은 1/8,145,060 그대로입니다.`;
  if (!ids.length) { box.innerHTML = head; return; }
  const share = noLowCombinedShare(ids);
  if (!share) {
    const f = noLowFeasibility({ ruleIds: ids });
    box.innerHTML = `${head}<br><b>${escapeHtml(noLowFeasibilityMessage(f).replace("고정·제외수와 선택한", "선택한"))}</b>`;
    return;
  }
  const h = noLowHistory(ids);
  const theory = share / NO_LOW_TOTAL;
  const obs = h.found.n ? h.found.pass / h.found.n : 0;
  const above = h.periods.filter((p) => p.n && p.pass / p.n > theory).length;
  const fwd = h.forward.n
    ? `${NO_LOW_FOUND_THROUGH + 1}회 이후 전향 검증: 1~10 없는 1등 ${h.forward.n}회 중 ${h.forward.pass}회 만족(이론대로면 ${(h.forward.n * theory).toFixed(1)}회).`
    : `${NO_LOW_FOUND_THROUGH + 1}회 이후 1~10 없는 1등이 나오면 여기서 전향 검증합니다.`;
  box.innerHTML = `${head}<br><b>선택 조건(${escapeHtml(describeNoLowRules(ids))}) 만족</b> · 11~45 조합의 ${(theory * 100).toFixed(2)}%(${share.toLocaleString()}개) · ` +
    `과거 1~10 없는 1등 ${h.found.pass}/${h.found.n}회(${(obs * 100).toFixed(1)}%) → <b>${theory ? (obs / theory).toFixed(2) : "-"}배</b> · 250회 기간 ${above}/${h.periods.length}에서 우세.<br>` +
    `${fwd} 이 배수는 1~${NO_LOW_FOUND_THROUGH}회로 사후에 고른 후보라 실제보다 크게 보일 수 있습니다.`;
}
function candidateFeatures(numbers) {
  const odd = numbers.filter((number) => number % 2).length;
  const bands = [
    [1, 10, "G1"], [11, 20, "G2"], [21, 30, "G3"], [31, 40, "G4"], [41, 45, "G5"],
  ];
  const bandCounts = bands.map(([lo, hi]) => numbers.filter((number) => number >= lo && number <= hi).length);
  const tails = {};
  numbers.forEach((number) => { tails[number % 10] = (tails[number % 10] || 0) + 1; });
  const tailValues = Object.values(tails);
  const tailDuplicates = tailValues.filter((count) => count >= 2).length;
  const tailMax = Math.max(...tailValues);
  const total = numbers.reduce((sum, number) => sum + number, 0);
  const sumLabel = total < 100 ? "<100" : total < 120 ? "100-119" : total < 140 ? "120-139" : total < 160 ? "140-159" : "160+";
  const differences = new Set();
  for (let i = 0; i < numbers.length; i++) {
    for (let j = i + 1; j < numbers.length; j++) differences.add(numbers[j] - numbers[i]);
  }
  const ac = differences.size - 5;
  const acLabel = ac <= 5 ? "LOW" : ac <= 8 ? "MID" : "HIGH";
  const gaps = numbers.slice(1).map((number, index) => number - numbers[index]);
  const averageGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const gapLabel = averageGap < 5 ? "TIGHT" : averageGap < 8 ? "MID" : "WIDE";
  const first = numbers[0];
  const firstLabel = first <= 5 ? "1-5" : first <= 10 ? "6-10" : first <= 20 ? "11-20" : "21+";
  const consecutive = consecutiveCount(numbers);
  const staticFeatures = [
    `OE=${odd}:${6 - odd}`,
    `COLOR=${bandCounts.join("-")}`,
    `TAIL_DUP=${tailDuplicates},MAX=${tailMax}`,
    `SUM=${sumLabel}`,
    `LOW_1_10=${bandCounts[0]}`,
    `HIGH_31_45=${bandCounts[3] + bandCounts[4]}`,
    `CONSEC=${consecutive < 3 ? consecutive : "3+"}`,
    `AC=${acLabel}`,
    `GAP=${gapLabel}`,
    `FIRST=${firstLabel}`,
  ];
  bands.forEach(([, , label], index) => {
    staticFeatures.push(`${label}_COUNT=${bandCounts[index]}`);
    if (bandCounts[index]) staticFeatures.push(`${label}_HAS=Y`);
  });

  const previous = new Set(D.prediction.previousNumbers);
  const carry = numbers.filter((number) => previous.has(number)).length;
  const neighbor = numbers.filter((number) => previous.has(number - 1) || previous.has(number + 1)).length;
  const transitionFeatures = [`CARRY=${carry}`, `NEIGHBOR=${neighbor < 4 ? neighbor : "4+"}`];
  return { staticFeatures, transitionFeatures, allFeatures: [...staticFeatures, ...transitionFeatures] };
}
function averageFeatureScore(scores, features) {
  if (!features.length) return 0;
  return features.reduce((sum, feature) => sum + (scores[feature] || 0), 0) / features.length;
}
function matchesScenario(numbers, scenario) {
  if (!scenario) return true;
  const low = numbers.filter((number) => number <= 10).length;
  const high = numbers.filter((number) => number >= 31).length;
  const total = numbers.reduce((sum, number) => sum + number, 0);
  const checks = [
    scenario.min_low == null || low >= scenario.min_low, scenario.max_low == null || low <= scenario.max_low,
    scenario.min_high == null || high >= scenario.min_high, scenario.max_high == null || high <= scenario.max_high,
    scenario.min_sum == null || total >= scenario.min_sum, scenario.max_sum == null || total <= scenario.max_sum,
    scenario.min_first == null || numbers[0] >= scenario.min_first, scenario.max_first == null || numbers[0] <= scenario.max_first,
    scenario.min_consecutive == null || consecutiveCount(numbers) >= scenario.min_consecutive,
    scenario.max_consecutive == null || consecutiveCount(numbers) <= scenario.max_consecutive,
  ];
  return checks.every(Boolean);
}
function scoreParts(numbers, modelName = "integrated") {
  let pair = 0;
  for (let i = 0; i < numbers.length; i++) for (let j = i + 1; j < numbers.length; j++) {
    pair += D.prediction.pairScores[`${numbers[i]}-${numbers[j]}`] || 0;
  }
  pair /= 15;
  const cycle = numbers.reduce((sum, number) => sum + (D.prediction.cycleScores[String(number)] || 0), 0) / 6;
  const { staticFeatures, transitionFeatures, allFeatures } = candidateFeatures(numbers);
  const pattern = averageFeatureScore(D.prediction.distributionScores, staticFeatures);
  const transition = averageFeatureScore(D.prediction.distributionScores, transitionFeatures);
  const conditional = averageFeatureScore(D.prediction.conditionalScores, allFeatures);
  const number = numbers.reduce((sum, item) => sum + (D.prediction.numberScores[String(item)] || 0), 0) / 6;
  const oe = `OE=${numbers.filter((number) => number % 2).length}:${numbers.filter((number) => number % 2 === 0).length}`;
  const penalty = D.prediction.rareOePatterns.includes(D.prediction.previousOe) && D.prediction.rareOePatterns.includes(oe)
    ? D.prediction.rareAfterRarePenalty : 0;
  const weights = modelName === "legacy" ? D.prediction.legacyWeights : D.prediction.weights;
  const total = pattern * (weights.pattern || 0) +
    transition * (weights.transition || 0) +
    conditional * (weights.conditional || 0) +
    number * (weights.number || 0) +
    pair * (weights.pair || 0) +
    cycle * (weights.cycle || 0) - penalty;
  return { pattern, transition, conditional, number, pair, cycle, penalty, total };
}
function overlapCount(left, right) {
  const rightSet = new Set(right);
  return left.filter((number) => rightSet.has(number)).length;
}
function portfolioStats(combos, fixedCount = 0) {
  const coverage = new Set(combos.flatMap((combo) => combo.numbers)).size;
  let maxOverlap = 0;
  for (let i = 0; i < combos.length; i++) {
    for (let j = i + 1; j < combos.length; j++) {
      maxOverlap = Math.max(maxOverlap, overlapCount(combos[i].numbers, combos[j].numbers));
    }
  }
  return { coverage, maxOverlap, freeOverlap: Math.max(0, maxOverlap - fixedCount) };
}

/* ── 포트폴리오 진단 ───────────────────────────────────────────────
   기대 당첨 장수는 조합을 어떻게 고르든 장수 × 고정 확률로 동일하다.
   설계로 바뀌는 것은 '전부 꽝' 확률(분산)뿐이므로 그 값을 함께 보여준다. */
const TOTAL_COMBINATIONS = 8145060;
const PRIZE_ODDS = [
  { key: "first", label: "1등", ways: 1 },
  { key: "second", label: "2등", ways: 6 },
  { key: "third", label: "3등", ways: 228 },
  { key: "fourth", label: "4등", ways: 11115 },
  { key: "fifth", label: "5등", ways: 182780 },
];
const ANY_PRIZE_WAYS = PRIZE_ODDS.reduce((sum, item) => sum + item.ways, 0);
function tripleCoverage(combos) {
  const seen = new Set();
  for (const { numbers } of combos) {
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 5; b++) {
        for (let c = b + 1; c < 6; c++) seen.add(numbers[a] * 10000 + numbers[b] * 100 + numbers[c]);
      }
    }
  }
  return seen.size;
}
function popcount32(value) {
  let x = value - ((value >> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  x = (x + (x >> 4)) & 0x0f0f0f0f;
  return (x * 0x01010101) >> 24;
}
function maskPair(numbers) {
  let lo = 0, hi = 0;
  for (const number of numbers) {
    if (number <= 30) lo |= 1 << (number - 1);
    else hi |= 1 << (number - 31);
  }
  return [lo, hi];
}
/* 5등 이상을 한 장도 못 맞추는 회차 수를 정확히 센다(추정 아님).

   당첨 조합이 우리 표 중 하나와 3개 이상 겹치면 당첨이므로, '우리가 덮은
   3개-조합'을 하나도 포함하지 않는 6개 조합의 수가 곧 전멸 회차 수다.
   번호를 오름차순으로 붙여 나가되, 새 번호가 기존 쌍과 만드는 3개-조합이
   이미 덮여 있으면 그 가지를 통째로 쳐낸다. 45개 번호를 두 개의 32비트
   마스크로 들고 다녀 200장 기준 1ms, 6장(가지치기가 가장 약한 경우)에도
   100ms 아래다. 몬테카를로 20만 회보다 빠르고 오차가 없다. */
function noPrizeDrawCount(combos) {
  const Flo = new Int32Array(46 * 46), Fhi = new Int32Array(46 * 46);
  for (const { numbers } of combos) {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 5; j++) {
        const idx = numbers[i] * 46 + numbers[j];
        for (let k = j + 1; k < 6; k++) {
          const n = numbers[k];
          if (n <= 30) Flo[idx] |= 1 << (n - 1); else Fhi[idx] |= 1 << (n - 31);
        }
      }
    }
  }
  const higherLo = new Int32Array(46), higherHi = new Int32Array(46);
  for (let x = 0; x <= 45; x++) {
    let lo = 0, hi = 0;
    for (let y = x + 1; y <= 45; y++) { if (y <= 30) lo |= 1 << (y - 1); else hi |= 1 << (y - 31); }
    higherLo[x] = lo; higherHi[x] = hi;
  }
  const path = new Int32Array(6);
  let total = 0;
  const walk = (depth, allowLo, allowHi) => {
    const need = 6 - depth;
    if (need === 0) { total++; return; }
    let lo = allowLo, hi = allowHi;
    while (lo !== 0 || hi !== 0) {
      const x = lo !== 0
        ? (31 - Math.clz32(lo & -lo)) + 1
        : (31 - Math.clz32(hi & -hi)) + 31;
      const restLo = lo & higherLo[x], restHi = hi & higherHi[x];
      if (popcount32(restLo) + popcount32(restHi) < need - 1) break;
      let nextLo = restLo, nextHi = restHi;
      for (let d = 0; d < depth; d++) {
        const idx = path[d] * 46 + x;
        nextLo &= ~Flo[idx]; nextHi &= ~Fhi[idx];
      }
      path[depth] = x;
      walk(depth + 1, nextLo, nextHi);
      if (x <= 30) lo &= ~(1 << (x - 1)); else hi &= ~(1 << (x - 31));
    }
  };
  walk(0, higherLo[0], higherHi[0]);
  return total;
}
function numberConcentration(combos, top = 5) {
  const counts = new Map();
  for (const { numbers } of combos) {
    for (const number of numbers) counts.set(number, (counts.get(number) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, top)
    .map(([number, count]) => ({ number, count }));
}
function portfolioDiagnostics(combos) {
  const lines = combos.length;
  const triples = tripleCoverage(combos);
  const noPrizeDraws = noPrizeDrawCount(combos);
  return {
    lines,
    tripleCoverage: triples,
    tripleCoverageMax: lines * 20,
    tripleCoverageTotal: 14190,
    noPrizeRate: noPrizeDraws / TOTAL_COMBINATIONS,
    noPrizeDraws,
    expectedWins: PRIZE_ODDS.map((item) => ({
      label: item.label,
      expected: lines * item.ways / TOTAL_COMBINATIONS,
      oneIn: TOTAL_COMBINATIONS / (item.ways * lines),
    })),
    expectedAnyPrize: lines * ANY_PRIZE_WAYS / TOTAL_COMBINATIONS,
    concentration: numberConcentration(combos),
  };
}
/* 힌트(고정·제외·실험 필터)가 맞을 때와 틀릴 때의 기대치.
   무조건 기대치(장수 × 고정 확률)는 정확히 알고 있다. '모두 맞음'은 힌트와 일치하는
   당첨조합을 시드 고정으로 표본 추출해 실제 생성 조합과 대조하고, 나머지 경우는
   무조건 = Σ 확률·기대치 관계에서 역산한다. 그래서 각 줄을 무작위 확률로 가중평균하면
   언제나 힌트 없는 기대치와 같다.
   고정 번호가 있으면 '틀림'을 둘로 나눈다. 포함은 맞고 제외 하나만 틀린 경우(1244회
   38번)와 포함이 틀린 경우는 결과가 몇 배씩 달라, 한 줄로 묶으면 오해를 부른다. */
const FIXED_PRIZE_WON = { 3: 5000, 4: 50000 };
function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let result = 1;
  for (let i = 1; i <= k; i++) result = result * (n - k + i) / i;
  return result;
}
function sampleOutlook(masks, fix, available, rules, rng) {
  const target = 20000, maxAttempts = 200000;
  let accepted = 0, attempts = 0, fifth = 0, fourth = 0, higher = 0, noPrize = 0;
  for (; attempts < maxAttempts && accepted < target; attempts++) {
    const draw = [...fix, ...sample(available, 6 - fix.length, rng)].sort((a, b) => a - b);
    if (rules.length && !matchesExperimentalRules(draw, rules)) continue;
    accepted++;
    const [lo, hi] = maskPair(draw);
    let any = false;
    for (const [mlo, mhi] of masks) {
      const matches = popcount32(mlo & lo) + popcount32(mhi & hi);
      if (matches === 3) fifth++;
      else if (matches === 4) fourth++;
      else if (matches >= 5) higher++;
      if (matches >= 3) any = true;
    }
    if (!any) noPrize++;
  }
  if (!accepted) return null;
  return {
    passRate: accepted / attempts,
    samples: accepted,
    row: { fifth: fifth / accepted, fourth: fourth / accepted, any: (fifth + fourth + higher) / accepted, noPrize: noPrize / accepted },
  };
}
const OUTLOOK_KEYS = ["fifth", "fourth", "any", "noPrize"];
/* 전체 확률 pAll·기대 all 에서 부분집합(pPart·part)을 뺀 나머지 기대치 */
const residualRow = (all, pAll, part, pPart) => Object.fromEntries(OUTLOOK_KEYS.map((key) =>
  [key, pAll - pPart > 1e-12 ? Math.max(0, (pAll * all[key] - pPart * part[key]) / (pAll - pPart)) : 0]));
function hintOutlook(combos, { fix, exclude, activeRuleIds }, diagnostics) {
  const rules = activeRuleIds || [];
  if (!fix.length && !exclude.length && !rules.length) return null;
  const all = Array.from({ length: 45 }, (_, i) => i + 1);
  const blocked = new Set([...fix, ...exclude]);
  const available = all.filter((number) => !blocked.has(number));
  const masks = combos.map(({ numbers }) => maskPair(numbers));
  const rng = createSeededRandom(`hint-outlook|${fix.join(",")}|${exclude.join(",")}|${rules.join(",")}`);
  const allRight = sampleOutlook(masks, fix, available, rules, rng);
  if (!allRight) return null;
  const wins = Object.fromEntries(diagnostics.expectedWins.map((item) => [item.label, item.expected]));
  const overall = { fifth: wins["5등"], fourth: wins["4등"], any: diagnostics.expectedAnyPrize, noPrize: diagnostics.noPrizeRate };
  const p = choose(available.length, 6 - fix.length) / TOTAL_COMBINATIONS * allRight.passRate;
  const rows = [{ key: "right", label: "모두 맞으면", cls: "good", p, ...allRight.row }];
  const hasOthers = exclude.length || rules.length;
  if (fix.length && hasOthers) {
    const fixRight = sampleOutlook(masks, fix, all.filter((number) => !fix.includes(number)), [], rng);
    const pFix = choose(45 - fix.length, 6 - fix.length) / TOTAL_COMBINATIONS;
    rows.push({ key: "fixOnly", label: "포함은 맞고 제외·필터 일부 틀림", cls: "mid", p: pFix - p, ...residualRow(fixRight.row, pFix, allRight.row, p) });
    rows.push({ key: "fixWrong", label: "포함 번호가 틀리면", cls: "bad", p: 1 - pFix, ...residualRow(overall, 1, fixRight.row, pFix) });
  } else {
    rows.push({ key: "wrong", label: "하나라도 틀리면", cls: "bad", p: 1 - p, ...residualRow(overall, 1, allRight.row, p) });
  }
  rows.push({ key: "overall", label: "평균 (힌트 없음과 같음)", cls: "", p: 1, ...overall });
  for (const row of rows) row.money = row.fifth * FIXED_PRIZE_WON[3] + row.fourth * FIXED_PRIZE_WON[4];
  return { p, rows, samples: allRight.samples };
}
function generateCombos({
  count, poolSize, scenarioName, modelName, noConsec, maxOverlap, fix, exclude, seed, activeRuleIds, order = "score",
  noLowRuleIds = [],
}) {
  const fixed = new Set(fix), excluded = new Set(exclude);
  const limit = Number.isFinite(maxOverlap) ? maxOverlap : null;
  if (fix.length > 6) throw new Error("고정 번호는 최대 6개입니다.");
  if (fix.some((number) => excluded.has(number))) throw new Error("고정 번호와 제외 번호가 겹칩니다.");
  if (!seed.trim()) throw new Error("재현 시드를 입력해 주세요.");
  const available = Array.from({ length: 45 }, (_, i) => i + 1).filter((number) => !fixed.has(number) && !excluded.has(number));
  const needed = 6 - fix.length;
  if (needed > available.length) throw new Error("제외수가 너무 많아 조합을 만들 수 없습니다.");
  const scenario = D.prediction.scenarios.find((item) => item.name === scenarioName);
  /* 과거 1등 조합은 후보에서 뺀다. 확률이 올라가서가 아니라(1,240개는 814만
     조합의 0.015%라 사실상 0) 같은 조합을 다시 살 이유가 없어서다.
     draws 가 1회부터 전부 담고 있어 별도 목록이 필요 없다. */
  const history = new Set(D.draws.map((row) => numsOf(row).join(",")));

  const consider = (found, numbers) => {
    const key = numbers.join(",");
    if (found.has(key) || history.has(key)) return;
    if (noConsec && consecutiveCount(numbers) > 0) return;
    if (!matchesScenario(numbers, scenario)) return;
    if (!matchesExperimentalRules(numbers, activeRuleIds)) return;
    if (noLowRuleIds.length && !matchesNoLowRules(numbers, noLowRuleIds)) return;
    found.set(key, { numbers, parts: order === "random" ? null : scoreParts(numbers, modelName) });
  };
  const buildPool = (size) => {
    const found = new Map();
    /* 1~10 제외 우세 규칙은 조합의 2.6%만 남기기도 해서 무작위 표본으로는 잘 안 채워진다.
       11~45 전수 표에서 규칙·고정·제외를 통과한 조합만 모은 뒤 시드로 섞어 앞에서부터 쓴다. */
    if (noLowRuleIds.length) {
      if (available.some((number) => number <= 10)) throw new Error("1~10 제외 규칙은 1~10이 제외된 상태에서만 쓸 수 있습니다.");
      const { combos, masks, count: total } = noLowTable();
      const passRules = noLowMatcher(noLowRuleIds);
      const blocked = new Uint8Array(46);
      excluded.forEach((number) => { blocked[number] = 1; });
      const want = new Uint8Array(46);
      fix.forEach((number) => { want[number] = 1; });
      const passing = new Int32Array(total);
      let n = 0;
      for (let i = 0; i < total; i++) {
        if (!passRules(masks[i])) continue;
        let ok = true, hasFix = 0;
        for (let j = i * 6; j < i * 6 + 6; j++) {
          if (blocked[combos[j]]) { ok = false; break; }
          hasFix += want[combos[j]];
        }
        if (ok && hasFix === fix.length) passing[n++] = i;
      }
      const rng = createSeededRandom(`${seed}|nolow`);
      for (let i = 0; i < n && found.size < size; i++) {
        const j = i + Math.floor(rng() * (n - i));
        const pick = passing[j]; passing[j] = passing[i]; passing[i] = pick;
        consider(found, Array.from(combos.subarray(pick * 6, pick * 6 + 6)));
      }
      return { found, attempts: n };
    }
    /* 후보 풀처럼 가능한 조합 수가 요청 풀보다 적으면 표본 대신 전부 나열한다.
       표본으로는 중복만 계속 뽑혀 수십만 번을 헛돈다. */
    const space = choose(available.length, needed);
    if (space <= size) {
      const path = [];
      const walk = (start) => {
        if (path.length === needed) { consider(found, [...fix, ...path].sort((a, b) => a - b)); return; }
        for (let i = start; i <= available.length - (needed - path.length); i++) {
          path.push(available[i]); walk(i + 1); path.pop();
        }
      };
      walk(0);
      return { found, attempts: space };
    }
    const maxAttempts = Math.max(size * 30, 20000);
    const rng = createSeededRandom(seed);
    let attempts = 0;
    for (; attempts < maxAttempts && found.size < size; attempts++) {
      consider(found, [...fix, ...sample(available, needed, rng)].sort((a, b) => a - b));
    }
    return { found, attempts };
  };
  /* 겹침 상한만으로는 같은 번호가 반복해서 뽑힌다(100장에 27번이 32장).
     번호별 사용 횟수에도 상한을 두고, 그 상한으로 요청 장수를 못 채울 때만
     한 칸씩 푼다. 실측에서 100장 전멸 확률이 15.4% → 8.0%로 내려갔다. */
  const select = (ranked) => {
    if (limit === null) return { picked: ranked.slice(0, count), usageCap: null };
    const items = ranked.map((item) => {
      const [lo, hi] = maskPair(item.numbers);
      return { item, lo, hi };
    });
    const fixedSet = new Set(fix);
    const overlapLimit = limit + fix.length;
    /* 후보 풀처럼 고를 번호가 적으면 번호마다 더 자주 써야 한다. 기존(45개 기준)보다
       낮아지지는 않게 해서 일반 모드의 결과는 그대로 둔다. */
    let cap = Math.max(Math.ceil(count * 6 / 45), Math.ceil(count * needed / available.length)) + 1;
    const used = new Int32Array(46);
    const picked = [];
    const masks = [];
    let pool = items;
    while (true) {
      const skipped = [];
      for (const entry of pool) {
        if (picked.length === count) break;
        if (entry.item.numbers.some((number) => !fixedSet.has(number) && used[number] >= cap)) {
          skipped.push(entry);
          continue;
        }
        /* 고정 번호는 모든 조합에 똑같이 들어가므로 겹침 상한은 나머지 번호끼리만 센다.
           예전에는 고정까지 세어 고정 1개 + 상한 2개면 100장 중 49장밖에 못 만들었다. */
        let ok = true;
        for (let i = 0; i < masks.length; i++) {
          if (popcount32(masks[i][0] & entry.lo) + popcount32(masks[i][1] & entry.hi) > overlapLimit) { ok = false; break; }
        }
        if (!ok) continue;
        picked.push(entry.item);
        masks.push([entry.lo, entry.hi]);
        for (const number of entry.item.numbers) used[number]++;
      }
      if (picked.length === count || !skipped.length || cap > count) break;
      cap += 1;
      pool = skipped;
    }
    return { picked, usageCap: cap };
  };

  /* 겹침 상한이 빡빡하면 요청한 장수를 못 채운다. 후보 풀을 자동으로 넓혀 본다. */
  const sizes = [poolSize];
  if (limit !== null) {
    for (const bigger of [poolSize * 2, poolSize * 4]) {
      if (bigger <= 240000 && !sizes.includes(bigger)) sizes.push(bigger);
    }
  }
  let best = null;
  for (const size of sizes) {
    const { found, attempts } = buildPool(size);
    if (!found.size) continue;
    /* 무작위 선택: 점수순 대신 시드 고정으로 섞어 앞에서부터 고른다. 1244회 전수 순위에서
       당첨조합은 점수 상위 16~18%였고, 30회 백테스트도 무작위 범위였다. 점수 상위만 고를
       근거가 없으므로 조건(고정·제외·필터·겹침)만 지키고 순서는 무작위로 둘 수 있다. */
    const candidates = [...found.values()];
    const ranked = order === "random"
      ? sample(candidates, candidates.length, createSeededRandom(`${seed}|order|${size}`))
      : candidates.sort((a, b) => b.parts.total - a.parts.total);
    const { picked: combos, usageCap } = select(ranked);
    const result = { combos, generatedPoolSize: found.size, attempts, poolSizeUsed: size, usageCap };
    if (!best || combos.length > best.combos.length) best = result;
    if (combos.length === count) break;
    /* 조금 모자란 것은 풀을 넓히면 채워지지만, 크게 모자라면 제약 자체가 불가능한
       경우다(제외 번호가 아주 많거나 고정이 5개라 남는 번호가 적은 경우 등). 12만 개까지 헛돌며 10초를 쓰지 않는다. */
    if (combos.length < count * 0.8) break;
  }
  if (!best || !best.combos.length) throw new Error("조건을 만족하는 조합을 찾지 못했습니다.");
  /* 요청 장수를 다 못 채우면 오류로 멈추지 않고 만든 만큼 돌려주고, 이유는 shortfall로 알린다. */
  let shortfall = null;
  if (best.combos.length < count) {
    let reason;
    if (limit === null) {
      reason = `조건(고정·제외·필터·규칙)을 만족하는 조합이 ${best.generatedPoolSize.toLocaleString()}개뿐입니다. 조건을 줄이면 더 만들 수 있습니다.`;
    } else {
      const cause = noLowRuleIds.length
        ? `1~10 제외 조건과 고정·제외를 함께 만족하는 조합이 ${best.attempts.toLocaleString()}개라 서로 덜 겹치게 고를 여유가 적습니다. `
        : available.length <= 30
        ? `고를 수 있는 번호가 ${available.length}개뿐이라 서로 덜 겹치는 조합을 많이 만들 수 없습니다(조합 수학의 한계). `
        : fix.length || exclude.length
          ? `고정·제외를 빼면 ${available.length}개 번호에서 ${needed}개씩 고르게 되어 조합 여유가 적습니다. `
          : "";
      reason = `겹침 상한 ${limit}개(고정 번호 제외)를 지키며 만들 수 있는 조합이 ${best.combos.length}개까지입니다. ${cause}` +
        "더 만들려면 겹침 상한을 올리거나(3~4개 또는 제한 없음) 고정·제외·규칙을 줄여 주세요.";
    }
    shortfall = { requested: count, made: best.combos.length, reason };
  }
  for (const item of best.combos) item.parts ??= scoreParts(item.numbers, modelName);
  const diagnostics = portfolioDiagnostics(best.combos);
  diagnostics.hintOutlook = hintOutlook(best.combos, { fix, exclude, activeRuleIds }, diagnostics);
  return {
    ...best,
    ...portfolioStats(best.combos, fix.length),
    diagnostics,
    historySize: history.size,
    shortfall,
  };
}
let currentGeneration = null;
/* ── 힌트 사용 원칙 ───────────────────
   조합 확률로 정해지는 값(포함·제외의 배수)은 초기하분포로 정확히 계산하고,
   데이터에 따라 바뀌는 값(과거 당첨조합의 필터 통과율)은 매번 데이터에서 다시 센다.
   배수는 '조건에 맞게 무작위로 고른 장'의 고정 당첨금(4등 5만·5등 5천) 기대값 비율이다. */
function fixedPrizePerLine(pool, winnersInPool, fixedHits, fixedCount) {
  const free = 6 - fixedCount, total = choose(pool, free);
  let expected = 0;
  for (let x = 0; x <= free; x++) {
    const prize = FIXED_PRIZE_WON[fixedHits + x];
    if (prize) expected += prize * choose(winnersInPool, x) * choose(pool - winnersInPool, free - x) / total;
  }
  return expected;
}
function hintPrinciples(fixCount, excludeCount) {
  const base = fixedPrizePerLine(45, 6, 0, 0);
  const result = {};
  if (fixCount) {
    const pool = 45 - fixCount;
    result.fix = {
      chance: choose(45 - fixCount, 6 - fixCount) / TOTAL_COMBINATIONS,
      right: fixedPrizePerLine(pool, 6 - fixCount, fixCount, fixCount) / base,
      allMiss: fixedPrizePerLine(pool, 6, 0, fixCount) / base,
    };
  }
  if (excludeCount) {
    /* 포함 번호가 있으면 '포함은 맞았다'는 전제에서 제외만의 효과를 본다. */
    const reference = fixedPrizePerLine(45 - fixCount, 6 - fixCount, fixCount, fixCount);
    const pool = 45 - fixCount - excludeCount;
    result.exclude = {
      chance: choose(45 - excludeCount, 6) / TOTAL_COMBINATIONS,
      right: fixedPrizePerLine(pool, 6 - fixCount, fixCount, fixCount) / reference,
      oneWrong: 6 - fixCount >= 1 ? fixedPrizePerLine(pool, 5 - fixCount, fixCount, fixCount) / reference : 1,
    };
  }
  return result;
}
/* 후보 풀 커버: 당첨번호가 풀에 k개 들어왔을 때 생성 조합이 얼마나 맞는지 전수로 센다.
   조합은 풀 안의 번호만 쓰므로 맞는 개수는 풀에 든 k개에만 달려 있다. */
function poolCoverage(combos, pool) {
  const masks = combos.map(({ numbers }) => maskPair(numbers));
  const rows = [];
  for (let k = 3; k <= 6; k++) {
    if (k > pool.length) break;
    let subsets = 0, guaranteed = 6, anyPrize = 0, prizeLines = 0, money = 0;
    const chosen = [];
    const walk = (start) => {
      if (chosen.length === k) {
        const [lo, hi] = maskPair(chosen);
        let best = 0, lines = 0, won = 0;
        for (const [mlo, mhi] of masks) {
          const matches = popcount32(mlo & lo) + popcount32(mhi & hi);
          if (matches > best) best = matches;
          if (matches >= 3) { lines++; won += FIXED_PRIZE_WON[matches] || 0; }
        }
        subsets++;
        if (best < guaranteed) guaranteed = best;
        if (best >= 3) anyPrize++;
        prizeLines += lines;
        money += won;
        return;
      }
      for (let i = start; i <= pool.length - (k - chosen.length); i++) {
        chosen.push(pool[i]); walk(i + 1); chosen.pop();
      }
    };
    walk(0);
    rows.push({
      k,
      chance: choose(pool.length, k) * choose(45 - pool.length, 6 - k) / TOTAL_COMBINATIONS,
      guaranteed,
      anyPrize: anyPrize / subsets,
      prizeLines: prizeLines / subsets,
      money: money / subsets,
    });
  }
  return rows;
}
const poolChanceAtLeast = (size, k) => {
  let total = 0;
  for (let x = k; x <= 6; x++) total += choose(size, x) * choose(45 - size, 6 - x);
  return total / TOTAL_COMBINATIONS;
};
function filterEvidence(rules) {
  let passed = 0, total = 0;
  for (let i = 1; i < D.draws.length; i++) {
    const checks = experimentalRuleChecks(numsOf(D.draws[i]), numsOf(D.draws[i - 1]));
    total++;
    if (rules.every((rule) => checks[rule])) passed++;
  }
  const random = randomFilterPassRate(rules, D.prediction.previousNumbers);
  const history = passed / total;
  const z = (history - random) / Math.sqrt(random * (1 - random) / total);
  return { history, random, total, z };
}
const ALL_EXPERIMENT_RULES = () => D.ruleAnalysis.rules.map((rule) => rule.id);
const fmtRatio = (value) => `×${value.toFixed(2)}`;
const fmtPct = (value) => `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`;
function personalHintAdvice() {
  const score = hintScorecard();
  const items = [];
  const judged = (key, summary, label, advice) => {
    const rounds = score.rows.filter((row) => row[key]).length;
    if (!summary || rounds < HINT_MIN_ROUNDS) return;
    const rate = fmtPct(summary.observed / summary.n);
    if (summary.z >= 2) items.push(`내 ${label} 적중률 ${rate}(${rounds}회)가 무작위보다 높습니다(z=${summary.z.toFixed(2)}). 우연일 수도 있으니 계속 기록하세요.`);
    else if (summary.z <= -2) items.push(`내 ${label} 적중률 ${rate}(${rounds}회)가 무작위보다 낮습니다(z=${summary.z.toFixed(2)}). ${advice}`);
    else items.push(`내 ${label} 적중률 ${rate}(${rounds}회)는 무작위와 구분되지 않습니다(z=${summary.z.toFixed(2)}). ${advice}`);
  };
  judged("fixed", score.fixed, "포함 번호", "포함은 틀리면 손해가 커서, 확신이 없으면 비워 두는 편이 낫습니다.");
  judged("excluded", score.excluded, "제외 번호", "제외를 줄이세요. 맞혀도 이득이 작습니다.");
  judged("filter", score.filter, "실험 필터", "필터를 꺼도 기대값은 같습니다.");
  if (!items.length) {
    items.push(`내 힌트 기록은 채점된 회차 ${score.rows.length}회입니다. ${HINT_MIN_ROUNDS}회가 쌓이면 여기에 개인 판정이 함께 나옵니다(예측 원장 → 힌트 적중률).`);
  }
  return items;
}
function settingAdvice(settings) {
  const items = [];
  const principles = hintPrinciples(settings.fix.length, settings.exclude.length);
  if (principles.fix) {
    const { chance, right, allMiss } = principles.fix;
    items.push(`<b>포함 ${settings.fix.length}개</b>: 무작위로 모두 맞을 확률 ${fmtPct(chance)}. 맞으면 고정 당첨금 ${fmtRatio(right)}, 모두 빗나가면 ${fmtRatio(allMiss)}. ` +
      (settings.fix.length >= 2
        ? "2개 이상은 모두 맞을 확률이 급격히 떨어집니다. 가장 확신하는 1개만 남기는 것을 권합니다."
        : "확신이 있는 번호는 제외보다 포함으로 넣을 때 효과가 큽니다."));
  }
  if (settings.candidatePool?.length) {
    const size = settings.candidatePool.length;
    items.push(`<b>후보 풀 ${size}개</b>: 풀 밖 ${45 - size}개를 모두 제외하는 것과 같습니다. 아무렇게나 골라도 당첨번호가 ` +
      `3개 이상 풀에 들 확률 ${fmtPct(poolChanceAtLeast(size, 3))}, 4개 이상 ${fmtPct(poolChanceAtLeast(size, 4))}, 6개 모두 ${fmtPct(poolChanceAtLeast(size, 6))}입니다. ` +
      "풀이 작을수록 들어왔을 때 크게 맞지만 빗나갈 확률도 커지고, 평균은 그대로입니다.");
  } else if (principles.exclude) {
    const { chance, right, oneWrong } = principles.exclude;
    items.push(`<b>제외 ${settings.exclude.length}개</b>: 아무렇게나 골라도 모두 맞을 확률이 ${fmtPct(chance)}입니다. ` +
      `${settings.fix.length ? "포함이 맞았다는 전제에서 " : ""}모두 맞으면 ${fmtRatio(right)}, 하나만 틀려도 ${fmtRatio(oneWrong)}. ` +
      "이득은 작고 실수 비용은 크니 확신이 약한 번호는 빼세요.");
  }
  const rules = settings.activeRuleIds || [];
  if (rules.length) {
    const evidence = filterEvidence(rules);
    items.push(`<b>실험 필터 ${rules.length}개</b>: 과거 당첨조합 통과율 ${fmtPct(evidence.history)}(${evidence.total.toLocaleString()}회), 무작위 조합 통과율 ${fmtPct(evidence.random)}. ` +
      (evidence.z >= 2
        ? `당첨조합이 더 자주 통과했지만(z=${evidence.z.toFixed(2)}) 여러 필터를 고른 뒤의 결과라 우연일 수 있습니다.`
        : `당첨조합을 더 잘 골라내지 못하므로(z=${evidence.z.toFixed(2)}) 무작위로 번호를 몇 개 빼는 것과 같습니다. 켜도 기대값은 그대로이고, 걸리는 회차에는 1등 조합이 아예 빠집니다.`));
  }
  if (settings.candidatePool?.length) {
    items.push("<b>겹침 상한</b>: 후보 풀은 번호가 적어 상한 2로는 장수를 많이 채울 수 없습니다(15개 풀이면 약 8장). " +
      "위 커버 표의 '최소 보장'과 '5등 이상 확률'을 보고 상한과 장수를 고르세요.");
  } else if (settings.maxOverlap !== 2) {
    items.push("<b>겹침 상한</b>: 2(고정 제외)로 두면 기대값은 그대로이고 한 장도 못 맞출 확률만 내려갑니다.");
  }
  return [...items, ...personalHintAdvice()];
}
function renderHintGuide() {
  const body = $("#hintGuideBody");
  if (!body || body.dataset.ready) return;
  const one = hintPrinciples(1, 0).fix, two = hintPrinciples(2, 0).fix;
  const six = hintPrinciples(0, 6).exclude, twenty = hintPrinciples(0, 20).exclude;
  const filters = filterEvidence(ALL_EXPERIMENT_RULES());
  const rules = [
    `<b>힌트를 무작위로 고르면 평균은 그대로입니다.</b> 맞을 때의 이득과 틀릴 때의 손해가 정확히 상쇄됩니다. ` +
      `평균보다 나아지려면 무작위보다 자주 맞혀야 하고, 그건 <b>예측 원장 → 힌트 적중률</b>에서 확인합니다.`,
    `<b>확신이 있으면 제외보다 포함으로.</b> 포함 1개는 무작위 적중 ${fmtPct(one.chance)}로 드물어서, 맞으면 고정 당첨금 ${fmtRatio(one.right)}, 틀리면 ${fmtRatio(one.allMiss)}입니다. ` +
      `제외 6개는 아무렇게나 골라도 ${fmtPct(six.chance)}가 모두 맞고, 다 맞아도 ${fmtRatio(six.right)}에 그칩니다.`,
    `<b>확신이 약한 제외는 넣지 마세요.</b> 제외 6개 중 하나만 틀려도 ${fmtRatio(six.oneWrong)}가 됩니다. ` +
      `제외로 큰 효과를 보려면 20개쯤 빼야 하는데(다 맞으면 ${fmtRatio(twenty.right)}), 그게 모두 맞을 확률은 ${fmtPct(twenty.chance)}입니다.`,
    `<b>포함은 1개가 적당합니다.</b> 2개가 모두 맞을 확률은 ${fmtPct(two.chance)}이고, 둘 다 빗나가면 ${fmtRatio(two.allMiss)}입니다.`,
    filters.z >= 2
      ? `<b>실험 필터는 아직 근거가 약합니다.</b> 6개를 모두 켜면 과거 당첨조합 통과율 ${fmtPct(filters.history)}, 무작위 조합 ${fmtPct(filters.random)}로 ` +
        `당첨조합이 더 자주 통과했지만(z=${filters.z.toFixed(2)}), 여러 필터를 고른 뒤의 결과라 우연일 수 있습니다.`
      : `<b>실험 필터는 무작위 제외와 같습니다.</b> 6개를 모두 켜면 과거 당첨조합 통과율 ${fmtPct(filters.history)}, 무작위 조합 ${fmtPct(filters.random)}로 ` +
        `당첨조합을 더 잘 골라내지 못합니다(z=${filters.z.toFixed(2)}). 켜도 기대값은 그대로입니다.`,
    `<b>후보 풀은 강한 제외입니다.</b> 15개 풀이면 아무렇게나 골라도 당첨번호가 3개 이상 들 확률 ${fmtPct(poolChanceAtLeast(15, 3))}, ` +
      `6개 모두 들 확률 ${fmtPct(poolChanceAtLeast(15, 6))}입니다. 들어오면 크게 맞지만 평균은 그대로라, 힌트 적중률로 근거가 쌓인 뒤에 쓰는 것을 권합니다.`,
    `<b>여러 장은 한 번에, 겹침 상한 2로.</b> 고정 번호는 겹침에서 빼고 셉니다. 기대값은 같고 한 장도 못 맞출 확률만 내려갑니다.`,
  ];
  body.innerHTML = `<ol class="principles">${rules.map((rule) => `<li>${rule}</li>`).join("")}</ol>` +
    `<p class="muted"><small>배수는 조건에 맞게 무작위로 고른 장의 고정 당첨금(4등 5만 원·5등 5천 원) 기대값을 힌트가 없을 때와 비교한 값입니다. 필터 통과율은 현재 데이터로 매번 다시 계산합니다.</small></p>`;
  body.dataset.ready = "1";
}
function renderPoolCoverage(pool, combos) {
  if (!combos?.length) return "";
  const rows = poolCoverage(combos, pool);
  const won = (value) => `${(Math.round(value / 100) * 100).toLocaleString()}원`;
  const guarantee = (row) => (row.guaranteed >= 4 ? "4등 이상" : row.guaranteed === 3 ? "5등 1장 이상" : "보장 없음");
  return `<h4 class="pool-title">후보 풀 커버 (당첨번호가 풀에 k개 들어왔을 때)</h4>` +
    `<div class="table-x"><table class="bt-table pool-table"><thead><tr><th>풀 안 당첨번호</th><th>무작위 확률</th><th>최소 보장</th><th>5등 이상 확률</th><th>당첨 장수</th><th>고정 당첨금</th></tr></thead><tbody>` +
    rows.map((row) => `<tr class="${row.guaranteed >= 3 ? "good" : ""}"><td>${row.k}개</td><td data-label="무작위 확률">${fmtPct(row.chance)}</td>` +
      `<td data-label="최소 보장">${guarantee(row)}</td><td data-label="5등 이상 확률">${fmtPct(row.anyPrize)}</td>` +
      `<td data-label="당첨 장수">${row.prizeLines.toFixed(2)}장</td><td data-label="고정 당첨금">${won(row.money)}</td></tr>`).join("") +
    `</tbody></table></div>` +
    `<p class="muted"><small>풀 안의 k개 조합을 전부 세어 계산했습니다. 당첨번호가 풀에 2개 이하로 들어오면 어떤 조합도 3개를 맞출 수 없습니다. 풀이 작고 장수가 많을수록 '최소 보장'이 올라갑니다.</small></p>`;
}
function renderHintOutlook(outlook, lines, settings) {
  const box = el("div", "hint-outlook");
  const pct = (value) => `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`;
  const won = (value) => `${(Math.round(value / 100) * 100).toLocaleString()}원`;
  const parts = [];
  if (settings.fix.length) parts.push(`포함 ${settings.fix.join(", ")}`);
  if (settings.candidatePool?.length) {
    parts.push(`후보 풀 ${settings.candidatePool.length}개(${settings.candidatePool.join(", ")})`);
    if (settings.userExclude?.length) parts.push(`제외 ${settings.userExclude.join(", ")}`);
  } else if (settings.exclude.length) parts.push(`제외 ${settings.exclude.join(", ")}`);
  if (settings.activeRuleIds?.length) parts.push(`실험 필터 ${settings.activeRuleIds.length}개`);
  if (settings.noLowRuleIds?.length) parts.push(`1~10 제외 조건 ${describeNoLowRules(settings.noLowRuleIds)}`);
  const row = (data) =>
    `<tr class="${data.cls}"><td>${data.label}</td><td data-label="무작위 확률">${data.key === "overall" ? "–" : pct(data.p)}</td>` +
    `<td data-label="5등">${data.fifth.toFixed(2)}장</td><td data-label="4등">${data.fourth.toFixed(2)}장</td>` +
    `<td data-label="고정 당첨금">${won(data.money)}</td><td data-label="전멸 확률">${pct(data.noPrize)}</td></tr>`;
  const ratio = (a, b) => (b > 0 ? a / b : 0);
  const right = outlook.rows[0];
  const average = outlook.rows[outlook.rows.length - 1];
  const worst = outlook.rows[outlook.rows.length - 2];
  box.innerHTML =
    `<h4>힌트가 맞을 때와 틀릴 때</h4>` +
    `<p class="muted">걸어 둔 조건: <b>${escapeHtml(parts.join(" · "))}</b>. ${lines}장 기준이며, 고정 당첨금은 4등 5만 원·5등 5천 원만 셉니다(구매액 ${(lines * 1000).toLocaleString()}원).</p>` +
    `<div class="table-x"><table class="bt-table"><thead><tr><th>경우</th><th>무작위 확률</th><th>5등</th><th>4등</th><th>고정 당첨금</th><th>한 장도 못 맞출 확률</th></tr></thead><tbody>` +
    outlook.rows.map(row).join("") +
    `</tbody></table></div>` +
    `<p class="muted">무작위로 골랐다면 이 조건이 모두 맞을 확률은 <b>${pct(outlook.p)}</b>입니다. ` +
    `모두 맞으면 고정 당첨금이 평균의 <b>${ratio(right.money, average.money).toFixed(2)}배</b>, ${worst.label.replace(/면$/, "")}면 <b>${ratio(worst.money, average.money).toFixed(2)}배</b>가 되고, ` +
    `확률로 가중하면 힌트가 없을 때와 같습니다. 평균보다 나아지려면 힌트가 무작위보다 자주 맞아야 하며, 그건 <b>예측 원장 → 힌트 적중률</b>에서 확인할 수 있습니다.</p>` +
    (settings.candidatePool?.length ? renderPoolCoverage(settings.candidatePool, settings.combosForCoverage) : "") +
    `<div class="callout compact principles-box"><b>이 설정에 대한 조언</b><ul class="principles">${settingAdvice(settings).map((item) => `<li>${item}</li>`).join("")}</ul></div>` +
    `<p class="muted"><small>'모두 맞으면'은 조건에 맞는 당첨조합 ${outlook.samples.toLocaleString()}개 표본 추정, 나머지는 정확값에서 역산했습니다.</small></p>`;
  return box;
}
function renderDiagnostics(diagnostics, settings) {
  const card = el("div", "card");
  card.appendChild(el("h3", null, "구매 전 포트폴리오 진단"));
  card.appendChild(el("p", "muted",
    "조합을 어떻게 고르든 <b>기대 당첨 장수는 장수 × 고정 확률로 같습니다</b>. " +
    "설계로 바뀌는 것은 '한 장도 못 맞출 확률'뿐입니다. 겹침이 작을수록 서로 다른 3개-조합을 " +
    "많이 덮어 전멸 확률이 내려가고, 대신 맞을 때 동시에 맞는 장수는 줄어듭니다."));
  const pct = (value) => `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`;
  const kpis = el("div", "kpis diagnostic");
  const tile = (big, label) => {
    const box = el("div", "kpi");
    box.innerHTML = `<div class="big">${big}</div><div class="lbl">${label}</div>`;
    return box;
  };
  kpis.appendChild(tile(pct(diagnostics.noPrizeRate), `5등도 못 맞출 확률 · ${diagnostics.lines}장 기준`));
  kpis.appendChild(tile(diagnostics.expectedAnyPrize.toFixed(2) + "<small>장</small>", "5등 이상 기대 당첨 장수"));
  kpis.appendChild(tile(
    diagnostics.tripleCoverage.toLocaleString(),
    `커버한 3개-조합 · 이론 최대 ${diagnostics.tripleCoverageMax.toLocaleString()}개의 ` +
    `${Math.round(diagnostics.tripleCoverage / diagnostics.tripleCoverageMax * 100)}%`));
  kpis.appendChild(tile(
    `${diagnostics.concentration[0].number}<small>번 ${diagnostics.concentration[0].count}장</small>`,
    "가장 많이 쓰인 번호"));
  card.appendChild(kpis);
  if (diagnostics.hintOutlook) card.appendChild(renderHintOutlook(diagnostics.hintOutlook, diagnostics.lines, settings));

  const ranks = diagnostics.expectedWins
    .map((item) => `${item.label} ${item.expected < 0.01 ? `1/${Math.round(item.oneIn).toLocaleString()}` : `${item.expected.toFixed(2)}장`}`)
    .join(" · ");
  card.appendChild(el("p", "muted", `등수별 기대치: ${ranks}`));
  card.appendChild(el("p", "muted",
    `번호 편중 상위: ${diagnostics.concentration.map((item) => `${item.number}번 ${item.count}장`).join(", ")}`));

  if (settings.fix.length) {
    const warn = el("div", "callout warn compact");
    warn.innerHTML = `고정 번호 ${settings.fix.join(", ")}는 <b>모든 조합에 함께</b> 들어갑니다. ` +
      "표 한 장의 당첨 확률은 고정을 해도 1/42(5등 이상)로 같지만, 고정 번호가 안 나오는 회차에는 " +
      `${diagnostics.lines}장이 <b>동시에</b> 불리해져 전멸 확률이 올라갑니다. 위 '못 맞출 확률'이 그 값입니다.`;
    card.appendChild(warn);
  }
  const split = el("div", "callout compact");
  split.innerHTML = "여러 장을 살 때는 <b>나눠 뽑지 말고 한 번에 생성</b>하세요. 100장씩 두 번 뽑으면 " +
    "두 세트가 서로 겹치는 것을 막을 수 없어, 같은 200장이어도 한 장도 못 맞출 확률이 " +
    "<b>1.2~1.3%</b>였습니다. 한 번에 200장으로 뽑으면 <b>0.22~0.25%</b>로 약 6배 낮습니다(전수 계산, 시드 3종).";
  card.appendChild(split);
  card.appendChild(el("p", "muted",
    `못 맞출 확률은 추정이 아니라 전수 계산입니다. 8,145,060개 회차 중 ` +
    `${diagnostics.noPrizeDraws.toLocaleString()}개에서 이 ${diagnostics.lines}장이 모두 3개 미만으로 빗나갑니다. ` +
    "조합별 1등 확률은 어떤 설계에서도 1/8,145,060으로 동일합니다."));
  return card;
}
/* 앱 안 알림 창. 브라우저 alert 대신 <dialog>를 써서 화면 스타일·다크 모드를 맞춘다. */
function showNotice(title, message) {
  const dialog = $("#noticeDialog");
  if (!dialog?.showModal) return;
  $("#noticeTitle").textContent = title;
  $("#noticeBody").textContent = message;
  if (!dialog.open) dialog.showModal();
}
function renderCombos(result, settings) {
  const { combos, generatedPoolSize, coverage, maxOverlap, freeOverlap, diagnostics, usageCap, historySize } = result;
  const { fix, poolSize, modelName, seed, activeRuleIds } = settings;
  const wrap = $("#genResults"); wrap.innerHTML = "";
  const card = el("div", "card");
  const modelLabel = modelName === "legacy" ? "페어+주기 v1" : "전체 규칙 통합 v2";
  const randomOrder = settings.order === "random";
  card.appendChild(el("h3", null, `${generatedPoolSize.toLocaleString()}개 후보 중 ${combos.length}개 · ${randomOrder ? "무작위 선택" : `점수 상위 · ${modelLabel}`}`));
  if (result.shortfall) {
    card.appendChild(el("div", "callout warn compact",
      `<b>${result.shortfall.requested}개 요청 중 ${result.shortfall.made}개만 만들었습니다.</b> ${escapeHtml(result.shortfall.reason)}`));
  }
  card.appendChild(el("div", "generation-meta",
    `<span class="meta-chip">시드 ${escapeHtml(seed)}</span>` +
    `<span class="meta-chip">사용 번호 ${coverage}개</span>` +
    `<span class="meta-chip${freeOverlap >= 3 ? " warn" : ""}">최대 공통 ${fix.length ? `${freeOverlap}개 + 고정 ${fix.length}개` : `${maxOverlap}개`}</span>` +
    (usageCap ? `<span class="meta-chip">번호 사용 상한 ${usageCap}장</span>` : "") +
    `<span class="meta-chip">과거 1등 ${historySize.toLocaleString()}개 제외</span>` +
    `<span class="meta-chip${activeRuleIds.length ? " warn" : ""}">실험 필터 ${activeRuleIds.length}개</span>` +
    (settings.noLowMode ? `<span class="meta-chip warn">1~10 제외${settings.noLowRuleIds.length ? ` · ${escapeHtml(describeNoLowRules(settings.noLowRuleIds))}` : ""}</span>` : "")
  ));
  combos.forEach(({ numbers, parts }, index) => {
    const row = el("div", "combo");
    const detail = modelName === "legacy"
      ? `페어 ${parts.pair.toFixed(4)} · 주기 ${parts.cycle.toFixed(4)}`
      : `패턴 ${parts.pattern.toFixed(3)} · 전이 ${parts.transition.toFixed(3)} · 조건부 ${parts.conditional.toFixed(3)}<br>` +
        `번호 ${parts.number.toFixed(3)} · 페어 ${parts.pair.toFixed(3)} · 주기 ${parts.cycle.toFixed(3)}`;
    row.innerHTML = ballsHtml(numbers, fix, "lg") +
      `<div class="tag"><b>${randomOrder ? `${index + 1}번 · 점수 ${parts.total.toFixed(6)}` : `${index + 1}위 · ${parts.total.toFixed(6)}`}</b><br>${detail}${parts.penalty ? `<br>홀짝 감점 -${parts.penalty.toFixed(2)}` : ""}</div>`;
    card.appendChild(row);
  });
  card.appendChild(el("p", "muted", "점수는 후보 풀 안의 정렬 기준입니다. 조합별 1등 확률은 모두 1/8,145,060으로 동일합니다."));
  wrap.appendChild(card);
  if (diagnostics) wrap.appendChild(renderDiagnostics(diagnostics, { ...settings, combosForCoverage: combos }));
  currentGeneration = {
    schemaVersion: 1,
    targetRound: upcomingRound(),
    dataCutoffRound: D.meta.lastRound,
    model: modelName,
    modelName: modelLabel,
    modelVersion: modelName === "legacy" ? D.prediction.legacyName : D.prediction.name,
    generatedAt: new Date().toISOString(),
    seed,
    settings: {
      count: combos.length,
      requestedPoolSize: poolSize,
      generatedPoolSize,
      scenario: settings.scenarioName,
      order: settings.order === "random" ? "random" : "score",
      noConsecutive: settings.noConsec,
      diversify: Number.isFinite(settings.maxOverlap),
      maxOverlap: Number.isFinite(settings.maxOverlap) ? settings.maxOverlap : null,
      overlapExcludesFixed: true,
      usageCap: usageCap ?? null,
      fixed: [...fix],
      excluded: [...settings.exclude],
      candidatePool: settings.candidatePool?.length ? [...settings.candidatePool] : null,
      experimentalRules: [...activeRuleIds],
      noLowMode: Boolean(settings.noLowMode),
      noLowRules: [...(settings.noLowRuleIds || [])],
    },
    weights: modelName === "legacy" ? D.prediction.legacyWeights : D.prediction.weights,
    lines: combos.map(({ numbers, parts }) => ({ numbers: [...numbers], score: Number(parts.total.toFixed(8)) })),
    diagnostics: diagnostics ? {
      noPrizeRate: Number(diagnostics.noPrizeRate.toFixed(6)),
      noPrizeDraws: diagnostics.noPrizeDraws,
      tripleCoverage: diagnostics.tripleCoverage,
      tripleCoverageMax: diagnostics.tripleCoverageMax,
      expectedAnyPrize: Number(diagnostics.expectedAnyPrize.toFixed(3)),
      concentration: diagnostics.concentration.map((item) => ({ ...item })),
      hintOutlook: diagnostics.hintOutlook ? diagnostics.hintOutlook.rows.map((row) => ({
        case: row.key,
        chance: Number(row.p.toFixed(6)),
        fifth: Number(row.fifth.toFixed(4)),
        fourth: Number(row.fourth.toFixed(4)),
        noPrize: Number(row.noPrize.toFixed(4)),
      })) : null,
    } : null,
  };
  $("#generatorTitle").textContent = `${currentGeneration.targetRound}회 후보 생성`;
  $("#lockCard").hidden = false;
  $("#lockStatus").textContent = currentGeneration.dataCutoffRound < currentGeneration.targetRound - 1
    ? `직전 결과 미반영 · ${currentGeneration.dataCutoffRound}회까지의 자료로 ${currentGeneration.targetRound}회를 예측합니다.` : "";
  $("#lockBtn").disabled = false;
  $("#generationSaveCard").hidden = false;
  $("#generationSaveStatus").textContent = "";
}

/* ── 생성 번호 저장 / 텍스트 내보내기 ─── */
const SAVED_GENERATIONS_KEY = "lottoSavedGenerationsV1";
function loadSavedGenerations() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_GENERATIONS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveSavedGenerations(records) {
  localStorage.setItem(SAVED_GENERATIONS_KEY, JSON.stringify(records));
}
function generationSignature(record) {
  return [
    record.targetRound,
    record.model,
    record.seed,
    ...(record.lines || []).map((line) => line.numbers.join(",")),
  ].join("|");
}
function saveCurrentGeneration() {
  if (!currentGeneration) throw new Error("먼저 후보를 생성해 주세요.");
  const records = loadSavedGenerations();
  const signature = generationSignature(currentGeneration);
  const duplicate = records.find((record) => generationSignature(record) === signature);
  if (duplicate) return { duplicate: true, record: duplicate };
  const savedAt = new Date().toISOString();
  const record = JSON.parse(JSON.stringify({
    ...currentGeneration,
    id: `generation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt,
  }));
  records.unshift(record);
  saveSavedGenerations(records.slice(0, 50));
  recordHint(record);
  renderSavedGenerations();
  renderHintScore();
  return { duplicate: false, record };
}
function generationText(record) {
  const settings = record.settings || {};
  const filters = (settings.experimentalRules || []).map(ruleLabel);
  const conditions = [
    scenarioLabel(settings.scenario),
    settings.order === "random" ? "무작위 선택" : "점수 상위 선택",
    settings.noConsecutive ? "연속번호 제외" : "연속번호 허용",
    Number.isFinite(settings.maxOverlap)
      ? `조합 간 겹침 최대 ${settings.maxOverlap}개${settings.overlapExcludesFixed && settings.fixed?.length ? "(고정 번호 제외)" : ""}`
      : "조합 분산 제한 없음",
    settings.usageCap ? `번호 하나가 들어간 최대 장수 ${settings.usageCap}장` : "번호 사용 상한 없음",
    settings.fixed?.length ? `고정 번호 ${settings.fixed.join(", ")}` : "고정 번호 없음",
    settings.candidatePool?.length
      ? `후보 풀 ${settings.candidatePool.length}개 ${settings.candidatePool.join(", ")}`
      : settings.excluded?.length ? `제외 번호 ${settings.excluded.join(", ")}` : "제외 번호 없음",
    filters.length ? `실험 필터 ${filters.join(", ")}` : "실험 필터 없음",
    ...(settings.noLowMode ? [`1~10 제외 모드${settings.noLowRules?.length ? ` · 조건 ${describeNoLowRules(settings.noLowRules)}` : ""}`] : []),
  ];
  const generatedAt = new Date(record.generatedAt || record.savedAt || Date.now()).toLocaleString("ko-KR");
  const lines = (record.lines || []).map((line, index) =>
    `${String(index + 1).padStart(3, "0")}. ${line.numbers.map((number) => String(number).padStart(2, "0")).join(" ")}`
  );
  return [
    "로또 번호 생성 결과",
    `대상 회차: ${record.targetRound}회`,
    `생성 시각: ${generatedAt}`,
    `데이터 기준: ${record.dataCutoffRound}회까지`,
    `점수 모델: ${record.modelName || record.modelVersion || record.model}`,
    `재현 시드: ${record.seed}`,
    `생성 조합: ${lines.length}개`,
    `조건: ${conditions.join(" / ")}`,
    ...(record.diagnostics ? [
      `진단: 5등도 못 맞출 확률 ${(record.diagnostics.noPrizeRate * 100).toFixed(1)}% · ` +
      `5등 이상 기대 ${record.diagnostics.expectedAnyPrize.toFixed(2)}장 · ` +
      `커버 3개-조합 ${record.diagnostics.tripleCoverage}/${record.diagnostics.tripleCoverageMax}`,
    ] : []),
    "",
    ...lines,
    "",
    "※ 모든 단일 조합의 1등 확률은 1/8,145,060으로 동일합니다.",
    "※ 겹침 상한을 낮춰도 기대값은 같습니다. 낮아지는 것은 전부 꽝일 확률뿐입니다.",
  ].join("\n");
}
function downloadGenerationText(record) {
  if (!record?.lines?.length) throw new Error("내보낼 생성 번호가 없습니다.");
  const blob = new Blob(["\ufeff", generationText(record)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lotto-${record.targetRound}round-${record.lines.length}games-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
function renderSavedGenerations() {
  const records = loadSavedGenerations();
  const list = $("#savedGenerationList");
  if (!records.length) {
    list.innerHTML = `<div class="saved-empty">저장한 생성 결과가 없습니다.</div>`;
    return;
  }
  list.innerHTML = `<div class="saved-title">저장한 결과 ${records.length}개</div>` + records.map((record) => {
    const savedAt = new Date(record.savedAt || record.generatedAt).toLocaleString("ko-KR");
    return `<div class="saved-generation" data-id="${escapeHtml(record.id)}">` +
      `<div><b>${record.targetRound}회 · ${record.lines.length}조합</b>` +
      `<span>${escapeHtml(record.modelName || record.modelVersion || record.model)} · 시드 ${escapeHtml(record.seed)} · ${escapeHtml(savedAt)}</span></div>` +
      `<div class="saved-actions"><button class="ghost slim" data-buy-saved>구매 기록</button>` +
      `<button class="ghost slim" data-export-saved>TXT</button>` +
      `<button class="ghost slim danger" data-delete-saved>삭제</button></div></div>`;
  }).join("");
}

/* ── 선택형 실험 규칙 / 배제 위험 ─────── */
function selectedExperimentRuleIds() {
  return $$("#experimentRules input[data-rule]:checked").map((input) => input.dataset.rule);
}
function historicalCombinedPassRate(activeRuleIds) {
  if (!activeRuleIds.length) return { passed: D.draws.length - 1, total: D.draws.length - 1, rate: 100 };
  let passed = 0;
  for (let i = 1; i < D.draws.length; i++) {
    const checks = experimentalRuleChecks(numsOf(D.draws[i]), numsOf(D.draws[i - 1]));
    if (activeRuleIds.every((ruleId) => checks[ruleId])) passed++;
  }
  const total = D.draws.length - 1;
  return { passed, total, rate: total ? (passed / total) * 100 : 0 };
}
function renderExperimentRisk() {
  const activeRuleIds = selectedExperimentRuleIds();
  $("#experimentSummary").textContent = `${activeRuleIds.length}개 사용 · ${activeRuleIds.length ? "직접 선택" : "기본값 꺼짐"}`;
  if (!activeRuleIds.length) {
    $("#experimentRisk").innerHTML = "<b>현재 생존율 100%</b> · 실험 필터가 후보를 강제로 제외하지 않습니다.";
    return;
  }
  const risk = historicalCombinedPassRate(activeRuleIds);
  const excluded = risk.total - risk.passed;
  $("#experimentRisk").innerHTML =
    `<b>과거 당첨조합 생존율 ${risk.rate.toFixed(1)}%</b> · ${risk.total}회 중 ${excluded}회는 같은 조건에서 제외됩니다. ` +
    "이 수치는 미래 예측력이 아닙니다.";
}
function renderExperimentRules() {
  $("#experimentRules").className = "experiment-rules";
  $("#experimentRules").innerHTML = D.ruleAnalysis.rules.map((rule) =>
    `<div class="experiment-rule">` +
      `<input type="checkbox" id="rule-${rule.id}" data-rule="${rule.id}" />` +
      `<label for="rule-${rule.id}">${escapeHtml(rule.label)}<small>${escapeHtml(rule.description)}</small></label>` +
      `<div class="rates">당첨 ${rule.historicalPassRate}%<br>후보 ${rule.candidatePassRate}%</div>` +
    `</div>`
  ).join("");
  $$("#experimentRules input[data-rule]").forEach((input) => input.addEventListener("change", renderExperimentRisk));
  renderExperimentRisk();
}
function renderRuleRisk() {
  const rows = D.ruleAnalysis.rules.map((rule) => {
    const exclusion = 100 - rule.historicalPassRate;
    const riskClass = exclusion < 2 ? "risk-low" : exclusion < 10 ? "risk-mid" : "risk-high";
    return `<tr><td>${escapeHtml(rule.label)}</td><td>${rule.historicalPassRate}%</td>` +
      `<td>${rule.candidatePassRate}%</td><td class="${riskClass}">${exclusion.toFixed(1)}%</td></tr>`;
  }).join("");
  $("#ruleRiskTable").innerHTML =
    `<table class="bt-table"><thead><tr><th>선택 규칙</th><th>과거 당첨 생존</th><th>무작위 후보 생존</th><th>당첨 배제</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>`;
  $("#ruleRiskNote").innerHTML =
    `<b>6개 규칙 동시 적용 시</b> 과거 당첨 생존 ${D.ruleAnalysis.combinedHistoricalPassRate}% · ` +
    `무작위 후보 생존 약 ${D.ruleAnalysis.combinedCandidatePassRate}% ` +
    `(보유 데이터 ${D.ruleAnalysis.historicalRounds}, 후보 표본 ${D.ruleAnalysis.candidateSampleSize.toLocaleString()}개).<br>${D.ruleAnalysis.warning}`;
}

/* ── 모델 검증 ────────────────────────── */
function renderBacktest() {
  const validation = D.validation;
  const rows = validation.variants.map((item) =>
    `<tr><td>${item.label}${item.baseline ? " (이론)" : ""}</td><td>${item.averagePercentile}%</td><td>${item.medianPercentile}%</td></tr>`
  ).join("");
  $("#btTable").innerHTML = `<table class="bt-table"><thead><tr><th>모델</th><th>평균 백분위</th><th>중앙 백분위</th></tr></thead><tbody>${rows}</tbody></table>`;
  $("#btCompare").innerHTML =
    `<b>${validation.rounds} · ${validation.count}회 · 회차당 ${validation.sampleSize.toLocaleString()}개 표본</b><br>` +
    `단순 독립 무작위라면 ${validation.count}회 평균 백분위의 약 95% 범위는 ${validation.randomMean95Range[0]}~${validation.randomMean95Range[1]}%입니다. ` +
    `두 모델의 평균은 이 범위 안에 있습니다.<br>두 모델의 Top 100,000 진입: ${validation.top100kHits}회.<br>${validation.currentModelStatus}`;
  const weights = D.prediction.weights;
  const labels = Object.fromEntries(D.prediction.featureGroups.map((group) => [group.key, group.label]));
  const weightRows = Object.entries(weights)
    .map(([key, value]) => `<tr><td>${labels[key] || key}</td><td>× ${value}</td></tr>`)
    .join("");
  $("#btStability").innerHTML =
    `<table class="bt-table"><tbody>${weightRows}<tr><td>희귀 홀짝 연속</td><td>− ${D.prediction.rareAfterRarePenalty}</td></tr></tbody></table>` +
    `<p class="muted" style="margin-top:10px">활성 조건부 목표 ${D.prediction.activeConditionalTargets}개 · 최근 ${D.prediction.recentWindow}회 기준. 각 규칙군을 0~1로 정규화한 뒤 가중 합산합니다.</p>`;
  renderRuleRisk();
  renderFullBacktest();
}
function renderFullBacktest() {
  const full = D.fullBacktest;
  $("#btFullCard").hidden = !full;
  if (!full) return;
  const pct = (v) => Number(v).toFixed(1);
  const cell = (s) => `${pct(s.averagePercentile)}% <span class="muted" style="font-size:inherit">/ ${pct(s.medianPercentile)}%</span>`;
  const range = (s) => `${pct(s.random95[0])}~${pct(s.random95[1])}%`;
  const hits = (s) => `${s.top100kHits}회 <span class="muted" style="font-size:inherit">(무작위 ${s.top100kExpected})</span>`;
  $("#btFullIntro").textContent =
    `검증 회차 ${full.rounds}(${full.models[0].count.toLocaleString()}회) · 회차당 ${full.sampleSize.toLocaleString()}개 표본. ${full.excluded}.`;
  $("#btFullTable").innerHTML =
    `<table class="bt-table"><thead><tr><th>모델</th><th>평균 / 중앙</th><th>무작위 95%</th><th>Top 100,000</th></tr></thead><tbody>` +
    full.models.map((m) => `<tr><td>${m.label}</td><td>${cell(m)}</td><td>${range(m)}</td><td>${hits(m)}</td></tr>`).join("") +
    `</tbody></table>`;
  $("#btFullSegments").innerHTML =
    `<table class="bt-table"><thead><tr><th>구간</th><th>v1 평균</th><th>v2 평균</th><th>무작위 95%</th></tr></thead><tbody>` +
    full.segments.map((g) =>
      `<tr><td>${g.label}</td><td>${pct(g.np_no_num.averagePercentile)}%</td><td>${pct(g.integrated_v2.averagePercentile)}%</td><td>${range(g.np_no_num)}</td></tr>`
    ).join("") + `</tbody></table>`;
  const inside = full.models.every((m) => m.averagePercentile >= m.random95[0] && m.averagePercentile <= m.random95[1]);
  $("#btFullNote").innerHTML =
    (inside
      ? `<b>두 모델 모두 무작위 범위 안입니다.</b> 전 회차 평균 백분위는 순수 무작위 기대치 50%와 구별되지 않습니다. `
      : `<b>무작위 범위를 벗어난 모델이 있습니다.</b> 표본 추정치이므로 재실행으로 확인이 필요합니다. `) +
    `v2 − v1 차이는 ${full.v2MinusV1 > 0 ? "+" : ""}${full.v2MinusV1}%p(t=${full.v2MinusV1T}), ` +
    `v2가 더 나았던 회차는 ${full.v2BetterRounds.toLocaleString()}/${full.models[1].count.toLocaleString()}회입니다. ` +
    `위 최근 30회 수치가 50%보다 낮아 보이는 것은 표본이 작아 생기는 흔들림입니다.`;
}

/* ── 인사이트 ─────────────────────────── */
function renderInsights() {
  const labelMap = { good: "검증된 신호", warn: "한계 / 주의", info: "참고" };
  $("#insightCards").innerHTML = D.insights
    .map((it) => `<div class="card insight ${it.tone}"><span class="badge">${labelMap[it.tone] || "참고"}</span><h3>${it.title}</h3><p>${it.body}</p></div>`)
    .join("");
}

/* ── 예측 원장 ────────────────────────── */
const LEDGER_KEY = "lottoPredictionLedgerV1";
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}
async function sha256Hex(value) {
  if (!window.crypto?.subtle) throw new Error("SHA-256 잠금은 HTTPS 또는 localhost에서 사용할 수 있습니다.");
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(value)));
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function loadLedger() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LEDGER_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveLedger(records) {
  localStorage.setItem(LEDGER_KEY, JSON.stringify(records));
}
function lineGrade(numbers, draw) {
  const winning = new Set(numsOf(draw));
  const matches = numbers.filter((number) => winning.has(number)).length;
  const bonusMatched = numbers.includes(bonusOf(draw));
  let grade = null;
  if (matches === 6) grade = 1;
  else if (matches === 5 && bonusMatched) grade = 2;
  else if (matches === 5) grade = 3;
  else if (matches === 4) grade = 4;
  else if (matches === 3) grade = 5;
  return { matches, bonusMatched, grade, label: grade ? `${grade}등` : "미당첨" };
}
function ledgerOutcome(record) {
  const draw = D.draws.find((row) => row[0] === record.targetRound);
  if (!draw) return { draw: null, results: [], best: null };
  const results = record.lines.map((line) => lineGrade(line.numbers, draw));
  const winning = results.filter((result) => result.grade);
  const best = winning.length ? Math.min(...winning.map((result) => result.grade)) : null;
  return { draw, results, best };
}
function ruleLabel(ruleId) {
  return D.ruleAnalysis.rules.find((rule) => rule.id === ruleId)?.label || ruleId;
}
function scenarioLabel(scenarioName) {
  if (scenarioName === "all") return "전체 시나리오";
  return D.prediction.scenarios.find((scenario) => scenario.name === scenarioName)?.description || scenarioName;
}
/* ── 힌트 적중률 ───────────────────────
   포함·제외 번호와 실험 필터가 무작위로 고른 것보다 잘 맞는지 잰다.
   힌트를 무작위로 고르면 기대 당첨금은 힌트가 없을 때와 같다. 힌트가 도움이 되려면
   적중률이 무작위 기준(포함 6/45, 제외 39/45, 필터는 전체 조합 통과율)보다 높아야 한다.
   판매 마감(추첨일 20시) 전에 생성한 기록만 센다. 사후 입력은 실력 측정을 오염시킨다. */
const HINT_LOG_KEY = "lottoHintLogV1";
const HINT_MIN_ROUNDS = 20;
function loadHintLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HINT_LOG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function hintOf(record) {
  const settings = record.settings || {};
  return {
    targetRound: record.targetRound,
    generatedAt: record.generatedAt || record.lockedAt || record.savedAt,
    fixed: [...(settings.fixed || [])].sort((a, b) => a - b),
    excluded: [...(settings.excluded || [])].sort((a, b) => a - b),
    rules: [...(settings.experimentalRules || [])].sort(),
    pool: [...(settings.candidatePool || [])].sort((a, b) => a - b),
  };
}
const hintKey = (hint) => [hint.targetRound, hint.fixed.join(","), hint.excluded.join(","), hint.rules.join(",")].join("|");
const hasHint = (hint) => hint.fixed.length || hint.excluded.length || hint.rules.length;
/* 저장 목록은 50개까지만 남으므로 힌트는 따로 쌓는다. */
function recordHint(record) {
  const hint = hintOf(record);
  if (!hasHint(hint)) return;
  const log = loadHintLog();
  const key = hintKey(hint);
  const existing = log.find((item) => hintKey(item) === key);
  if (existing) {
    if (String(hint.generatedAt) < String(existing.generatedAt)) existing.generatedAt = hint.generatedAt;
  } else {
    log.push(hint);
  }
  try { localStorage.setItem(HINT_LOG_KEY, JSON.stringify(log)); } catch { /* 저장 실패는 채점에 영향 없음 */ }
}
const filterPassCache = new Map();
function randomFilterPassRate(rules, previousNumbers) {
  const key = rules.join(",") + "|" + previousNumbers.join(",");
  if (filterPassCache.has(key)) return filterPassCache.get(key);
  const rng = createSeededRandom(key);
  const all = Array.from({ length: 45 }, (_, i) => i + 1);
  const trials = 40000;
  let passed = 0;
  for (let i = 0; i < trials; i++) {
    const checks = experimentalRuleChecks(sample(all, 6, rng).sort((a, b) => a - b), previousNumbers);
    if (rules.every((rule) => checks[rule])) passed++;
  }
  filterPassCache.set(key, passed / trials);
  return passed / trials;
}
function hintScorecard() {
  const byKey = new Map();
  for (const hint of [...loadHintLog(), ...loadLedger().map(hintOf), ...loadSavedGenerations().map(hintOf)]) {
    if (!hasHint(hint)) continue;
    const key = hintKey(hint);
    const prev = byKey.get(key);
    if (!prev || String(hint.generatedAt) < String(prev.generatedAt)) byKey.set(key, hint);
  }
  const drawByRound = new Map(D.draws.map((row) => [row[0], row]));
  /* 한 회차에 여러 세트를 저장해도 같은 번호·같은 필터는 한 번만 센다.
     같은 사건을 두 번 세면 표본이 부풀어 z가 과장된다. */
  const byRound = new Map();
  let late = 0, pending = 0;
  for (const hint of byKey.values()) {
    const draw = drawByRound.get(hint.targetRound);
    if (!draw) { pending++; continue; }
    if (!hint.generatedAt || new Date(hint.generatedAt) >= new Date(`${draw[1]}T20:00:00+09:00`)) { late++; continue; }
    const merged = byRound.get(hint.targetRound) || { targetRound: hint.targetRound, fixed: new Set(), excluded: new Set(), ruleSets: new Map(), pools: new Map() };
    if (hint.pool?.length) merged.pools.set(hint.pool.join(","), hint.pool);
    hint.fixed.forEach((n) => merged.fixed.add(n));
    hint.excluded.forEach((n) => merged.excluded.add(n));
    if (hint.rules.length) merged.ruleSets.set(hint.rules.join(","), hint.rules);
    byRound.set(hint.targetRound, merged);
  }
  const rows = [];
  for (const merged of byRound.values()) {
    const draw = drawByRound.get(merged.targetRound);
    const ruleSets = [...merged.ruleSets.values()];
    const hint = {
      targetRound: merged.targetRound,
      fixed: [...merged.fixed].sort((a, b) => a - b),
      excluded: [...merged.excluded].sort((a, b) => a - b),
      rules: ruleSets.length ? ruleSets.reduce((widest, rules) => (rules.length > widest.length ? rules : widest)) : [],
      pools: [...merged.pools.values()],
    };
    const winning = new Set(numsOf(draw));
    const row = { hint, draw };
    /* 같은 회차 안에서 번호들은 독립이 아니므로 초기하분포로 기대값·분산을 잡는다. */
    const hyper = (m) => ({ mean: m * 6 / 45, variance: m * (6 / 45) * (39 / 45) * (45 - m) / 44 });
    if (hint.fixed.length) {
      const { mean, variance } = hyper(hint.fixed.length);
      row.fixed = { n: hint.fixed.length, hits: hint.fixed.filter((n) => winning.has(n)).length, mean, variance };
    }
    if (hint.excluded.length) {
      const { mean, variance } = hyper(hint.excluded.length);
      const misses = hint.excluded.filter((n) => winning.has(n)).length;
      row.excluded = { n: hint.excluded.length, correct: hint.excluded.length - misses, misses, mean: hint.excluded.length - mean, variance };
    }
    if (hint.rules.length) {
      const previous = drawByRound.get(hint.targetRound - 1);
      const previousNumbers = previous ? numsOf(previous) : [];
      const checks = experimentalRuleChecks(numsOf(draw), previousNumbers);
      const p = randomFilterPassRate(hint.rules, previousNumbers);
      row.filter = { passed: hint.rules.every((rule) => checks[rule]), failedRules: hint.rules.filter((rule) => !checks[rule]), p };
    }
    rows.push(row);
  }
  rows.sort((a, b) => b.hint.targetRound - a.hint.targetRound);
  const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);
  const summarize = (items, observed, expected, variance, total) => {
    if (!items.length) return null;
    const obs = sum(items, observed), exp = sum(items, expected), varSum = sum(items, variance), n = sum(items, total);
    return { count: items.length, n, observed: obs, expected: exp, z: varSum > 0 ? (obs - exp) / Math.sqrt(varSum) : 0 };
  };
  const withFixed = rows.filter((row) => row.fixed);
  const withExcluded = rows.filter((row) => row.excluded);
  const withFilter = rows.filter((row) => row.filter);
  return {
    rows, late, pending,
    rounds: new Set(rows.map((row) => row.hint.targetRound)).size,
    fixed: summarize(withFixed, (r) => r.fixed.hits, (r) => r.fixed.mean, (r) => r.fixed.variance, (r) => r.fixed.n),
    excluded: summarize(withExcluded, (r) => r.excluded.correct, (r) => r.excluded.mean, (r) => r.excluded.variance, (r) => r.excluded.n),
    filter: summarize(withFilter, (r) => (r.filter.passed ? 1 : 0), (r) => r.filter.p, (r) => r.filter.p * (1 - r.filter.p), () => 1),
  };
}
function hintVerdict(summary, rounds) {
  if (!summary) return { cls: "", text: "기록 없음" };
  if (rounds < HINT_MIN_ROUNDS) return { cls: "", text: `표본 부족 (${rounds}/${HINT_MIN_ROUNDS}회)` };
  if (summary.z >= 2) return { cls: "good", text: `무작위보다 높음 (z=${summary.z.toFixed(2)})` };
  if (summary.z <= -2) return { cls: "bad", text: `무작위보다 낮음 (z=${summary.z.toFixed(2)})` };
  return { cls: "", text: `무작위와 구분 안 됨 (z=${summary.z.toFixed(2)})` };
}
function renderHintScore() {
  const box = $("#hintScore");
  if (!box) return;
  const score = hintScorecard();
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const tile = (title, summary, rate, base, unit) => {
    const roundsFor = score.rows.filter((row) => row[unit]).length;
    const verdict = hintVerdict(summary, roundsFor);
    const body = summary
      ? `<div class="big">${pct(rate(summary))}</div>` +
        `<div class="lbl">${title} · 무작위 기준 ${base(summary)}</div>` +
        `<div class="lbl">${summary.observed}/${summary.n} · 기대 ${summary.expected.toFixed(1)}</div>`
      : `<div class="big">–</div><div class="lbl">${title}</div>`;
    return `<div class="kpi hint-tile ${verdict.cls}">${body}<div class="hint-verdict">${escapeHtml(verdict.text)}</div></div>`;
  };
  const tiles =
    tile("포함 번호 적중", score.fixed, (s) => s.observed / s.n, () => "13.3%", "fixed") +
    tile("제외 번호 적중", score.excluded, (s) => s.observed / s.n, () => "86.7%", "excluded") +
    tile("필터 통과", score.filter, (s) => s.observed / s.n, (s) => pct(s.expected / s.n), "filter");
  const list = score.rows.slice(0, 12).map(({ hint, draw, fixed, excluded, filter }) => {
    const winning = new Set(numsOf(draw));
    const mark = (numbers, good) => numbers.map((n) => `<span class="hint-num ${good(n) ? "ok" : "ng"}">${n}</span>`).join("");
    const parts = [];
    if (fixed) parts.push(`포함 ${mark(hint.fixed, (n) => winning.has(n))} <small>${fixed.hits}/${fixed.n}</small>`);
    for (const pool of hint.pools || []) {
      const inside = pool.filter((n) => winning.has(n));
      parts.push(`후보 풀 ${pool.length}개 중 당첨 ${mark(inside, () => true) || "0개"} <small>${inside.length}개 · 무작위 기대 ${(pool.length * 6 / 45).toFixed(1)}개</small>`);
    }
    if (excluded) {
      /* 후보 풀이면 제외가 수십 개라 전부 나열하지 않고 틀린 것만 보인다. */
      parts.push(excluded.n > 12
        ? `제외 ${excluded.n}개 <small>${excluded.correct}/${excluded.n}</small>${excluded.misses ? ` 빗나감 ${mark(hint.excluded.filter((n) => winning.has(n)), () => false)}` : ""}`
        : `제외 ${mark(hint.excluded, (n) => !winning.has(n))} <small>${excluded.correct}/${excluded.n}</small>`);
    }
    if (filter) {
      parts.push(filter.passed
        ? `필터 ${hint.rules.length}개 <span class="hint-num ok">통과</span>`
        : `필터 <span class="hint-num ng">탈락</span> <small>${escapeHtml(filter.failedRules.map(ruleLabel).join(", "))}</small>`);
    }
    return `<div class="hint-row"><b>${hint.targetRound}회</b><span class="muted">${numsOf(draw).join(" ")}</span><div>${parts.join(" · ")}</div></div>`;
  }).join("");
  const notes = [];
  if (score.pending) notes.push(`추첨 대기 ${score.pending}건`);
  if (score.late) notes.push(`판매 마감 이후 생성 ${score.late}건은 제외`);
  box.innerHTML = `<div class="card hint-card">` +
    `<h3>힌트 적중률</h3>` +
    `<p class="muted">저장하거나 잠근 생성 결과의 포함·제외 번호와 실험 필터를 추첨 결과로 채점합니다. ` +
    `힌트를 무작위로 고르면 기대 당첨금은 힌트가 없을 때와 같습니다. 적중률이 무작위 기준보다 꾸준히 높을 때만 힌트가 기대값을 올립니다. ` +
    `<b>${HINT_MIN_ROUNDS}회 이상</b> 쌓이고 z가 2 이상이어야 '무작위보다 높음'으로 판정합니다. 판매 마감(추첨일 20시) 전에 생성한 기록만 셉니다.</p>` +
    `<div class="kpis diagnostic">${tiles}</div>` +
    (list ? `<div class="hint-list">${list}</div>` : `<p class="muted">아직 채점할 힌트 기록이 없습니다. 포함·제외 번호나 실험 필터를 넣어 생성한 뒤 <b>저장</b> 또는 <b>예측 잠금</b>을 누르면 다음 추첨 후 여기서 채점됩니다.</p>`) +
    (notes.length ? `<p class="muted"><small>${notes.join(" · ")}</small></p>` : "") +
    `</div>`;
}
/* 고정·제외(후보 풀 포함)와 실제 생성 장수를 맞춘 균등 비복원 추출.
   점수, 과거 당첨조합 제외, 패턴 필터와 줄 사이 분산은 생성기의 배치 효과에 포함한다. */
function matchedControl(record) {
  const { fixed, excluded } = record.settings;
  const blocked = new Set([...fixed, ...excluded]);
  const pool = Array.from({ length: 45 }, (_, i) => i + 1).filter(n => !blocked.has(n));
  const count = record.lines.length;
  if (count > choose(pool.length, 6 - fixed.length)) throw new Error("대조군의 가능한 조합 수를 초과했습니다.");
  const rng = createSeededRandom(`matched-v1|${record.targetRound}|${record.seed}|${fixed}|${excluded}`);
  const lines = new Map();
  while (lines.size < count) {
    const numbers = [...fixed, ...sample(pool, 6 - fixed.length, rng)].sort((a, b) => a - b);
    lines.set(numbers.join(","), { numbers });
  }
  return [...lines.values()];
}
function pairedRounds(records, draws) {
  const first = new Map();
  for (const record of records) {
    const time = Date.parse(record.lockedAt);
    if (!record.controlLines || !(time < salesCloseOf(record.targetRound)) || !(record.dataCutoffRound < record.targetRound)) continue;
    const prior = first.get(record.targetRound);
    if (!prior || time < Date.parse(prior.lockedAt)) first.set(record.targetRound, record);
  }
  const rows = [];
  for (const draw of draws) {
    const record = first.get(draw[0]);
    if (!record) continue;
    const won = lines => lines.some(line => lineGrade(line.numbers, draw).grade !== null);
    rows.push({ round: draw[0], generated: won(record.lines), control: won(record.controlLines) });
  }
  return rows;
}
function renderPairedRounds(records) {
  const rows = pairedRounds(records, D.draws);
  const both = rows.filter(r => r.generated && r.control).length;
  const gen = rows.filter(r => r.generated).length, ctrl = rows.filter(r => r.control).length;
  $("#pairedScore").innerHTML = `<h3>같은 고정수로 5등 이상이 나온 회차</h3><p>채점 ${rows.length}회 · 생성기 ${gen}회 · 무작위 대조군 ${ctrl}회</p>` +
    (rows.length ? `<p>생성기만 ${gen - both}회 · 대조군만 ${ctrl - both}회 · 양쪽 당첨 ${both}회 · 양쪽 미당첨 ${rows.length - gen - ctrl + both}회</p>` : "") +
    '<p class="muted">회차마다 마감 전에 대조군과 함께 처음 잠근 세트 한 건을 셉니다. 대조군은 고정수·제외수·장수를 맞추고 나머지 번호를 무작위로 뽑습니다. 고정수 자체의 적중률은 힌트 적중률에서 확인하세요.</p>';
}
function renderLedger() {
  renderHintScore();
  const records = loadLedger().sort((a, b) => String(b.lockedAt).localeCompare(String(a.lockedAt)));
  renderPairedRounds(records);
  const list = $("#ledgerList");
  if (!records.length) {
    list.innerHTML = `<div class="card empty-state">아직 잠근 예측이 없습니다.<br>번호 생성 화면에서 결과를 만든 뒤 <b>예측 잠금</b>을 눌러 기록하세요.</div>`;
    return;
  }
  list.innerHTML = records.map((record) => {
    const outcome = ledgerOutcome(record);
    const filters = (record.settings.experimentalRules || []).map(ruleLabel);
    const settings = [
      record.settings.order === "random" ? "무작위 선택" : record.modelName,
      scenarioLabel(record.settings.scenario),
      `시드 ${record.seed}`,
      `후보 ${Number(record.settings.generatedPoolSize).toLocaleString()}개`,
      Number.isFinite(record.settings.maxOverlap)
        ? `겹침 최대 ${record.settings.maxOverlap}개${record.settings.overlapExcludesFixed && record.settings.fixed?.length ? "(고정 제외)" : ""}`
        : "분산 제한 없음",
      ...(record.settings.candidatePool?.length ? [`후보 풀 ${record.settings.candidatePool.length}개`] : []),
      filters.length ? `실험: ${filters.join("·")}` : "실험 필터 없음",
      ...(record.settings.noLowMode ? [`1~10 제외${record.settings.noLowRules?.length ? `: ${describeNoLowRules(record.settings.noLowRules)}` : ""}`] : []),
    ];
    const lines = record.lines.map((line, index) => {
      const result = outcome.results[index];
      const resultHtml = result
        ? `<div class="result"><b>${result.label}</b> · ${result.matches}개 일치${result.bonusMatched ? " + 보너스" : ""}</div>`
        : `<div class="result">추첨 전</div>`;
      return `<div class="ledger-line">${ballsHtml(line.numbers, record.settings.fixed || [])}${resultHtml}</div>`;
    }).join("");
    const controlDetails = record.controlLines ? `<details><summary>같은 조건의 무작위 대조군 ${record.controlLines.length}줄</summary>` +
      record.controlLines.map(line => {
        const label = outcome.draw ? lineGrade(line.numbers, outcome.draw).label : "추첨 전";
        return `<div class="ledger-line">${ballsHtml(line.numbers, record.settings.fixed)}${label}</div>`;
      }).join("") + "</details>" : "";
    const state = outcome.draw
      ? `<span class="ledger-state scored">${outcome.best ? `최고 ${outcome.best}등` : "채점 완료"}</span>`
      : `<span class="ledger-state pending">추첨 대기</span>`;
    return `<article class="card ledger-entry">` +
      `<div class="ledger-entry-head"><div><h3>${record.targetRound}회 · ${record.lines.length}조합</h3>` +
      `<div class="time">잠금 ${escapeHtml(new Date(record.lockedAt).toLocaleString("ko-KR"))} · 데이터 ${record.dataCutoffRound}회까지</div></div>${state}</div>` +
      `<div class="ledger-entry-body"><div class="ledger-settings">${settings.map((item) => `<span class="meta-chip">${escapeHtml(item)}</span>`).join("")}</div>` +
      `${outcome.draw ? `<p class="muted">실제 ${record.targetRound}회 ${numsOf(outcome.draw).join(" · ")} + 보너스 ${bonusOf(outcome.draw)}</p>` : ""}` +
      `${controlDetails}${lines}<div class="receipt">SHA-256 ${escapeHtml(record.receipt)}</div></div></article>`;
  }).join("");
}
async function lockCurrentPrediction() {
  if (!currentGeneration) throw new Error("먼저 후보를 생성해 주세요.");
  if (upcomingRound() !== currentGeneration.targetRound) throw new Error("대상 회차 판매가 마감됐습니다. 새 회차 조합을 생성하세요.");
  const locked = { ...currentGeneration, controlLines: matchedControl(currentGeneration), lockedAt: new Date().toISOString() };
  const receipt = await sha256Hex(locked);
  const records = loadLedger();
  const existing = records.find(record => record.controlLines && record.generatedAt === locked.generatedAt &&
    record.targetRound === locked.targetRound && record.seed === locked.seed);
  if (existing) return { duplicate: true, receipt: existing.receipt };
  records.push({ ...locked, id: receipt.slice(0, 16), receipt });
  saveLedger(records);
  recordHint(locked);
  renderLedger();
  return { duplicate: false, receipt };
}
function exportLedger() {
  const records = loadLedger();
  if (!records.length) {
    $("#ledgerList").innerHTML = `<div class="card empty-state">내보낼 기록이 없습니다.</div>`;
    return;
  }
  const payload = {
    exportedAt: new Date().toISOString(),
    app: "LOTTO_TEST",
    records,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lotto-prediction-ledger-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/* ── 꿈 상징 실험 (상징 사전 v1, dream/dictionary_v1.md) ──
   꿈·사건 소재를 정해 둔 규칙(R0~R3)으로만 숫자로 바꾸고, 추첨 전에 잠근다.
   평가는 '상징 번호가 본번호로 나온 비율'을 무작위 6/45와 비교하는 것 하나다.
   대조군은 같은 장수의 무작위 조합이다. 사후 연상은 따로 적고 채점에 넣지 않는다.
   가족 날짜는 이 브라우저에만 저장한다(앱 데이터·저장소에 넣지 않음). */
const DREAM_KEY = "lottoDreamLogV1";
const DREAM_FAMILY_KEY = "lottoDreamFamilyV1";
const DREAM_DICT_VERSION = "v1";
const DREAM_MAX_SYMBOLS = 6;
const DREAM_MIN_SYMBOL_TRIALS = 180;
const DREAM_RULES = {
  R0: { label: "R0 본 숫자", order: 0, hint: "꿈에서 또렷하게 읽은 1~45 숫자 그대로" },
  R1: { label: "R1 개수", order: 1, hint: "꿈·사건에서 직접 센 개수" },
  R3: { label: "R3 기념일", order: 2, hint: "소재와 이어진 기념일의 월·일" },
  R2: { label: "R2 고정표", order: 3, hint: "고정표에 적힌 소재만" },
};
const DREAM_R2 = [
  ["네잎클로버", 4], ["사계절", 4], ["한 손 / 손가락", 5], ["별 모양(꼭짓점)", 5],
  ["곤충(다리)", 6], ["주사위", 6], ["무지개", 7], ["일주일·요일", 7], ["문어·거미", 8],
  ["야구팀", 9], ["축구팀", 11], ["12지 띠·12달·시계판", 12], ["하루 24시간", 24], ["한 달(30일)", 30],
];
const DREAM_R3 = [
  ["빼빼로 → 빼빼로데이 11/11", 11, 11], ["초콜릿 → 밸런타인데이 2/14", 2, 14],
  ["사탕 → 화이트데이 3/14", 3, 14], ["어린이·장난감 → 어린이날 5/5", 5, 5],
  ["카네이션·부모님 → 어버이날 5/8", 5, 8], ["트리·산타 → 크리스마스 12/25", 12, 25],
  ["태극기 → 삼일절 3/1", 3, 1], ["태극기 → 광복절 8/15", 8, 15],
];
const DREAM_FAMILY_SLOTS = [["A", "가족 생일 A"], ["B", "가족 생일 B"], ["C", "가족 생일 C"], ["W", "결혼기념일"]];
const DRAW_WEEK_MS = 7 * 24 * 3600 * 1000;
const FIRST_SALES_CLOSE = Date.UTC(2002, 11, 7, 11, 0); // 1회 추첨일 20:00 KST
/* 데이터 갱신과 무관하게, 지금 살 수 있는 회차(판매 마감 전인 가장 이른 회차). */
function upcomingRound(now = Date.now()) {
  let round = Math.floor((now - FIRST_SALES_CLOSE) / DRAW_WEEK_MS) + 1;
  if (now >= FIRST_SALES_CLOSE + (round - 1) * DRAW_WEEK_MS) round++;
  return Math.max(1, round);
}
const salesCloseOf = (round) => new Date(FIRST_SALES_CLOSE + (round - 1) * DRAW_WEEK_MS);
function loadDreamLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DREAM_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function saveDreamLog(records) { localStorage.setItem(DREAM_KEY, JSON.stringify(records)); }
function loadDreamFamily() {
  try { return JSON.parse(localStorage.getItem(DREAM_FAMILY_KEY) || "{}") || {}; } catch { return {}; }
}
function dreamAnniversaries() {
  const family = loadDreamFamily();
  const list = DREAM_R3.map(([label, m, d]) => ({ id: label, label, numbers: [...new Set([m, d])] }));
  for (const [key, label] of DREAM_FAMILY_SLOTS) {
    const m = Number(family[key]?.m), d = Number(family[key]?.d);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) list.push({ id: `family:${key}`, label: `${label} (${m}/${d})`, record: label, numbers: [...new Set([m, d])] });
  }
  return list;
}
/* 소재 목록 → 상징 번호. 또렷함 높은 순, 같으면 R0→R1→R3→R2, 같은 숫자는 한 번만, 최대 6개. */
function dreamSymbolSet(items) {
  const candidates = [];
  items.forEach((item, index) => {
    for (const number of item.numbers) {
      candidates.push({ number, clarity: item.clarity, order: DREAM_RULES[item.rule].order, index, label: item.label });
    }
  });
  candidates.sort((a, b) => b.clarity - a.clarity || a.order - b.order || a.index - b.index);
  const seen = new Set(), kept = [], dropped = [];
  for (const c of candidates) {
    if (seen.has(c.number)) continue;
    seen.add(c.number);
    (kept.length < DREAM_MAX_SYMBOLS ? kept : dropped).push(c.number);
  }
  return { symbols: kept, dropped };
}
function maxOverlapWith(lines, numbers) {
  const set = new Set(numbers);
  return lines.reduce((worst, line) => Math.max(worst, line.numbers.filter((n) => set.has(n)).length), 0);
}
/* 꿈 조합: 상징 번호를 조합마다 1~2개만 고정(돌아가며), 나머지는 상징이 아닌 번호에서 무작위.
   대조군: 1~45 완전 무작위. 둘 다 조합끼리 겹침 2개 이하를 우선 지킨다. */
function buildDreamLines(symbols, count, seed) {
  const rng = createSeededRandom(`${seed}|dream`);
  const all = Array.from({ length: 45 }, (_, i) => i + 1);
  const filler = all.filter((n) => !symbols.includes(n));
  const pick = (base, pool, lines) => {
    let best = null;
    for (let attempt = 0; attempt < 3000; attempt++) {
      const numbers = [...base, ...sample(pool, 6 - base.length, rng)].sort((a, b) => a - b);
      const overlap = maxOverlapWith(lines, numbers);
      if (!best || overlap < best.overlap) best = { numbers, overlap };
      if (overlap <= 2) break;
    }
    return best.numbers;
  };
  const dream = [];
  let pointer = 0;
  for (let i = 0; i < count; i++) {
    const size = symbols.length >= 2 && i % 2 === 0 ? 2 : 1;
    const fixed = [];
    for (let k = 0; k < size; k++) fixed.push(symbols[(pointer + k) % symbols.length]);
    pointer = (pointer + size) % symbols.length;
    dream.push({ numbers: pick(fixed, filler, dream), fixed: [...new Set(fixed)].sort((a, b) => a - b) });
  }
  const control = [];
  for (let i = 0; i < count; i++) control.push({ numbers: pick([], all, control) });
  return { dream, control };
}
function dreamOutcome(record) {
  const draw = D.draws.find((row) => row[0] === record.targetRound);
  if (!draw) return { draw: null };
  const winning = new Set(numsOf(draw));
  const late = new Date(record.lockedAt) >= salesCloseOf(record.targetRound);
  const grade = (lines) => lines.map((line) => lineGrade(line.numbers, draw));
  return {
    draw, late,
    symbolHits: record.symbols.filter((n) => winning.has(n)),
    dream: grade(record.dreamLines),
    control: grade(record.controlLines),
  };
}
function dreamScorecard() {
  const log = loadDreamLog();
  let pending = 0, late = 0;
  const rows = [];
  for (const record of log) {
    const outcome = dreamOutcome(record);
    if (!outcome.draw) { pending++; continue; }
    if (outcome.late) { late++; continue; }
    rows.push({ record, outcome });
  }
  const m = (r) => r.record.symbols.length;
  const n = rows.reduce((t, r) => t + m(r), 0);
  const hits = rows.reduce((t, r) => t + r.outcome.symbolHits.length, 0);
  const expected = n * 6 / 45;
  /* 한 회차 안의 상징 번호끼리는 초기하분포. */
  const variance = rows.reduce((t, r) => t + m(r) * (6 / 45) * (39 / 45) * (45 - m(r)) / 44, 0);
  const z = variance > 0 ? (hits - expected) / Math.sqrt(variance) : 0;
  const sumMatches = (key) => rows.reduce((t, r) => t + r.outcome[key].reduce((s, g) => s + g.matches, 0), 0);
  const prizes = (key) => rows.reduce((t, r) => t + r.outcome[key].filter((g) => g.grade).length, 0);
  const lines = (key) => rows.reduce((t, r) => t + r.outcome[key].length, 0);
  return {
    rows, pending, late, n, hits, expected, z,
    dream: { lines: lines("dream"), matches: sumMatches("dream"), prizes: prizes("dream") },
    control: { lines: lines("control"), matches: sumMatches("control"), prizes: prizes("control") },
  };
}
let dreamDraft = null;
function dreamItemsFromForm() {
  return $$("#dreamItems .dream-item").map((row) => {
    const rule = row.querySelector(".dream-rule").value;
    const label = row.querySelector(".dream-label").value.trim();
    const clarity = Number(row.querySelector(".dream-clarity").value);
    let numbers = [], source = "";
    if (rule === "R0" || rule === "R1") {
      const value = Number(row.querySelector(".dream-number").value);
      if (Number.isInteger(value) && value >= 1 && value <= 45) numbers = [value];
    } else if (rule === "R2") {
      const entry = DREAM_R2[Number(row.querySelector(".dream-pick").value)];
      if (entry) { numbers = [entry[1]]; source = entry[0]; }
    } else {
      const entry = dreamAnniversaries().find((a) => a.id === row.querySelector(".dream-pick").value);
      if (entry) { numbers = entry.numbers; source = entry.record || entry.label; }
    }
    return { label, rule, clarity, numbers, source };
  });
}
function dreamValueControl(rule) {
  if (rule === "R0" || rule === "R1") {
    return `<input type="number" class="dream-number" min="1" max="45" inputmode="numeric" placeholder="1~45" />`;
  }
  const options = rule === "R2"
    ? DREAM_R2.map(([label, n], i) => `<option value="${i}">${escapeHtml(label)} → ${n}</option>`)
    : dreamAnniversaries().map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.label)} → ${a.numbers.join(", ")}</option>`);
  return `<select class="dream-pick">${options.join("")}</select>`;
}
function addDreamItemRow() {
  const row = el("div", "dream-item",
    `<input type="text" class="dream-label" placeholder="소재 (예: 노른자 2개)" maxlength="40" />` +
    `<select class="dream-rule">${Object.entries(DREAM_RULES).map(([id, r]) => `<option value="${id}">${r.label}</option>`).join("")}</select>` +
    `<span class="dream-value">${dreamValueControl("R0")}</span>` +
    `<select class="dream-clarity" aria-label="또렷함"><option value="3">또렷함 3</option><option value="2" selected>또렷함 2</option><option value="1">또렷함 1</option></select>` +
    `<button class="ghost slim dream-remove" type="button" aria-label="소재 삭제">삭제</button>`);
  $("#dreamItems").appendChild(row);
}
function renderDreamSymbols() {
  const items = dreamItemsFromForm().filter((item) => item.numbers.length);
  const { symbols, dropped } = dreamSymbolSet(items);
  $("#dreamSymbols").innerHTML = symbols.length
    ? `<div class="dream-symbols"><span class="muted-inline">상징 번호 ${symbols.length}개</span>${ballsHtml([...symbols].sort((a, b) => a - b))}` +
      (dropped.length ? `<span class="muted-inline">6개 초과로 뺀 번호: ${dropped.join(", ")}</span>` : "") + `</div>`
    : `<p class="muted">소재를 넣으면 상징 번호가 여기에 나옵니다. 상징 번호가 0개인 주는 실험에서 빼고 무작위로만 삽니다.</p>`;
}
function renderDreamFamily() {
  const family = loadDreamFamily();
  const locked = loadDreamLog().length > 0;
  $("#dreamFamilyState").textContent = locked ? "고정됨" : `${DREAM_FAMILY_SLOTS.filter(([k]) => family[k]?.m && family[k]?.d).length}개 등록`;
  $("#dreamFamilyBody").innerHTML =
    `<p class="muted">이 브라우저에만 저장되고 앱 데이터나 저장소에는 올라가지 않습니다. ` +
    (locked ? "첫 기록을 잠근 뒤라 v1을 쓰는 동안 바꿀 수 없습니다." : "첫 기록을 잠그기 전까지만 고칠 수 있습니다.") + `</p>` +
    `<div class="controls">` + DREAM_FAMILY_SLOTS.map(([key, label]) =>
      `<label>${label}<span class="dream-date"><input type="number" data-family="${key}" data-part="m" min="1" max="12" placeholder="월" value="${escapeHtml(family[key]?.m ?? "")}" ${locked ? "disabled" : ""} />` +
      `<input type="number" data-family="${key}" data-part="d" min="1" max="31" placeholder="일" value="${escapeHtml(family[key]?.d ?? "")}" ${locked ? "disabled" : ""} /></span></label>`).join("") +
    `</div>`;
}
function renderDreamDraft() {
  const box = $("#dreamPreview");
  if (!dreamDraft) { box.innerHTML = ""; return; }
  const close = salesCloseOf(dreamDraft.targetRound);
  box.innerHTML =
    `<div class="dream-lines"><h4>꿈 조합 ${dreamDraft.dreamLines.length}장 <span class="muted-inline">상징 번호는 테두리 표시</span></h4>` +
    dreamDraft.dreamLines.map((line) => ballsHtml(line.numbers, line.fixed)).join("") + `</div>` +
    `<div class="dream-lines"><h4>대조군 ${dreamDraft.controlLines.length}장 <span class="muted-inline">완전 무작위</span></h4>` +
    dreamDraft.controlLines.map((line) => ballsHtml(line.numbers)).join("") + `</div>` +
    `<p class="muted">잠그면 원문·소재·상징 번호·두 묶음이 SHA-256 영수증과 함께 저장되고 고칠 수 없습니다. ` +
    `${dreamDraft.targetRound}회 판매 마감(${close.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" })}) 뒤에 잠근 기록은 채점에서 빠집니다.</p>` +
    `<button class="primary slim" id="dreamLockBtn">추첨 전 잠금</button> <span class="save-status" id="dreamLockStatus"></span>`;
}
function renderDreamScore() {
  const s = dreamScorecard();
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  let verdict;
  if (!s.n) verdict = "아직 채점된 기록 없음";
  else if (s.n < DREAM_MIN_SYMBOL_TRIALS) verdict = `표본 부족 (상징 번호 ${s.n}/${DREAM_MIN_SYMBOL_TRIALS}개)`;
  else if (s.z >= 2) verdict = `무작위보다 높음 (z=${s.z.toFixed(2)})`;
  else if (s.z <= -2) verdict = `무작위보다 낮음 (z=${s.z.toFixed(2)})`;
  else verdict = `무작위와 구분 안 됨 (z=${s.z.toFixed(2)})`;
  const notes = [];
  if (s.pending) notes.push(`추첨 대기 ${s.pending}건`);
  if (s.late) notes.push(`판매 마감 뒤 잠금 ${s.late}건 제외`);
  $("#dreamScore").innerHTML =
    `<div class="kpis diagnostic">` +
    `<div class="kpi"><div class="big">${s.n ? pct(s.hits / s.n) : "–"}</div><div class="lbl">상징 번호 적중률 · 무작위 13.3%</div><div class="lbl">${s.hits}/${s.n} · 기대 ${s.expected.toFixed(1)}</div><div class="hint-verdict">${escapeHtml(verdict)}</div></div>` +
    `<div class="kpi"><div class="big">${s.dream.lines ? (s.dream.matches / s.dream.lines).toFixed(2) : "–"}</div><div class="lbl">꿈 조합 장당 적중 · 무작위 0.80</div><div class="lbl">${s.dream.lines}장 · 5등 이상 ${s.dream.prizes}장</div></div>` +
    `<div class="kpi"><div class="big">${s.control.lines ? (s.control.matches / s.control.lines).toFixed(2) : "–"}</div><div class="lbl">대조군 장당 적중 · 무작위 0.80</div><div class="lbl">${s.control.lines}장 · 5등 이상 ${s.control.prizes}장</div></div>` +
    `</div>` +
    `<p class="muted"><small>판정은 상징 번호가 누적 ${DREAM_MIN_SYMBOL_TRIALS}개(주 5개면 약 36주) 쌓인 뒤 z로 합니다. 그 전의 적중은 근거로 쓰지 않습니다.` +
    (notes.length ? ` · ${notes.join(" · ")}` : "") + `</small></p>`;
}
function renderDreamLog() {
  const log = loadDreamLog().sort((a, b) => String(b.lockedAt).localeCompare(String(a.lockedAt)));
  $("#dreamLog").innerHTML = log.map((record) => {
    const outcome = dreamOutcome(record);
    const winning = outcome.draw ? new Set(numsOf(outcome.draw)) : null;
    const symbols = [...record.symbols].sort((a, b) => a - b).map((n) =>
      `<span class="hint-num ${winning ? (winning.has(n) ? "ok" : "ng") : ""}">${n}</span>`).join("");
    const lineRows = (lines, results, fixedOf) => lines.map((line, i) =>
      `<div class="ledger-line">${ballsHtml(line.numbers, fixedOf(line))}<div class="result">${results ? `<b>${results[i].label}</b> · ${results[i].matches}개 일치` : "추첨 전"}</div></div>`).join("");
    const state = !outcome.draw ? `<span class="ledger-state pending">추첨 대기</span>`
      : outcome.late ? `<span class="ledger-state">마감 뒤 잠금 · 채점 제외</span>`
      : `<span class="ledger-state scored">상징 ${outcome.symbolHits.length}/${record.symbols.length} 적중</span>`;
    const items = record.items.map((item) =>
      `<span class="meta-chip">${escapeHtml(item.label || "(소재)")} · ${escapeHtml(DREAM_RULES[item.rule]?.label || item.rule)}${item.source ? ` ${escapeHtml(item.source)}` : ""} → ${item.numbers.join(", ")} · 또렷함 ${item.clarity}</span>`).join("");
    return `<details class="card ledger-entry dream-entry"><summary class="ledger-entry-head"><div><h3>${record.targetRound}회 · 상징 ${symbols}</h3>` +
      `<div class="time">잠금 ${escapeHtml(new Date(record.lockedAt).toLocaleString("ko-KR"))} · 사전 ${escapeHtml(record.dictVersion)}</div></div>${state}</summary>` +
      `<div class="ledger-entry-body">` +
      (record.text ? `<p class="dream-text">${escapeHtml(record.text)}</p>` : "") +
      `<div class="ledger-settings">${items}</div>` +
      (outcome.draw ? `<p class="muted">실제 ${record.targetRound}회 ${numsOf(outcome.draw).join(" · ")} + 보너스 ${bonusOf(outcome.draw)}</p>` : "") +
      `<h4>꿈 조합</h4>${lineRows(record.dreamLines, outcome.dream, (line) => line.fixed)}` +
      `<h4>대조군</h4>${lineRows(record.controlLines, outcome.control, () => [])}` +
      `<label class="grow">사후 연상 (채점 제외)<textarea class="dream-posthoc" data-receipt="${escapeHtml(record.receipt)}" rows="2" placeholder="결과를 보고 떠오른 연결은 여기에만 적습니다.">${escapeHtml(record.postHoc || "")}</textarea></label>` +
      `<div class="receipt">SHA-256 ${escapeHtml(record.receipt)}</div></div></details>`;
  }).join("");
}
function renderDream() {
  $("#dreamRound").textContent = `${upcomingRound()}회`;
  renderDreamFamily();
  renderDreamSymbols();
  renderDreamDraft();
  renderDreamScore();
  renderDreamLog();
}
function bindDream() {
  if (!$("#dreamCard")) return;
  $("#dreamDictBody").innerHTML =
    `<p class="muted">소재를 숫자로 바꾸는 방법은 아래 넷뿐입니다. 숫자 붙이기(1·2→12), 뒤집기, 더하기·곱하기, 배수(11→33), ×10, 추첨일은 쓰지 않습니다. ` +
    `상징 번호는 최대 ${DREAM_MAX_SYMBOLS}개이고, 같은 숫자는 한 번만 셉니다. 넘치면 또렷함이 높은 소재부터, 같으면 R0→R1→R3→R2 순으로 남깁니다.</p>` +
    `<ul class="dream-rules">${Object.values(DREAM_RULES).map((r) => `<li><b>${r.label}</b> ${r.hint}</li>`).join("")}</ul>` +
    `<p class="muted"><b>고정표</b> ${DREAM_R2.map(([l, n]) => `${escapeHtml(l)} ${n}`).join(" · ")}</p>` +
    `<p class="muted"><b>기념일</b> ${DREAM_R3.map(([l]) => escapeHtml(l)).join(" · ")} · 가족 생일(그 가족이 꿈이나 사건에 직접 나올 때) · 결혼기념일(결혼식·웨딩드레스·결혼반지 장면)</p>`;
  addDreamItemRow();
  $("#dreamAddItem").addEventListener("click", () => { addDreamItemRow(); renderDreamSymbols(); });
  $("#dreamItems").addEventListener("click", (event) => {
    if (!event.target.closest(".dream-remove")) return;
    event.target.closest(".dream-item").remove();
    renderDreamSymbols();
  });
  $("#dreamItems").addEventListener("change", (event) => {
    if (event.target.classList.contains("dream-rule")) {
      event.target.closest(".dream-item").querySelector(".dream-value").innerHTML = dreamValueControl(event.target.value);
    }
    renderDreamSymbols();
  });
  $("#dreamItems").addEventListener("input", renderDreamSymbols);
  $("#dreamFamilyBody").addEventListener("change", (event) => {
    const input = event.target.closest("[data-family]");
    if (!input || loadDreamLog().length) return;
    const family = loadDreamFamily();
    family[input.dataset.family] = { ...(family[input.dataset.family] || {}), [input.dataset.part]: input.value ? Number(input.value) : "" };
    try { localStorage.setItem(DREAM_FAMILY_KEY, JSON.stringify(family)); } catch { /* 저장 실패 시 다음 입력에서 다시 시도 */ }
    renderDreamFamily();
    $$("#dreamItems .dream-item").forEach((row) => {
      if (row.querySelector(".dream-rule").value === "R3") row.querySelector(".dream-value").innerHTML = dreamValueControl("R3");
    });
    renderDreamSymbols();
  });
  $("#dreamGenBtn").addEventListener("click", () => {
    const errBox = $("#dreamError");
    errBox.hidden = true;
    try {
      const rawItems = dreamItemsFromForm();
      const bad = rawItems.filter((item) => !item.numbers.length);
      if (bad.length) throw new Error("숫자가 비었거나 1~45 밖인 소재가 있습니다. 고치거나 삭제해 주세요.");
      const items = rawItems.filter((item) => item.numbers.length);
      if (!items.length) throw new Error("상징 번호가 없습니다. 꿈이 없는 주는 실험에서 빼고 무작위로만 삽니다.");
      if (items.some((item) => !item.label)) throw new Error("모든 소재에 이름을 적어 주세요 (예: 노른자 2개).");
      const text = $("#dreamText").value.trim();
      if (!text) throw new Error("꿈·사건 원문을 먼저 적어 주세요. 원문이 있어야 사후에 덧붙인 해석과 구분됩니다.");
      const { symbols, dropped } = dreamSymbolSet(items);
      const targetRound = upcomingRound();
      const count = Number($("#dreamCount").value);
      const seed = `${targetRound}|${Date.now()}`;
      const { dream, control } = buildDreamLines(symbols, count, seed);
      dreamDraft = {
        kind: "dream", dictVersion: DREAM_DICT_VERSION, targetRound, dataCutoffRound: D.meta.lastRound,
        text, items, symbols, dropped, seed, dreamLines: dream, controlLines: control, createdAt: new Date().toISOString(),
      };
      renderDreamDraft();
    } catch (e) { errBox.textContent = e.message; errBox.hidden = false; }
  });
  $("#dreamPreview").addEventListener("click", async (event) => {
    if (!event.target.closest("#dreamLockBtn") || !dreamDraft) return;
    const status = $("#dreamLockStatus");
    try {
      if (upcomingRound() !== dreamDraft.targetRound) throw new Error("대상 회차의 판매가 마감됐습니다. 다시 만들어 주세요.");
      const locked = { ...dreamDraft, lockedAt: new Date().toISOString() };
      const receipt = await sha256Hex(locked);
      const log = loadDreamLog();
      log.push({ ...locked, receipt });
      saveDreamLog(log);
      dreamDraft = null;
      renderDream();
      showNotice("꿈 기록을 잠갔습니다", `${locked.targetRound}회 · 상징 번호 ${locked.symbols.join(", ")} · 영수증 ${receipt.slice(0, 12)}… 추첨 뒤 자동으로 채점됩니다.`);
    } catch (e) { status.textContent = e.message; }
  });
  $("#dreamLog").addEventListener("change", (event) => {
    const box = event.target.closest(".dream-posthoc");
    if (!box) return;
    const log = loadDreamLog();
    const record = log.find((r) => r.receipt === box.dataset.receipt);
    if (!record) return;
    record.postHoc = box.value.trim(); // 영수증 계산 대상이 아니다(잠근 뒤 추가하는 메모).
    saveDreamLog(log);
  });
  $("#dreamExportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: "LOTTO_TEST", dictVersion: DREAM_DICT_VERSION, records: loadDreamLog() }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lotto-dream-log-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });
  renderDream();
}

/* ── 구매 기록 ─────────────────────────
   실제로 산 번호를 회차별로 쌓고, 추첨 결과로 채점해 무작위 기대값과 나란히 본다.
   예측 원장(잠금·영수증)과 달리 사후 입력을 허용한다. 실력 측정이 아니라 지출·당첨 장부다.
   기대값은 모두 조합론으로 정확히 계산되며, 같은 회차 조합끼리는 독립이 아니라 z는 근사다. */
const PURCHASES_KEY = "lottoPurchasesV1";
const PRICE_PER_LINE = 1000;
const TOTAL_COMBOS = 8145060;
/* 등수별 조합 수: 1등 1, 2등 6, 3등 6×38, 4등 C(6,4)×C(39,2), 5등 C(6,3)×C(39,3) */
const GRADE_COMBOS = { 1: 1, 2: 6, 3: 228, 4: 11115, 5: 182780 };
const FIXED_PRIZE = { 4: 50000, 5: 5000 };
const ANY_PRIZE_P = Object.values(GRADE_COMBOS).reduce((sum, value) => sum + value, 0) / TOTAL_COMBOS;
/* 한 장의 일치 개수는 초기하분포: 평균 6×6/45, 분산 6·(6/45)·(39/45)·(39/44) */
const MATCH_MEAN = 0.8;
const MATCH_VAR = 6 * (6 / 45) * (39 / 45) * (39 / 44);
/* 연속 번호가 하나도 없는 조합은 C(40,6)개 */
const CONSEC_P = 1 - 3838380 / TOTAL_COMBOS;
const PURCHASE_MODES = { app: "앱 생성", auto: "자동", manual: "수동", semi: "반자동", other: "기타" };
const POPULARITY_WINDOW = 500;

function loadPurchases() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PURCHASES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function savePurchases(records) {
  localStorage.setItem(PURCHASES_KEY, JSON.stringify(records));
}
function purchaseSignature(record) {
  return [record.round, ...record.lines.map((line) => line.numbers.join(",")).sort()].join("|");
}

/* 복권 QR: ...?v=1247q060719212944q071021243644...
   회차 4자리 뒤에 게임마다 글자 1개 + 두 자리 번호 6개가 붙는다. 글자는 자동·수동을
   믿을 만하게 구분하지 않아(온라인 수동 구매도 q로 나온 사례가 있다) 원문만 보관한다. */
function parseQrPayload(text) {
  const tickets = [];
  for (const match of String(text).matchAll(/[?&]v=(\d{4})((?:[a-z]\d{12})+)/gi)) {
    const round = parseInt(match[1], 10);
    const lines = Array.from(match[2].matchAll(/([a-z])(\d{12})/gi), ([, type, digits]) => ({
      numbers: Array.from({ length: 6 }, (_, i) => parseInt(digits.slice(i * 2, i * 2 + 2), 10)),
      qrType: type.toLowerCase(),
    }));
    tickets.push({ round, lines });
  }
  return tickets;
}
function validLine(numbers) {
  return numbers.length === 6 && new Set(numbers).size === 6 && numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 45);
}
/* QR 링크가 있으면 그것을, 없으면 한 줄에 번호 6개씩(앱 TXT의 '001.' 머리말 허용) 읽는다. */
function parsePurchaseText(text) {
  const tickets = parseQrPayload(text);
  if (tickets.length) {
    const rounds = [...new Set(tickets.map((ticket) => ticket.round))];
    if (rounds.length > 1) throw new Error(`QR 회차가 섞여 있습니다(${rounds.join(", ")}회). 회차별로 따로 추가해 주세요.`);
    const lines = tickets.flatMap((ticket) => ticket.lines);
    const bad = lines.find((line) => !validLine(line.numbers));
    if (bad) throw new Error(`QR 번호를 읽지 못했습니다: ${bad.numbers.join(" ")}`);
    return { round: rounds[0], lines: lines.map((line) => ({ ...line, numbers: [...line.numbers].sort((a, b) => a - b) })), source: "qr" };
  }
  const lines = [];
  String(text).split(/\r?\n/).forEach((raw, index) => {
    const body = raw.replace(/^\s*\d{1,3}\s*[.)]\s+/, "");
    const numbers = (body.match(/\d+/g) || []).map(Number);
    if (!numbers.length) return;
    if (!validLine(numbers)) throw new Error(`${index + 1}번째 줄은 1~45 사이 서로 다른 번호 6개가 아닙니다: "${raw.trim()}"`);
    lines.push({ numbers: numbers.sort((a, b) => a - b) });
  });
  return { round: null, lines, source: "text" };
}

function linePrize(grade, draw) {
  if (grade === 1) return Math.round(amtOf(draw) * 1e8);
  return FIXED_PRIZE[grade] ?? (grade ? null : 0);
}
/* 1등은 data.js의 1인당 금액(0.1억 단위 반올림), 2·3등은 금액이 없어 직접 입력을 받는다. */
function purchaseOutcome(record) {
  const draw = D.draws.find((row) => row[0] === record.round);
  if (!draw) return { draw: null, results: [], prize: 0, unknownPrize: false, best: null };
  const results = record.lines.map((line) => {
    const result = lineGrade(line.numbers, draw);
    return { ...result, prize: linePrize(result.grade, draw) };
  });
  const unknownPrize = results.some((result) => result.prize == null);
  const graded = results.filter((result) => result.grade);
  const best = graded.length ? Math.min(...graded.map((result) => result.grade)) : null;
  const override = Number.isFinite(record.prizeOverride) ? record.prizeOverride : null;
  const prize = override ?? results.reduce((sum, result) => sum + (result.prize || 0), 0);
  return { draw, results, prize, unknownPrize: unknownPrize && override == null, best, override };
}

function zLabel(z) {
  if (!Number.isFinite(z)) return "-";
  const text = `${z >= 0 ? "+" : ""}${z.toFixed(2)}`;
  return Math.abs(z) >= 1.96 ? `<b>${text}</b>` : text;
}
/* 카이제곱 상위 꼬리 확률(Wilson–Hilferty 근사). 자유도 44에서는 충분히 정확하다. */
function chiSquareP(chi, df) {
  const t = (Math.cbrt(chi / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  return 0.5 * erfc(t / Math.SQRT2);
}
function erfc(x) {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? y : 2 - y;
}
const won = (value) => `${Math.round(value).toLocaleString()}원`;
const low12Of = (numbers) => numbers.filter((n) => n <= 12).length;

/* 성적 묶음: 장수·평균 일치·5등 이상·회수율을 무작위 기대와 비교한다. */
function purchaseStats(entries) {
  const lines = entries.flatMap(({ record, outcome }) => outcome.results.map((result) => ({ result, record })));
  const n = lines.length;
  const spent = n * PRICE_PER_LINE;
  const prize = entries.reduce((sum, { outcome }) => sum + outcome.prize, 0);
  const gradeCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  lines.forEach(({ result }) => { if (result.grade) gradeCounts[result.grade]++; });
  const anyPrize = Object.values(gradeCounts).reduce((sum, value) => sum + value, 0);
  const meanMatches = n ? lines.reduce((sum, { result }) => sum + result.matches, 0) / n : 0;
  const expectedAny = n * ANY_PRIZE_P;
  return {
    rounds: new Set(entries.map(({ record }) => record.round)).size,
    n, spent, prize, gradeCounts, anyPrize, meanMatches, expectedAny,
    zMatches: n ? (meanMatches - MATCH_MEAN) / Math.sqrt(MATCH_VAR / n) : NaN,
    zAny: n ? (anyPrize - expectedAny) / Math.sqrt(n * ANY_PRIZE_P * (1 - ANY_PRIZE_P)) : NaN,
    unknownPrize: entries.some(({ outcome }) => outcome.unknownPrize),
  };
}

function renderPurchaseSummary(entries, pendingLines) {
  const box = $("#purchaseSummary");
  if (!entries.length) {
    box.innerHTML = pendingLines
      ? `<div class="card empty-state">추첨을 기다리는 구매 ${pendingLines}장이 있습니다. 추첨 결과가 반영되면 여기에 성적이 쌓입니다.</div>`
      : "";
    return;
  }
  const s = purchaseStats(entries);
  const fixedExpected = s.n * (FIXED_PRIZE[4] * GRADE_COMBOS[4] + FIXED_PRIZE[5] * GRADE_COMBOS[5]) / TOTAL_COMBOS;
  const fixedWon = s.gradeCounts[4] * FIXED_PRIZE[4] + s.gradeCounts[5] * FIXED_PRIZE[5];
  const kpi = (big, label) => `<div class="kpi"><div class="big">${big}</div><div class="lbl">${label}</div></div>`;
  const gradeRows = [1, 2, 3, 4, 5].map((grade) => {
    const expected = s.n * GRADE_COMBOS[grade] / TOTAL_COMBOS;
    const shown = expected >= 0.01 ? `${expected.toFixed(2)}장` : "0.01장 미만";
    return `<tr><td>${grade}등</td><td>${s.gradeCounts[grade]}장</td><td>${shown}</td><td>1/${Math.round(TOTAL_COMBOS / GRADE_COMBOS[grade]).toLocaleString()}</td></tr>`;
  }).join("");
  box.innerHTML =
    `<div class="kpis diagnostic">` +
    kpi(`${s.rounds}<small>회</small>`, `채점된 회차 · ${s.n.toLocaleString()}장`) +
    kpi(won(s.spent), "누적 지출") +
    kpi(won(s.prize), `누적 당첨금${s.unknownPrize ? " (2·3등 금액 미입력)" : ""}`) +
    kpi(`${(s.spent ? s.prize / s.spent * 100 : 0).toFixed(1)}<small>%</small>`, "회수율") +
    kpi(`${s.anyPrize}<small>장</small>`, `5등 이상 · 무작위 기대 ${s.expectedAny.toFixed(2)}장`) +
    `</div>` +
    `<div class="card"><h3>등수 분포와 무작위 기대</h3>` +
    `<div class="table-x"><table class="bt-table"><thead><tr><th>등수</th><th>내 결과</th><th>무작위 기대</th><th>한 장 확률</th></tr></thead><tbody>${gradeRows}</tbody></table></div>` +
    `<div class="callout">` +
    `한 장당 평균 일치 <b>${s.meanMatches.toFixed(3)}개</b>(무작위 기대 0.800개, z ${zLabel(s.zMatches)}) · ` +
    `5등 이상 z ${zLabel(s.zAny)}.<br>` +
    `4·5등 고정 당첨금만 보면 <b>${won(fixedWon)}</b>, 무작위 기대 ${won(fixedExpected)}(지출의 ${(fixedExpected / s.spent * 100).toFixed(1)}%)입니다. ` +
    `1~3등은 판매액에 따라 달라 기대값에서 뺐습니다. 로또 전체 환급률은 판매액의 약 50%입니다.` +
    `</div>` +
    `<p class="muted">|z|가 1.96 미만이면 무작위로 산 것과 구분되지 않습니다. 같은 회차 조합끼리는 같은 추첨을 공유해 z는 근사치입니다.</p></div>`;
}

function renderPurchaseModes(entries) {
  const box = $("#purchaseModes");
  if (!entries.length) { box.innerHTML = ""; return; }
  const groups = new Map();
  entries.forEach((entry) => {
    const key = entry.record.mode || "other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });
  const rows = [...groups.entries()].map(([mode, items]) => {
    const s = purchaseStats(items);
    return `<tr><td>${escapeHtml(PURCHASE_MODES[mode] || mode)}</td><td>${s.rounds}회 · ${s.n}장</td>` +
      `<td>${s.meanMatches.toFixed(3)} <span class="muted-inline">z ${zLabel(s.zMatches)}</span></td>` +
      `<td>${s.anyPrize} / ${s.expectedAny.toFixed(2)}</td>` +
      `<td>${(s.spent ? s.prize / s.spent * 100 : 0).toFixed(1)}%</td></tr>`;
  }).join("");
  box.innerHTML = `<div class="card"><h3>구매 방식별 비교</h3>` +
    `<div class="table-x"><table class="bt-table"><thead><tr><th>방식</th><th>표본</th><th>평균 일치(기대 0.800)</th><th>5등 이상 / 기대</th><th>회수율</th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `<p class="muted">방식마다 수백 장이 쌓이기 전에는 차이 대부분이 운입니다. 회수율은 한 번의 4등만으로도 크게 흔들립니다.</p></div>`;
}

/* 1등 인원은 번호를 고르는 사람들의 습관에 따라 달라진다. 확률은 같고 나눠 갖는 몫만 달라진다.
   최근 POPULARITY_WINDOW회 당첨조합의 1~12 개수별 평균 1등 인원을 데이터에서 매번 계산한다. */
function popularityTable() {
  const rows = D.draws.slice(-POPULARITY_WINDOW);
  const groups = Array.from({ length: 5 }, () => ({ draws: 0, winners: 0 }));
  rows.forEach((row) => {
    const group = groups[Math.min(low12Of(numsOf(row)), 4)];
    group.draws++;
    group.winners += winnersOf(row);
  });
  const overall = rows.reduce((sum, row) => sum + winnersOf(row), 0) / rows.length;
  return { groups: groups.map((g) => ({ ...g, mean: g.draws ? g.winners / g.draws : null })), overall, window: rows.length };
}

function renderPurchaseHabits(records) {
  const box = $("#purchaseHabits");
  const lines = records.flatMap((record) => record.lines.map((line) => line.numbers));
  if (!lines.length) { box.innerHTML = ""; return; }
  const n = lines.length;
  const freq = Array(46).fill(0);
  lines.forEach((numbers) => numbers.forEach((number) => freq[number]++));
  const expected = n * 6 / 45;
  const chi = freq.slice(1).reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
  const pChi = chiSquareP(chi, 44);
  const counts = freq.slice(1);
  const min = Math.min(...counts), max = Math.max(...counts, 1);
  let grid = "";
  for (let number = 1; number <= 45; number++) {
    const t = max === min ? 0.5 : (freq[number] - min) / (max - min);
    const fg = t > 0.55 ? "#fff" : "#0b2a6b";
    grid += `<div class="hm-cell static" style="background:${lerpHex("#dbe7ff", "#1d4ed8", t)};color:${fg}"><div class="n">${number}</div><div class="c">${freq[number]}</div></div>`;
  }
  const ranked = Array.from({ length: 45 }, (_, i) => i + 1).sort((a, b) => freq[b] - freq[a] || a - b);
  const never = ranked.filter((number) => freq[number] === 0);

  const avg = (fn) => lines.reduce((sum, numbers) => sum + fn(numbers), 0) / n;
  const consecShare = lines.filter((numbers) => numbers.some((number, i) => i && number - numbers[i - 1] === 1)).length / n;
  const shapeRows = [
    ["합계 평균", avg((ns) => ns.reduce((a, b) => a + b, 0)).toFixed(1), "138.0"],
    ["홀수 개수 평균", avg((ns) => ns.filter((x) => x % 2).length).toFixed(2), (6 * 23 / 45).toFixed(2)],
    ["1~12 개수 평균", avg(low12Of).toFixed(2), (6 * 12 / 45).toFixed(2)],
    ["연속 번호 포함", `${(consecShare * 100).toFixed(1)}%`, `${(CONSEC_P * 100).toFixed(1)}%`],
  ].map(([label, mine, random]) => `<tr><td>${label}</td><td>${mine}</td><td>${random}</td></tr>`).join("");

  /* 같은 회차에 산 조합끼리 겹친 번호 수. 무작위 두 장은 평균 0.8개 겹친다. */
  let pairs = 0, overlapSum = 0, overlapMax = 0;
  records.forEach((record) => {
    const sets = record.lines.map((line) => new Set(line.numbers));
    for (let i = 0; i < sets.length; i++) {
      for (let j = i + 1; j < sets.length; j++) {
        const overlap = [...sets[i]].filter((number) => sets[j].has(number)).length;
        pairs++; overlapSum += overlap; overlapMax = Math.max(overlapMax, overlap);
      }
    }
  });
  const lineCounts = new Map();
  lines.forEach((numbers) => { const key = numbers.join(","); lineCounts.set(key, (lineCounts.get(key) || 0) + 1); });
  const repeated = [...lineCounts.entries()].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]);

  const pop = popularityTable();
  const mine = Array(5).fill(0);
  lines.forEach((numbers) => mine[Math.min(low12Of(numbers), 4)]++);
  const myExpectedWinners = mine.reduce((sum, count, g) => sum + count * (pop.groups[g].mean ?? pop.overall), 0) / n;
  const popRows = pop.groups.map((g, i) =>
    `<tr><td>${i === 4 ? "4개 이상" : `${i}개`}</td><td>${g.draws}회</td><td>${g.mean == null ? "-" : `${g.mean.toFixed(1)}명`}</td><td>${mine[i]}장</td></tr>`
  ).join("");

  box.innerHTML = `<div class="card"><h3>내 번호 습관 <span class="muted-inline">채점 여부와 무관하게 전체 ${n.toLocaleString()}장</span></h3>` +
    `<div class="heatmap">${grid}</div>` +
    `<p class="muted">가장 많이 고른 번호 ${ranked.slice(0, 5).map((x) => `${x}(${freq[x]})`).join(", ")}` +
    `${never.length ? ` · 한 번도 안 고른 번호 ${never.length}개(${never.slice(0, 12).join(", ")}${never.length > 12 ? " …" : ""})` : ""}.<br>` +
    `번호별 기대 ${expected.toFixed(1)}회 대비 카이제곱 ${chi.toFixed(1)}(자유도 44), p=${pChi < 0.001 ? "<0.001" : pChi.toFixed(3)}. ` +
    `${pChi < 0.05 ? "번호 선택이 고르지 않습니다. 고정 번호나 좋아하는 번호가 있으면 당연히 이렇게 나옵니다." : "번호를 고르게 사용하고 있습니다."} ` +
    `편중 자체는 당첨 확률을 바꾸지 않지만, 같은 번호에 몰리면 '전부 꽝' 확률이 올라갑니다.</p>` +
    `<div class="table-x"><table class="bt-table"><thead><tr><th>모양</th><th>내 조합</th><th>무작위 기대</th></tr></thead><tbody>${shapeRows}</tbody></table></div>` +
    `<p class="muted">같은 회차 조합끼리 평균 <b>${pairs ? (overlapSum / pairs).toFixed(2) : "-"}개</b> 겹침(무작위 0.80개, 최대 ${overlapMax}개)` +
    `${repeated.length ? ` · 여러 회차에 반복 구매한 조합 ${repeated.length}개(최다 ${repeated[0][1]}회: ${repeated[0][0].replaceAll(",", " ")})` : ""}.</p>` +
    `<h3 style="margin-top:14px">당첨되면 몇 명과 나눌까</h3>` +
    `<div class="table-x"><table class="bt-table"><thead><tr><th>당첨조합의 1~12 개수</th><th>최근 ${pop.window}회</th><th>평균 1등 인원</th><th>내 조합</th></tr></thead><tbody>${popRows}</tbody></table></div>` +
    `<p class="muted">내 조합이 1등이 되면 평균 <b>${myExpectedWinners.toFixed(1)}명</b>과 나눌 것으로 추정됩니다(최근 ${pop.window}회 전체 평균 ${pop.overall.toFixed(1)}명). ` +
    `날짜·생일로 쓰이는 1~12가 많을수록 인원이 늘어나는 경향이 있지만 효과는 작고 통계적으로 경계선 수준입니다. ` +
    `당첨 확률은 어떤 조합이든 같고, 달라지는 것은 나눠 받는 몫뿐입니다.</p></div>`;
}

function renderPurchaseList(records) {
  const list = $("#purchaseList");
  if (!records.length) {
    list.innerHTML = `<div class="card empty-state">아직 구매 기록이 없습니다.<br>위에서 QR을 읽거나 번호를 붙여 넣어 추가하세요.</div>`;
    return;
  }
  list.innerHTML = records.map((record) => {
    const outcome = purchaseOutcome(record);
    const lines = record.lines.map((line, index) => {
      const result = outcome.results[index];
      const resultHtml = result
        ? `<div class="result"><b>${result.label}</b> · ${result.matches}개 일치${result.bonusMatched ? " + 보너스" : ""}${result.prize ? ` · ${won(result.prize)}` : ""}</div>`
        : `<div class="result">추첨 전</div>`;
      return `<div class="ledger-line">${ballsHtml(line.numbers)}${resultHtml}</div>`;
    }).join("");
    const state = outcome.draw
      ? `<span class="ledger-state scored">${outcome.best ? `최고 ${outcome.best}등` : "미당첨"}</span>`
      : `<span class="ledger-state pending">추첨 대기</span>`;
    const needsPrize = outcome.draw && outcome.results.some((result) => result.grade && result.grade <= 3);
    const prizeEditor = needsPrize
      ? `<div class="controls purchase-prize"><label class="grow">이 기록의 실제 당첨금 합계(원)` +
        `<input type="number" min="0" step="1" data-prize-input value="${outcome.override ?? ""}" placeholder="1~3등 금액은 직접 입력" /></label>` +
        `<button class="ghost slim" data-save-prize>저장</button></div>`
      : "";
    const chips = [
      PURCHASE_MODES[record.mode] || record.mode,
      `${record.lines.length}장 · ${won(record.lines.length * PRICE_PER_LINE)}`,
      record.source === "qr" ? "QR 입력" : record.source === "generation" ? "생성 결과에서" : "직접 입력",
      ...(record.note ? [record.note] : []),
    ];
    return `<article class="card ledger-entry" data-purchase-id="${escapeHtml(record.id)}">` +
      `<div class="ledger-entry-head"><div><h3>${record.round}회 · ${record.lines.length}장</h3>` +
      `<div class="time">추가 ${escapeHtml(new Date(record.addedAt).toLocaleString("ko-KR"))}${outcome.draw ? ` · 당첨금 ${won(outcome.prize)}${outcome.unknownPrize ? " + 미입력" : ""}` : ""}</div></div>${state}</div>` +
      `<div class="ledger-entry-body"><div class="ledger-settings">${chips.map((item) => `<span class="meta-chip">${escapeHtml(item)}</span>`).join("")}</div>` +
      `${outcome.draw ? `<p class="muted">실제 ${record.round}회 ${numsOf(outcome.draw).join(" · ")} + 보너스 ${bonusOf(outcome.draw)}</p>` : ""}` +
      `${lines}${prizeEditor}<div class="result-actions"><button class="ghost slim danger" data-delete-purchase>삭제</button></div></div></article>`;
  }).join("");
}

function renderPurchases() {
  const records = loadPurchases().sort((a, b) => b.round - a.round || String(b.addedAt).localeCompare(String(a.addedAt)));
  const entries = [];
  let pendingLines = 0;
  records.forEach((record) => {
    const outcome = purchaseOutcome(record);
    if (outcome.draw) entries.push({ record, outcome });
    else pendingLines += record.lines.length;
  });
  renderPurchaseSummary(entries, pendingLines);
  renderPurchaseModes(entries);
  renderPurchaseHabits(records);
  renderPurchaseList(records);
}

function setPurchaseStatus(message, isError = false) {
  const status = $("#purchaseStatus");
  status.classList.toggle("error", isError);
  status.textContent = message;
}
function addPurchaseFromForm() {
  const parsed = parsePurchaseText($("#purchaseText").value);
  if (!parsed.lines.length) throw new Error("추가할 번호가 없습니다.");
  const round = parsed.round ?? parseInt($("#purchaseRound").value, 10);
  if (!Number.isInteger(round) || round < 1 || round > upcomingRound()) {
    throw new Error(`회차는 1~${upcomingRound()}회 사이여야 합니다.`);
  }
  const source = parsed.source === "qr" ? "qr" : $("#purchaseText").dataset.source === "generation" ? "generation" : "text";
  const record = {
    schemaVersion: 1,
    id: `purchase-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    round,
    mode: $("#purchaseMode").value,
    source,
    note: $("#purchaseNote").value.trim(),
    addedAt: new Date().toISOString(),
    lines: parsed.lines,
    prizeOverride: null,
  };
  const records = loadPurchases();
  if (records.some((item) => purchaseSignature(item) === purchaseSignature(record))) {
    throw new Error(`${round}회에 같은 조합 묶음이 이미 기록되어 있습니다.`);
  }
  records.push(record);
  savePurchases(records);
  $("#purchaseText").value = "";
  delete $("#purchaseText").dataset.source;
  $("#purchaseNote").value = "";
  renderPurchases();
  return record;
}
function fillPurchaseFromGeneration(record) {
  if (!record?.lines?.length) throw new Error("불러올 생성 결과가 없습니다.");
  $("#purchaseText").value = record.lines.map((line) => line.numbers.join(" ")).join("\n");
  $("#purchaseText").dataset.source = "generation";
  $("#purchaseRound").value = record.targetRound;
  $("#purchaseMode").value = "app";
  setPurchaseStatus(`${record.targetRound}회 생성 결과 ${record.lines.length}조합을 불러왔습니다. 실제로 사지 않은 줄은 지운 뒤 추가하세요.`);
}

/* QR 인식은 브라우저 내장 BarcodeDetector를 쓴다(안드로이드 Chrome 등). 없으면 링크 붙여넣기로 안내한다. */
let qrStream = null;
function qrDetector() {
  return "BarcodeDetector" in window ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
}
function applyQrText(text) {
  const tickets = parseQrPayload(text);
  if (!tickets.length) throw new Error("로또 QR이 아닙니다. 용지 위쪽 QR을 비춰 주세요.");
  const current = $("#purchaseText").value.trim();
  $("#purchaseText").value = (current ? `${current}\n` : "") + text.trim();
  delete $("#purchaseText").dataset.source;
  const lines = tickets.reduce((sum, ticket) => sum + ticket.lines.length, 0);
  setPurchaseStatus(`QR 인식: ${tickets[0].round}회 ${lines}게임. 구매 방식을 확인하고 추가하세요.`);
}
function stopQrScan() {
  qrStream?.getTracks().forEach((track) => track.stop());
  qrStream = null;
  $("#qrVideo").hidden = true;
  $("#qrScanBtn").textContent = "카메라로 QR 읽기";
}
async function startQrScan() {
  const detector = qrDetector();
  if (!detector) throw new Error("이 브라우저는 QR 인식을 지원하지 않습니다. 휴대폰 기본 카메라로 QR을 비춘 뒤 나타나는 링크를 길게 눌러 복사해 아래 칸에 붙여 넣으세요.");
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("카메라는 HTTPS 또는 localhost에서만 열 수 있습니다.");
  qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  const video = $("#qrVideo");
  video.srcObject = qrStream;
  video.hidden = false;
  await video.play();
  $("#qrScanBtn").textContent = "카메라 닫기";
  setPurchaseStatus("QR을 화면 가운데에 맞춰 주세요.");
  const tick = async () => {
    if (!qrStream) return;
    try {
      const codes = await detector.detect(video);
      const hit = codes.find((code) => parseQrPayload(code.rawValue).length);
      if (hit) { stopQrScan(); applyQrText(hit.rawValue); return; }
    } catch { /* 프레임이 아직 준비되지 않았다 */ }
    setTimeout(tick, 250);
  };
  tick();
}
async function readQrImage(file) {
  const detector = qrDetector();
  if (!detector) throw new Error("이 브라우저는 사진 속 QR 인식을 지원하지 않습니다. QR 링크를 복사해 붙여 넣어 주세요.");
  const bitmap = await createImageBitmap(file);
  const codes = await detector.detect(bitmap);
  const hit = codes.find((code) => parseQrPayload(code.rawValue).length);
  if (!hit) throw new Error("사진에서 로또 QR을 찾지 못했습니다. QR이 크게 나오게 다시 찍어 주세요.");
  applyQrText(hit.rawValue);
}

function exportPurchases() {
  const records = loadPurchases();
  if (!records.length) throw new Error("내보낼 구매 기록이 없습니다.");
  const payload = { exportedAt: new Date().toISOString(), app: "LOTTO_TEST", kind: "purchases", schemaVersion: 1, records };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lotto-purchases-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return records.length;
}
/* 가져오기는 합치기다. id나 (회차+조합 묶음)이 같은 기록은 건너뛴다. */
async function importPurchases(file) {
  const payload = JSON.parse(await file.text());
  const incoming = Array.isArray(payload) ? payload : payload.records;
  if (!Array.isArray(incoming)) throw new Error("구매 기록 JSON이 아닙니다.");
  const records = loadPurchases();
  const ids = new Set(records.map((record) => record.id));
  const signatures = new Set(records.map(purchaseSignature));
  let added = 0, skipped = 0;
  incoming.forEach((record) => {
    const ok = record && Number.isInteger(record.round) && Array.isArray(record.lines) && record.lines.length &&
      record.lines.every((line) => validLine(line.numbers || []));
    if (!ok) throw new Error("형식이 맞지 않는 기록이 있습니다. 앱에서 내보낸 JSON인지 확인해 주세요.");
    if (ids.has(record.id) || signatures.has(purchaseSignature(record))) { skipped++; return; }
    records.push(record);
    ids.add(record.id);
    signatures.add(purchaseSignature(record));
    added++;
  });
  savePurchases(records);
  renderPurchases();
  return { added, skipped };
}

function bindPurchases() {
  $("#purchaseRound").value = upcomingRound();
  $("#purchaseRound").max = upcomingRound();
  $("#purchaseAddBtn").addEventListener("click", () => {
    try {
      const record = addPurchaseFromForm();
      setPurchaseStatus(`${record.round}회 ${record.lines.length}장을 추가했습니다.`);
    } catch (error) { setPurchaseStatus(error.message, true); }
  });
  $("#purchaseFromGenBtn").addEventListener("click", () => {
    try { fillPurchaseFromGeneration(currentGeneration); } catch (error) { setPurchaseStatus(error.message, true); }
  });
  $("#qrScanBtn").addEventListener("click", async () => {
    if (qrStream) { stopQrScan(); setPurchaseStatus(""); return; }
    try { await startQrScan(); } catch (error) { stopQrScan(); setPurchaseStatus(error.message, true); }
  });
  $("#qrImageInput").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try { await readQrImage(file); } catch (error) { setPurchaseStatus(error.message, true); }
  });
  $("#exportPurchasesBtn").addEventListener("click", () => {
    try { setPurchaseStatus(`구매 기록 ${exportPurchases()}건을 JSON으로 내보냈습니다.`); } catch (error) { setPurchaseStatus(error.message, true); }
  });
  $("#importPurchasesInput").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const { added, skipped } = await importPurchases(file);
      setPurchaseStatus(`${added}건을 가져왔습니다${skipped ? `(중복 ${skipped}건 건너뜀)` : ""}.`);
    } catch (error) { setPurchaseStatus(`가져오기 실패: ${error.message}`, true); }
  });
  $("#purchaseList").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const card = event.target.closest("[data-purchase-id]");
    if (!button || !card) return;
    const records = loadPurchases();
    const record = records.find((item) => item.id === card.dataset.purchaseId);
    if (!record) return;
    if (button.matches("[data-delete-purchase]") && window.confirm(`${record.round}회 구매 기록 ${record.lines.length}장을 삭제할까요?`)) {
      savePurchases(records.filter((item) => item.id !== record.id));
      renderPurchases();
    }
    if (button.matches("[data-save-prize]")) {
      const raw = card.querySelector("[data-prize-input]").value.trim();
      record.prizeOverride = raw === "" ? null : Math.max(0, Math.round(Number(raw)));
      savePurchases(records);
      renderPurchases();
    }
  });
  if (!qrDetector()) $("#qrHelp").hidden = false;
  renderPurchases();
}

/* ── 이벤트 바인딩 (추천/QP/조회) ─────── */
function bindActions() {
  renderExperimentRules();
  renderNoLowRules();
  $("#noticeClose")?.addEventListener("click", () => $("#noticeDialog").close());
  $("#noLowMode").addEventListener("change", renderNoLowRisk);
  $("#hintGuide")?.addEventListener("toggle", (event) => { if (event.target.open) renderHintGuide(); });
  const renderModelHelp = () => {
    const legacy = $("#genModel").value === "legacy";
    const help = legacy
      ? "<b>페어+주기 v1</b> · 기존 30회 검증 모델입니다. 번호쌍 14%와 출현주기 8%만 사용합니다."
      : "<b>전체 규칙 통합 v2</b> · 홀짝·번호대·끝수·합계·저/고번호·연속·AC·간격·첫 수·이월·이웃·조건부·개별 번호·페어·주기를 모두 사용합니다.";
    $("#modelHelp").innerHTML = $("#genOrder").value === "random"
      ? `${help}<br><b>무작위 선택</b> · 조건(고정·제외·필터·겹침)에 맞는 후보를 점수와 무관하게 무작위로 고릅니다. 점수는 참고로만 표시합니다.`
      : `${help}<br><b>점수 상위</b> · 조건에 맞는 후보를 점수가 높은 순서로 고릅니다. 검증상 점수 상위가 더 잘 맞지는 않았습니다.`;
  };
  $("#genModel").addEventListener("change", renderModelHelp);
  $("#genOrder").addEventListener("change", renderModelHelp);
  renderModelHelp();
  $("#genBtn").addEventListener("click", () => {
    const errBox = $("#genError");
    errBox.hidden = true;
    try {
      const fix = parseNumberList($("#genFix").value);
      const userExclude = parseNumberList($("#genExclude").value);
      /* 후보 풀은 '풀 밖 번호를 모두 제외'로 바꿔 넘긴다. 진단·조언·적중률 채점이 그대로 이어진다. */
      const pickedPool = parseNumberList($("#genCandidatePool").value);
      let candidatePool = null;
      let exclude = userExclude;
      if (pickedPool.length) {
        const poolSet = new Set([...pickedPool, ...fix]);
        if (userExclude.some((n) => poolSet.has(n))) throw new Error("후보 풀(또는 고정 번호)과 제외 번호가 겹칩니다.");
        if (poolSet.size < 8 || poolSet.size > 30) throw new Error(`후보 풀은 고정 번호를 포함해 8~30개여야 합니다(지금 ${poolSet.size}개).`);
        candidatePool = [...poolSet].sort((a, b) => a - b);
        exclude = Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !poolSet.has(n));
      }
      /* 1~10 제외 모드: 1~10을 제외 번호에 더한다. 진단·힌트 채점도 '10개 제외'로 그대로 이어진다. */
      const noLowMode = $("#noLowMode").checked;
      if (noLowMode) {
        if (fix.some((n) => n <= 10)) throw new Error("1~10 제외 모드에서는 고정 번호에 1~10을 쓸 수 없습니다.");
        if (candidatePool?.some((n) => n <= 10)) throw new Error("1~10 제외 모드에서는 후보 풀에 1~10을 넣을 수 없습니다.");
        exclude = [...new Set([...exclude, ...Array.from({ length: 10 }, (_, i) => i + 1)])].sort((a, b) => a - b);
      }
      const noLowRuleIds = selectedNoLowRuleIds();
      if (noLowMode && noLowRuleIds.length) {
        const feasibility = noLowFeasibility({ ruleIds: noLowRuleIds, fix, exclude, noConsec: $("#genNoConsec").checked });
        if (!feasibility.passed) throw new Error(noLowFeasibilityMessage(feasibility));
      }
      const poolSize = parseInt($("#genPool").value, 10);
      const modelName = $("#genModel").value;
      const settings = {
        count: Math.max(1, Math.min(200, parseInt($("#genCount").value, 10) || 6)),
        poolSize,
        scenarioName: $("#genScenario").value,
        modelName,
        noConsec: $("#genNoConsec").checked,
        maxOverlap: $("#genMaxOverlap").value === "none" ? null : parseInt($("#genMaxOverlap").value, 10),
        fix, exclude, userExclude, candidatePool,
        order: $("#genOrder").value,
        seed: $("#genSeed").value.trim(),
        activeRuleIds: selectedExperimentRuleIds(),
        noLowMode, noLowRuleIds,
      };
      const result = generateCombos(settings);
      renderCombos(result, settings);
      if (result.shortfall) {
        showNotice(`${result.shortfall.requested}개 중 ${result.shortfall.made}개만 만들었습니다`, result.shortfall.reason);
      }
    } catch (e) { errBox.textContent = e.message; errBox.hidden = false; }
  });
  $("#lockBtn").addEventListener("click", async () => {
    const button = $("#lockBtn");
    const status = $("#lockStatus");
    button.disabled = true;
    status.textContent = "잠그는 중…";
    try {
      const result = await lockCurrentPrediction();
      status.textContent = result.duplicate
        ? `이미 잠긴 예측입니다 · ${result.receipt.slice(0, 12)}…`
        : `저장 완료 · ${result.receipt.slice(0, 12)}…`;
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
  $("#exportLedgerBtn").addEventListener("click", exportLedger);
  $("#saveGenerationBtn").addEventListener("click", () => {
    const status = $("#generationSaveStatus");
    try {
      const result = saveCurrentGeneration();
      status.classList.remove("error");
      status.textContent = result.duplicate ? "이미 저장된 결과입니다." : "현재 생성 결과를 브라우저에 저장했습니다.";
    } catch (error) {
      status.classList.add("error");
      status.textContent = error.message;
    }
  });
  $("#exportGenerationTxtBtn").addEventListener("click", () => {
    const status = $("#generationSaveStatus");
    try {
      if (!currentGeneration) throw new Error("먼저 후보를 생성해 주세요.");
      downloadGenerationText(currentGeneration);
      status.classList.remove("error");
      status.textContent = "현재 생성 결과를 TXT 파일로 내보냈습니다.";
    } catch (error) {
      status.classList.add("error");
      status.textContent = error.message;
    }
  });
  $("#savedGenerationList").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const row = event.target.closest(".saved-generation");
    if (!button || !row) return;
    const records = loadSavedGenerations();
    const record = records.find((item) => item.id === row.dataset.id);
    if (!record) return;
    if (button.matches("[data-export-saved]")) {
      downloadGenerationText(record);
      return;
    }
    if (button.matches("[data-buy-saved]")) {
      fillPurchaseFromGeneration(record);
      $('.topnav button[data-tab="purchases"]').click();
      return;
    }
    if (button.matches("[data-delete-saved]") && window.confirm("이 저장 결과를 삭제할까요?")) {
      saveSavedGenerations(records.filter((item) => item.id !== record.id));
      renderSavedGenerations();
      $("#generationSaveStatus").textContent = "저장 결과를 삭제했습니다.";
    }
  });
  renderSavedGenerations();
  $("#qpBtn").addEventListener("click", () => {
    const pool = Array.from({ length: 45 }, (_, i) => i + 1);
    const nums = sample(pool, 6).sort((a, b) => a - b);
    $("#qpResult").innerHTML = `<div class="combo" style="margin-top:12px">${ballsHtml(nums, [], "lg")}<div class="tag">완전 무작위</div></div>`;
  });
  // 예시 회차를 하드코딩해 두면 데이터가 갱신될 때마다 낡는다.
  $("#lookupRound").placeholder = `예: ${D.meta.lastRound}`;
  $("#lookupBtn").addEventListener("click", () => {
    const r = parseInt($("#lookupRound").value, 10);
    const box = $("#lookupResult");
    const row = D.draws.find((d) => d[0] === r);
    if (!row) { box.innerHTML = `<p class="error">${D.meta.firstRound}~${D.meta.lastRound}회에서 ${r}회를 찾을 수 없습니다.</p>`; return; }
    box.innerHTML =
      `<div class="combo" style="margin-top:8px">${ballsHtml(numsOf(row), [], "lg")}<div class="ball lg bonus">+${bonusOf(row)}</div>` +
      `<div class="tag">${row[1]}<br>합계 <b>${numsOf(row).reduce((sum, number) => sum + number, 0)}</b></div></div>` +
      `<p class="muted">${r}회 · 1등 ${winnersOf(row)}명 · 1인당 ${amtOf(row)}억</p>`;
  });
}

/* ── 초기화 ───────────────────────────── */
function init() {
  $("#updated").textContent = `업데이트: ${D.meta.latest.date} · ${D.meta.latest.round}회`;
  $("#generatorTitle").textContent = `${upcomingRound()}회 후보 생성`;
  $("#genSeed").value = String(upcomingRound());
  D.prediction.scenarios.forEach((scenario) => {
    $("#genScenario").appendChild(new Option(scenario.description, scenario.name));
  });
  bindFilters();
  bindActions();
  bindPurchases();
  bindDream();
  renderNotes();
  renderDashboard();
  renderBacktest();
  renderLedger();
  renderInsights();
  $("#genBtn").click();
}

window.LOTTO_SCORING = {
  candidateFeatures,
  scoreParts,
  experimentalRuleChecks,
  NO_LOW_RULES,
  matchesNoLowRules,
  describeNoLowRules,
  noLowFeasibility,
  noLowCombinedShare,
  noLowHistory,
  createSeededRandom,
  generateCombos,
  matchedControl,
  pairedRounds,
  portfolioStats,
  portfolioDiagnostics,
  noPrizeDrawCount,
  historicalCombinedPassRate,
  lineGrade,
  sha256Hex,
  parsePurchaseText,
  purchaseOutcome,
  purchaseStats,
  upcomingRound,
  dreamSymbolSet,
  buildDreamLines,
  DREAM_R2,
  DREAM_R3,
};

if (typeof document !== "undefined") {
  if (window.LOTTO) init();
  else document.body.insertAdjacentHTML("afterbegin", "<p style='padding:20px'>데이터(data.js)를 불러오지 못했습니다.</p>");
}

if (typeof navigator !== "undefined" && "serviceWorker" in navigator && location.protocol !== "file:" && !location.search.includes("nosw")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
