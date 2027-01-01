const $ = s => document.querySelector(s), form = $("#form"), F = form.elements;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const inr = n => Math.round(n).toLocaleString("en-IN"), num = (n, d = 3) => n.toLocaleString("en-IN", { maximumFractionDigits: d });
const KEY = "forest-estimate", SUBDIV = { "रायगढ़": "रायगढ़", "खरसिया": "रायगढ़", "घरघोड़ा": "घरघोड़ा", "तमनार": "घरघोड़ा" };
const TEXT = ["title", "agency", "site", "comp", "comparea", "range", "subdiv", "division"], NUMS = ["area", "total", "p33", "p22", "p55", "density", "fence", "wage", "esc", "fy", "from", "ny"];
const thisFY = () => { const d = new Date(); return d.getFullYear() - (d.getMonth() < 3); };
// A new RDF, ANR or SMC estimate takes stump dressing from the count by girth class. The norm (60% or 10% of the area) stays the first choice, since the yearly limit is worked out from it.
const START = { rdf: { "1.3": { o: 1 } }, anr: { "0.3": { o: 1 } }, smc: { "1.10": { o: 1 } } };
const defaults = model => { const m = NORMS[model]; return { p33: 0, p22: 0, p55: 0, density: m.plants, wage: m.wage, esc: m.esc, from: 1, ny: Math.min(10, m.years.length), same: m.same, grid: { plot: 0, n: [], g: [] }, ov: structuredClone(START[model] || {}), extra: {} }; };
const blank = () => ({ model: "campa", area: 0, total: 0, fence: 0, fy: thisFY(), division: "रायगढ़", ...defaults("campa") });

let st = blank(), est;

// A file or saved copy may be damaged or hand-edited: keep only known fields of the right type.
function accept(o) {
  if (!o || typeof o !== "object" || !Object.hasOwn(NORMS, o.model)) throw new Error("bad");
  // Files saved when the unirrigated format still offered a borewell or pump: such an estimate is an irrigated plantation, with only what it had.
  if (o.model === "campa") {
    const water = NORMS.campa.years[0].flatMap((r, i) => r.hid ? ["0." + i] : []), has = id => o.ov?.[id]?.off === false;
    if (water.some(has)) o = { ...o, model: "campai", ov: { ...o.ov, ...Object.fromEntries(water.filter(id => !has(id)).map(id => [id, { off: true }])) } };
  }
  const s = { ...blank(), model: o.model, ...defaults(o.model), ov: {} };   // a file says itself what was chosen
  for (const k of NUMS) if (Number.isFinite(o[k]) && o[k] >= 0) s[k] = o[k];
  if (!s.area && NORMS[s.model].start) s.area = NORMS[s.model].start;   // nursery target left empty: the usual 1,00,000 plants
  for (const k of TEXT) if (typeof o[k] === "string") s[k] = o[k];
  s.ny = Math.min(Math.max(1, Math.trunc(s.ny)), NORMS[o.model].years.length); s.from = Math.min(Math.max(1, Math.trunc(s.from)), s.ny); if (typeof o.same === "boolean" && s.same !== undefined) s.same = o.same; s.fy = Math.trunc(s.fy);
  const list = x => Array.isArray(x) ? x.slice(0, 500) : [];
  if (o.grid) s.grid = { plot: o.grid.plot === 1 ? 1 : 0, g: list(o.grid.g).map(r => [0, 1, 2, 3].map(i => typeof r?.[i] === "string" ? r[i] : "")), n: list(o.grid.n).map(r => GIRTH.map((_, i) => Number.isFinite(r?.[i]) && r[i] >= 0 ? r[i] : null)) };
  for (const [id, v] of Object.entries(o.ov || {})) {
    if (!/^\d+\.x?\d+$/.test(id) || !v) continue;
    const w = {};
    for (const k of ["q", "r"]) if (Number.isFinite(v[k]) && v[k] >= 0) w[k] = v[k];
    if (typeof v.d === "string") w.d = v.d;
    if (typeof v.off === "boolean") w.off = v.off;
    const [y, i] = id.split("."), o = NORMS[s.model].years[y]?.[i]?.o;
    if (Number.isInteger(v.o) && v.o > 0 && v.o < (o?.length || 0)) w.o = v.o;
    s.ov[id] = w;
  }
  for (const [y, list] of Object.entries(o.extra || {})) if (/^\d+$/.test(y) && Array.isArray(list))
    s.extra[y] = list.filter(r => r && Number.isInteger(r.id)).map(r => newRow(r.id, r.md > 0));
  return s;
}
const newRow = (id, labour) => ({ id, c: "", d: "कार्य का विवरण लिखें", q: 1, by: "fix", u: "नग", per: 1, md: labour ? 1 : 0, rs: 0, rl: labour ? "मा.दि./नग" : "₹/नग" });

const twoSp = m => m.base === "हे." && !m.clump && /^[32]×[32] मी\.$/.test(m.spacing || "");   // hectare plantations at 3×3 or 2×2: plants counted per spacing
const planted = m => m.plants && !m.clump;          // RDF plants nothing, RDBF counts existing bamboo clumps
const areaName = m => m.parts ? "पौधा तैयारी का लक्ष्य" : m.base !== "हे." ? "सड़क की लंबाई" : planted(m) ? "रोपण रकबा" : "कार्य योग्य रकबा", siteName = m => m.parts ? "रोपणी" : planted(m) ? "रोपण स्थल" : "कूप / परिसर";
// Last column of the summary: cost per plant, or man-days per hectare where nothing is planted (as in Talika 3).
const unitName = m => planted(m) ? "प्रति पौधा (₹)" : `मा.दि. प्रति ${m.base}`, unitCost = (v, perHa) => planted(est.m) ? v / est.per : perHa / st.wage, unitDp = m => m.parts ? 4 : 2;
// Cost per hectare or kilometre in whole rupees, per nursery plant in paise.
const perDp = m => m.parts ? 2 : 0, per1 = n => n.toLocaleString("en-IN", { minimumFractionDigits: perDp(est.m), maximumFractionDigits: perDp(est.m) });

function fillForm() {
  const m = NORMS[st.model], km = m.base !== "हे.";
  F.from.innerHTML = F.ny.innerHTML = m.years.map((_, i) => `<option value="${i + 1}">${m.parts ? yearName(m, i) : YEAR_NAMES[i]}</option>`).join("");
  for (const k of [...TEXT, "model", "density", "wage", "esc", "fy", "from", "ny"]) F[k].value = st[k] ?? "";
  F.area.value = st.area || ""; F.p33.value = st.p33 || ""; F.p22.value = st.p22 || ""; F.p55.value = st.p55 || ""; F.fence.value = st.fence || ""; F.total.value = st.total || ""; F.same.checked = !!st.same;
  $("#totalWrap").hidden = !m.tot; $("#sameWrap").hidden = m.same === undefined || !!m.parts; $("#compWrap").hidden = $("#compareaWrap").hidden = !!m.parts;
  $("#areaLabel").textContent = areaName(m) + (m.parts ? " (नग)" : km ? " (कि.मी.)" : " (हे.)");
  $("#siteLabel").textContent = siteName(m); const two = twoSp(m); document.querySelectorAll(".twoSp").forEach(e => e.hidden = !two); $("#adoptWrap").hidden = !m.adopt; $("#densWrap").hidden = !m.plants || two;
  $("#densLabel").textContent = `${m.clump ? "भिर्रे" : "पौधे"} प्रति ${m.base}`;
  $("#fenceWrap").hidden = !m.fence; $("#escWrap").hidden = !!m.lim;
}

function rowHTML(r) {
  if (r.hid) return "";
  if (r.s !== undefined) return `<tr class="sec${r.off ? " off" : ""}"><td></td><td></td><td colspan="7">${esc(r.s)}</td><td class="act"></td></tr>`;
  const inp = (k, v) => `<input id="${k}${r.id}" data-id="${r.id}" data-k="${k}" type="number" min="0" step="any" value="${+v.toFixed(4)}" class="${r.changed[k] ? "chg" : ""}" aria-label="${k === "q" ? "मात्रा" : "दर"}, ${esc(r.d.slice(0, 40))}">`;
  const pick = r.o && r.f === undefined ? `<select class="spec${r.sel !== (START[st.model]?.[r.id]?.o || 0) ? " chg" : ""}" id="o${r.id}" data-o="${r.id}" aria-label="विनिर्देश चुनें: ${esc(r.d.slice(0, 40))}">${r.o.map((x, i) => `<option value="${i}"${i === r.sel ? " selected" : ""}>${esc(x.t)}</option>`).join("")}</select>` : "";
  const act = r.off ? (r.opt ? "जोड़ें" : "वापस जोड़ें") : "हटाएँ";
  const off = `<button type="button" data-off="${r.id}" title="${act}" aria-label="${act}: ${esc(r.d.slice(0, 40))}">${r.off ? (r.opt ? "+" : "↺") : "✕"}</button>`;
  return `<tr class="${r.off ? "off" : ""}${r.opt ? " opt" : ""}"><td class="n">${r.no ?? ""}</td><td class="code">${esc(r.c)}</td>
    <td>${pick}<span contenteditable="plaintext-only" role="textbox" aria-label="कार्य विवरण" data-d="${r.id}" class="${r.changed.d && !r.extra ? "chg" : ""}">${esc(r.d)}</span>${r.n ? `<span class="note">${esc(r.n)}</span>` : ""}</td>
    <td class="n">${r.pct ? "" : inp("q", r.qty)}</td><td>${r.pct ? "" : esc(r.u)}</td><td class="n">${r.lock ? `<span class="lock" title="नार्म्स की दर बदली नहीं जा सकती">${num(r.rate, 4)}</span>` : inp("r", r.rate)}</td>
    <td>${esc(r.rl || "% (फेंसिंग)")}</td><td class="n">${r.days ? num(r.days, 2) : ""}</td><td class="n">${r.off ? "" : inr(r.amt)}</td><td class="act">${off}</td></tr>`;
}

function infoPairs() {
  const { m, plants, adopt, fence } = est;
  const comparea = est.tot !== st.area ? ["कुल रकबा", `${num(est.tot)} हे.`] : ["कक्ष का रकबा", st.comparea && `${st.comparea} हे.`], basis = ["नार्म्स आधार", `${m.sub}, वर्ष 2026-27`];
  const wage = ["मजदूरी दर", `₹${num(st.wage, 2)} प्रति दिवस`], fencing = ["फेंसिंग लंबाई", `${inr(fence)} र.मी.${st.fence > 0 ? " (GPS परिधि)" : " (अनुमानित)"}`];
  if (m.parts) return [[areaName(m), `${num(st.area)} नग`], wage, [siteName(m), st.site], ["परिक्षेत्र", st.range], basis, ["", ""]];
  if (!planted(m)) return [[areaName(m), `${num(st.area)} ${m.base}`], comparea, [siteName(m), st.site], wage, ["कक्ष क्रमांक", st.comp], ["परिक्षेत्र", st.range], m.clump ? ["कुल भिर्रे", `${inr(plants)} (${num(st.density)} प्रति ${m.base})`] : est.fenced ? fencing : basis, ...(m.clump || est.fenced ? [basis] : [["", ""]])];
  return [[areaName(m), `${num(st.area)} ${m.base}`], ["कुल पौधे", adopt ? `${inr(plants + adopt)} (रोपित ${inr(plants)}, अंगीकृत ${inr(adopt)})` : `${inr(plants)} (${inr(Math.round(plants / st.area))} प्रति ${m.base})`],
    ["रोपण अंतराल", twoSp(m) && (st.p33 || st.p22 || adopt) ? [st.p33 || st.p22 ? st.p33 && `3×3 मी. – ${inr(st.p33)} पौधे` : plants > 0 && m.spacing, st.p22 && `2×2 मी. – ${inr(st.p22)} पौधे`, adopt && `अंगीकरण 5×5 मी. – ${inr(adopt)} पौधे`].filter(Boolean).join(", ") : m.spacing], wage,
    ["रोपण स्थल", st.site], ["परिक्षेत्र", st.range], ["कक्ष क्रमांक", st.comp], comparea,
    ...(est.fenced ? [fencing, basis] : [basis, ["", ""]])];
}
const heads = ["क्र.", "कार्य दर क्र.", "कार्य विवरण", "मात्रा", "इकाई", "दर", "दर इकाई", "कुल मा.दि.", "राशि (₹)"];
const rangeNames = () => [...new Set([est.years[0].i, est.years.at(-1).i].map(i => yearName(est.m, i).split(" – ")[0].replace(" वर्ष", "")))].join(" से ") + " वर्ष";

function render() {
  const m = NORMS[st.model], ready = (st.area > 0 || (m.tot && st.total > 0)) && (st.density > 0 || !m.plants || st.p33 > 0 || st.p22 > 0) && st.wage > 0;
  const counted = !!m.clump && stumps(st).sum.some(v => v);      // clumps per hectare then come from the survey
  F.density.readOnly = counted; if (counted) F.density.value = rnd(st.density, 2);
  const warn = warnings(m, st), over = warn.some(w => w[2]);
  document.body.classList.toggle("over", over);
  $("#warn").innerHTML = warn.map(([k, t]) => `<p class="${k}">${esc(t)}</p>`).join("");
  $("#xlsx").disabled = $("#print").disabled = !ready || over;
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private window: the file button still works */ }
  if (!ready) {
    $("#summary").innerHTML = "";
    $("#sheet").innerHTML = `<p class="empty">${esc(m.name)} का प्राक्कलन बनाने के लिए ${areaName(m)}${m.clump ? ", भिर्रों की संख्या" : m.plants ? ", पौधों की संख्या" : ""} और मजदूरी दर भरें।</p>`;
    return;
  }
  est = estimate(NORMS, st);
  const { years, total } = est, max = Math.max(...years.map(y => y.total), 1), lim = limits(NORMS, st);
  $("#summary").innerHTML = `<div class="big"><strong>₹${inr(total)}</strong><span>प्रति ${m.base} ₹${per1(est.perHa)}</span>${planted(m) ? `<span>प्रति पौधा ₹${num(total / est.per, 2)}</span>` : ""}</div>
    <nav class="years"${years.length < 2 ? " hidden" : ""} aria-label="वर्षवार व्यय">${years.map(y => `<a href="#y${y.i}" title="${y.name} (${y.fy}): ₹${inr(y.total)}"><i style="height:${y.total / max * 66}px"></i>${y.i + 1}</a>`).join("")}</nav>`;
  const info = infoPairs();
  let h = `<h2>परियोजना प्राक्कलन</h2>${st.agency ? `<p class="agency">${esc(st.agency)}</p>` : ""}${st.title ? `<h3>${esc(st.title)}</h3>` : ""}<h3>${esc(m.name)}</h3><table class="info"><tbody>`;
  for (let i = 0; i < info.length; i += 2) h += `<tr>${[info[i], info[i + 1]].map(([a, b]) => `<th scope="row">${a}</th><td>${esc(b)}</td>`).join("")}</tr>`;
  h += "</tbody></table>";
  years.forEach((y, k) => {
    const i = y.i;
    h += `<table class="yr" id="y${i}"><caption>${y.name} (${y.fy})</caption><thead><tr>${heads.map(t => `<th scope="col">${t}</th>`).join("")}<th class="act"></th></tr></thead><tbody>${y.rows.map(rowHTML).join("")}
      <tr class="sum"><td colspan="7">कार्य योग</td><td class="n">${num(y.days, 2)}</td><td class="n">${inr(y.sum)}</td><td class="act"></td></tr>
      ${y.pct ? `<tr class="esc"><td colspan="7">सामग्री/मजदूरी दरों में आकस्मिक वृद्धि ${num(y.pct)}%</td><td></td><td class="n">${inr(y.escAmt)}</td><td class="act"></td></tr>` : ""}
      <tr class="sum tot"><td colspan="7">${y.name} का कुल व्यय</td><td></td><td class="n">${inr(y.total)}</td><td class="act"></td></tr></tbody></table>${limitHTML(y, lim[k])}
      <div class="add"><button type="button" data-add="${i}" data-md="0">सामग्री की पंक्ति जोड़ें</button><button type="button" data-add="${i}" data-md="1">मजदूरी की पंक्ति जोड़ें</button></div>`;
  });
  h += `<table class="yr gosh"><caption>वर्षवार व्यय का गोशवारा</caption><thead><tr><th>क्र.</th><th>वर्ष</th><th>राशि (₹)</th><th>प्रति ${m.base} (₹)</th><th>${unitName(m)}</th></tr></thead><tbody>
    ${abstract().map((l, i) => `<tr><td class="n">${i + 1}</td><td>${l.name}</td><td class="n">${inr(l.amt)}</td><td class="n">${per1(l.amt / l.ha)}</td><td class="n">${num(unitCost(l.amt, l.amt / l.ha), unitDp(m))}</td></tr>`).join("")}
    <tr class="sum tot"><td colspan="2">महायोग (${rangeNames()})</td><td class="n">${inr(total)}</td><td class="n">${per1(est.perHa)}</td><td class="n">${num(unitCost(total, est.perHa), unitDp(m))}</td></tr></tbody></table>
    <div class="sign">${signs().map(([a, b]) => `<div>${a}<span>${esc(b)}</span></div>`).join("")}</div>`;
  $("#sheet").innerHTML = h + gridHTML();
}
const abstract = () => est.years.flatMap(y => y.lines.map(l => ({ ...l, y, name: `${y.name} (${y.fy})${l.t ? " – " + l.t : ""}` })));

// Count sheet of the grid point survey: an annexure after the signatures, on a page of its own, where stump dressing goes by girth class or (RDBF) clumps are treated.
// Blank lines are not printed, nor a sheet without a count.
const byGrid = y => y.rows.some(r => (r.c === "PCCF 3.1.6" || (est.m.clump && r.by === "plant")) && !r.off), add = a => a.reduce((x, v) => x + (v || 0), 0);
function gridHTML() {
  if (!est.years.some(byGrid)) return "";
  const c = stumps(st), { plot, n, g } = st.grid, S = survey(st), ha = S.plots[plot].ha, wide = 6 + S.cls.length;
  const line = (t, a, d, cls = "sum") => `<tr class="${cls}"><td colspan="5">${t}</td>${a.map(v => `<td class="n">${num(v, d)}</td>`).join("")}<td class="n">${num(add(a), d)}</td></tr>`;
  const point = (_, i) => {
    const r = c.rows[i], own = g[i]?.some(t => girths(t).length);
    return `<tr class="${r ? "" : "blank"}"><td class="n">${i + 1}</td>${[0, 1, 2, 3].map(j => `<td><input class="girth" id="s${i}.${j}" data-s="${i}.${j}" type="text" value="${esc(g[i]?.[j])}" aria-label="ग्रिड पॉइंट ${i + 1}, सब-प्लॉट ${j + 1}, ${S.measure}"></td>`).join("")}
      ${S.cls.map((t, j) => `<td class="n">${own ? r[j] : `<input id="g${i}.${j}" data-g="${i}.${j}" type="number" min="0" step="1" inputmode="numeric" value="${n[i]?.[j] ?? ""}" aria-label="ग्रिड पॉइंट ${i + 1}, ${S.by} ${t}${S.unit} की संख्या">`}</td>`).join("")}<td class="n">${r ? num(add(r)) : ""}</td></tr>`;
  };
  return `<table class="yr grid${c.plots ? "" : " blank"}"><caption>${S.title}</caption>
    <thead><tr class="pick"><th colspan="${wide}"><label>हर ग्रिड पॉइंट पर ${S.what} कितने क्षेत्र में गिने गए <select id="gplot">${S.plots.map((p, i) => `<option value="${i}"${i === plot ? " selected" : ""}>${p.t} = ${num(p.ha, 5)} हे.</option>`).join("")}</select></label>
      <span>${S.help} वर्ग, प्रति हेक्टेयर संख्या और राशि अपने आप आएगी। केवल गोशवारा हो तो वर्गवार संख्या सीधे भरें।</span>
      <span>जिस पॉइंट पर ${S.what} न मिलें, वहाँ 0 लिखें; पूरी खाली पंक्ति औसत में नहीं जुड़ती। नार्म्स में 100 हे. पर 10 ग्रिड पॉइंट हैं, यानी ${num(st.area)} हे. में ${Math.ceil(st.area / 10)}।</span>${c.out ? `<span class="chg">${c.out} ${S.outside}</span>` : ""}</th></tr>
    <tr><th rowspan="2">ग्रिड पॉइंट</th><th colspan="4">${S.measure}</th><th colspan="${S.cls.length}">${S.by} अनुसार संख्या</th><th rowspan="2">योग</th></tr><tr>${[1, 2, 3, 4].map(k => `<th>सब-प्लॉट ${k}</th>`).join("")}${S.cls.map(t => `<th>${t}</th>`).join("")}</tr></thead><tbody>
    ${Array.from({ length: Math.max(10, c.rows.length + 1) }, point).join("")}
    ${line(`योग (${c.plots} ग्रिड पॉइंट × ${num(ha * 10000, 1)} वर्ग मी. = ${num(c.ha, 5)} हे.)`, c.sum, 0)}${line(`प्रति हेक्टेयर ${S.what} (योग ÷ सर्वे क्षेत्र)`, c.per, 2)}${line(`कूप में कुल ${S.what} (प्रति हेक्टेयर × ${num(st.area)} हे.)`, c.all, 0, "sum tot")}</tbody></table>`;
}

// The fixed budget of a year and what is left of it, with a button that moves the difference into or out of contingencies. Screen only.
const contingency = y => y.rows.findLast(r => r.d?.startsWith("अन्य आकस्मिक") && !r.off && !r.extra);
function limitHTML(y, lim) {
  if (!lim) return "";
  const c = contingency(y), part = (t, cap, got, btn) => {
    const left = cap - got, same = Math.abs(left) <= SLACK;
    return `<p class="limit${left < -SLACK ? " over" : ""}">${t} ₹${inr(cap)}; ${same ? "पूरी राशि ली गई है।" : `₹${inr(Math.abs(left))} ${left > 0 ? "शेष।" : "अधिक।"}`}
      ${btn && !same && c && c.amt + left >= 0 ? `<button type="button" data-fill="${y.i}" data-left="${left}">${left > 0 ? "शेष राशि आकस्मिक व्यय में जोड़ें" : "आकस्मिक व्यय से घटाएँ"}</button>` : ""}</p>`;
  };
  return part(lim.fen ? "वानिकी कार्य की निर्धारित सीमा" : est.m.parts ? "इस भाग की निर्धारित सीमा" : "वर्ष की निर्धारित सीमा", lim.main, y.main, true) + (lim.fen ? part("फेंसिंग की निर्धारित सीमा", lim.fen, y.fen) : "");
}
const signs = () => [["वन परिक्षेत्र अधिकारी", st.range || ""], ["उपवनमण्डलाधिकारी", st.subdiv || ""], ["वनमण्डलाधिकारी", st.division ? `${st.division} वनमण्डल` : ""]];

// Redraw after the browser has moved focus, then put focus back on the same cell.
function redraw() {
  setTimeout(() => { const id = document.activeElement?.id; render(); if (id && /^[qrogs]\d/.test(id)) { const e = document.getElementById(id); e?.focus({ preventScroll: true }); e?.select?.(); } });
}

F.model.innerHTML = Object.entries(NORMS).map(([k, m]) => `<option value="${k}">${m.name} (${m.sub})</option>`).join("");
F.fy.innerHTML = Array.from({ length: 8 }, (_, i) => thisFY() - 2 + i).map(y => `<option value="${y}">${y}-${String((y + 1) % 100).padStart(2, "0")}</option>`).join("");

form.addEventListener("submit", e => e.preventDefault());
form.addEventListener("input", e => {
  const k = e.target.name, v = e.target.value;
  if (k === "model") {
    const edited = JSON.stringify(st.ov) !== JSON.stringify(START[st.model] || {}) || Object.values(st.extra).some(x => x.length) || st.grid.n.length || st.grid.g.length;
    if (edited && !confirm("कार्य का प्रकार बदलने पर पंक्तियों में किए गए बदलाव हट जाएँगे। आगे बढ़ें?")) { e.target.value = st.model; return; }
    const sameUnit = NORMS[v].base === NORMS[st.model].base;      // hectares do not carry over to a road length
    st = { ...st, model: v, ...defaults(v), ...(sameUnit ? {} : { area: NORMS[v].start || 0, total: 0, fence: 0 }) }; fillForm();
  } else if (k === "same") st.same = e.target.checked;
  else if (NUMS.includes(k)) {
    st[k] = Math.max(0, parseFloat(v) || 0);
    if (k === "area" && NORMS[st.model].clump && stumps(st).plots) clumps(NORMS[st.model], st);
    if (st.from > st.ny) F.from.value = F.ny.value = st.from = st.ny = st[k];
  }
  else {
    st[k] = v;
    if (k === "range" && SUBDIV[v]) F.subdiv.value = st.subdiv = SUBDIV[v];
  }
  render();
});

const set = (id, patch) => { st.ov[id] = { ...st.ov[id], ...patch }; for (const k in st.ov[id]) if (st.ov[id][k] === undefined) delete st.ov[id][k]; if (!Object.keys(st.ov[id]).length) delete st.ov[id]; };
$("#sheet").addEventListener("change", e => {
  const { id, k, o, g, s } = e.target.dataset;
  if (s || g || e.target.id === "gplot") {        // the survey replaces stump numbers typed by hand
    if (s || g) {
      const [i, j] = (s || g).split(".").map(Number), list = s ? st.grid.g : st.grid.n, v = parseFloat(e.target.value), none = s ? "" : null;
      while (list.length <= i) list.push(Array(s ? 4 : survey(st).cls.length).fill(none));
      list[i][j] = s ? e.target.value.trim() : v >= 0 ? v : null;
      while (list.length && list.at(-1).every(x => x === none)) list.pop();
    } else st.grid.plot = +e.target.value;
    if (est.m.clump) clumps(est.m, st);
    est.years.forEach(y => y.rows.forEach(r => { if (r.c === "PCCF 3.1.6") set(r.id, { q: undefined }); }));
    return redraw();
  }
  if (o) {                                        // a new specification brings its own quantity, rate and text, also on rows that depend on it
    const clear = { q: undefined, r: undefined, d: undefined };
    set(o, { ...clear, o: +e.target.value || undefined });
    NORMS[st.model].years.forEach((rows, y) => rows.forEach((r, j) => { if (r.f === o || r.when === o) set(`${y}.${j}`, { ...clear, off: undefined }); }));
    return redraw();
  }
  if (!k) return;
  const v = parseFloat(e.target.value);
  set(id, { [k]: v >= 0 ? v : undefined });      // clearing a cell brings the norm figure back
  redraw();
});
$("#sheet").addEventListener("focusout", e => {
  const id = e.target.dataset?.d; if (!id) return;
  const row = est.years.flatMap(y => y.rows).find(r => r.id === id), t = e.target.textContent.trim();
  if (row && t !== row.d) { set(id, { d: t || undefined }); redraw(); }
});
$("#sheet").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.off) { const id = b.dataset.off, r = est.years.flatMap(y => y.rows).find(x => x.id === id), off = !r.off; set(id, { off: off === r.off0 ? undefined : off }); render(); }
  if (b.dataset.fill) {                           // whole hundredths of a man-day, rounded down so the ceiling is not crossed
    const r = contingency(est.years.find(y => y.i === +b.dataset.fill)), days = Math.floor((r.amt + +b.dataset.left) / st.wage * 100 + 1e-6) / 100;
    set(r.id, { r: r.md > 0 ? days * r.per / r.qty : (r.amt + +b.dataset.left) / r.qty }); render();
  }
  if (b.dataset.add) {
    const y = b.dataset.add, list = st.extra[y] ||= [], id = Math.max(0, ...list.map(r => r.id)) + 1;
    list.push(newRow(id, b.dataset.md === "1")); render();
    const d = $(`[data-d="${y}.x${id}"]`); d.focus(); getSelection().selectAllChildren(d);
  }
});

const fileName = ext => [NORMS[st.model].name, NORMS[st.model].parts ? st.site : st.comp, `${st.area} ${NORMS[st.model].parts ? "पौधे" : NORMS[st.model].base}`].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, "-").replace(/\.$/, "") + "." + ext;
function download(blob, name) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$("#new").onclick = () => { if (confirm("यह प्राक्कलन हटाकर नया शुरू करें? ज़रूरी हो तो पहले फ़ाइल सहेजें।")) { st = blank(); fillForm(); render(); } };
$("#save").onclick = () => download(new Blob([JSON.stringify(st, null, 1)], { type: "application/json" }), fileName("json"));
$("#open").onclick = () => $("#file").click();
$("#file").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { st = accept(JSON.parse(await f.text())); fillForm(); render(); }
  catch { alert("यह फ़ाइल नहीं खुली। 'फ़ाइल सहेजें' से बनी .json फ़ाइल चुनें।"); }
};
$("#print").onclick = () => { const t = document.title; document.title = fileName("").slice(0, -1); print(); document.title = t; };

$("#xlsx").onclick = async () => {
  try {
    if (!window.ExcelJS) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src: "vendor/exceljs.min.js", onload: ok, onerror: no })));
    const buf = await buildWorkbook(ExcelJS).xlsx.writeBuffer();
    download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName("xlsx"));
  } catch (err) { console.error(err); alert("Excel फ़ाइल नहीं बनी। पेज दोबारा खोलकर फिर कोशिश करें।"); }
};

// Same sheet as on screen, with live formulas so the office can keep working in Excel.
function buildWorkbook(X) {
  const wb = new X.Workbook(), ws = wb.addWorksheet("प्राक्कलन", { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .25 } }, headerFooter: { oddFooter: "&Cपृष्ठ &P / &N" } });
  const W = [6, 15, 60, 12, 11, 11, 15, 11, 15]; ws.columns = W.map(width => ({ width }));
  const line = { style: "thin", color: { argb: "FF777777" } }, box = { top: line, left: line, bottom: line, right: line };
  const INR = '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0';
  let r = 0;
  const put = (vals, o = {}) => {
    const row = ws.getRow(++r); let lines = 1;
    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c), v = vals[c - 1];
      if (v !== undefined && v !== "") cell.value = v;
      cell.font = { name: "Mangal", size: o.size || 10, bold: !!o.bold };
      cell.alignment = { vertical: "middle", wrapText: true, horizontal: o.align?.[c] || ([1, 4, 6, 8, 9].includes(c) ? "right" : "left"), indent: !o.align?.[c] && [2, 5, 7].includes(c) ? 1 : 0 };
      if (!o.plain) cell.border = box;
      if (o.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: o.fill } };
      if (o.fmt?.[c]) cell.numFmt = o.fmt[c];
    }
    for (const [a, b] of o.merge || []) ws.mergeCells(r, a, r, b);
    vals.forEach((v, i) => { if (typeof v === "string") { const m = (o.merge || []).find(([a]) => a === i + 1), w = m ? W.slice(m[0] - 1, m[1]).reduce((x, y) => x + y) : W[i]; lines = Math.max(lines, Math.ceil(v.replace(/\p{M}/gu, "").length / (w * .8))); } });
    row.height = Math.max((o.size || 10) * 1.7, lines * 17 + 3);
    return r;
  };
  const fx = (formula, result) => ({ formula, result }), C = { 1: "center" }, m = est.m;
  const title = (t, size) => t && put([t], { plain: 1, bold: 1, size, merge: [[1, 9]], align: C });
  title("परियोजना प्राक्कलन", 15); title(st.agency, 11); title(st.title, 12); title(m.name, 13);
  let wageAt; const info = infoPairs();
  for (let i = 0; i < info.length; i += 2) {
    const [a, b] = info[i], [c, d] = info[i + 1], wage = c === "मजदूरी दर";
    put([a, , , b, , c === "मजदूरी दर" ? "मजदूरी दर (₹/दिवस)" : c, , , wage ? st.wage : d], { merge: [[1, 3], [4, 5], [6, 8]], align: { 1: "left", 4: "left", 6: "left", 9: "left" } });
    if (wage) wageAt = `$I$${r}`;
  }
  const secRows = {}, num4 = { 4: "#,##0.###", 6: "#,##0.00##", 8: "#,##0.00", 9: INR }, tots = {}; let fenAt;
  est.years.forEach(y => {
    const yi = y.i; put([], { plain: 1 });
    put([`${y.name} (${y.fy})`], { bold: 1, size: 13, fill: "FFDBE7D3", merge: [[1, 9]], align: C });
    put(heads, { bold: 1, fill: "FFF3F6F0", align: Object.fromEntries(heads.map((_, i) => [i + 1, "center"])) });
    const first = r + 1; let sec = [];
    for (const x of y.rows) {
      if (x.off) continue;
      if (x.s !== undefined) { sec = secRows[x.id] = []; put([, , x.s], { bold: 1, fill: "FFF7F9F5", merge: [[3, 9]] }); continue; }
      const n = r + 1;
      if (x.pct) { const of = x.of ? secRows[x.of] || [] : sec; put([x.no, x.c, x.d, , , x.rate, x.rl || "% (फेंसिंग)", , fx(of.length ? `ROUND((${of.map(k => "I" + k).join("+")})*F${n}/100,0)` : `ROUND(${x.base}*F${n}/100,0)`, x.amt)], { fmt: num4 }); continue; }
      const rate = x.mode === "mixed" ? fx(`${x.rs}+${x.md}*${wageAt}`, x.rate) : x.rate;
      const days = x.mode === "md" ? fx(`ROUND(D${n}*${x.times ? x.times + "*" : ""}F${n}/${x.per},2)`, x.days) : undefined;
      put([x.no, x.c, x.d, x.qty, x.u, rate, x.rl, days, fx(x.mode === "md" ? `ROUND(H${n}*${wageAt},0)` : `ROUND(D${n}*F${n},0)`, x.amt)], { fmt: num4 });
      sec.push(n);
    }
    const last = r, lab = { merge: [[1, 7]], fmt: num4, align: { 1: "right" } };
    if (m.fsec in secRows && m.fsec.startsWith(yi + ".")) fenAt = `(${secRows[m.fsec].map(k => "I" + k).join("+")})`;
    const s = put(["कार्य योग", , , , , , , fx(`SUM(H${first}:H${last})`, y.days), fx(`SUM(I${first}:I${last})`, y.sum)], { ...lab, bold: 1 });
    let f = `I${s}`;
    if (y.pct) f += `+I${put([`सामग्री/मजदूरी दरों में आकस्मिक वृद्धि ${num(y.pct)}%`, , , , , , , , fx(`ROUND(I${s}*${y.pct}/100,0)`, y.escAmt)], lab)}`;
    tots[yi] = put([`${y.name} का कुल व्यय`, , , , , , , , fx(f, y.total)], { ...lab, bold: 1, fill: "FFEAF1E5" });
  });
  put([], { plain: 1 });
  put(["वर्षवार व्यय का गोशवारा"], { bold: 1, size: 13, fill: "FFDBE7D3", merge: [[1, 9]], align: C });
  const g = { merge: [[2, 3], [4, 5], [6, 7], [8, 9]], fmt: { 4: INR, 6: perDp(m) ? "0.00" : INR, 8: unitDp(m) > 2 ? "0.0000" : "#,##0.00" }, align: { 2: "left", 4: "right", 6: "right", 8: "right" } };
  put(["क्र.", "वर्ष", , "राशि (₹)", , `प्रति ${m.base} (₹)`, , unitName(m)], { ...g, bold: 1, fill: "FFF3F6F0" });
  const g0 = r + 1, per = (n, v, ha) => [fx(`ROUND(D${n}/${ha},${perDp(m)})`, rnd(v / ha, perDp(m))), , fx(`ROUND(D${n}/${planted(est.m) ? est.per : `${ha}/${wageAt}`},${unitDp(m)})`, rnd(unitCost(v, v / ha), unitDp(m)))];
  for (const [i, l] of abstract().entries()) {
    const pct = l.y.pct, fen = pct ? `(${fenAt}+ROUND(${fenAt}*${pct}/100,0))` : fenAt, at = `I${tots[l.y.i]}`;
    put([i + 1, l.name, , fx(l.f0 ? fen : l.t ? `${at}-${fen}` : at, l.amt), , ...per(r + 1, l.amt, l.ha)], g);
  }
  const g1 = r, sum = (c, v) => fx(`SUM(${c}${g0}:${c}${g1})`, v), perAll = est.tot === st.area ? per(r + 1, est.total, st.area) : [sum("F", est.perHa), , fx(`ROUND(F${r + 1}/${wageAt},2)`, rnd(est.perHa / st.wage, 2))];
  put([, `महायोग (${rangeNames()})`, , sum("D", est.total), , ...perAll], { ...g, bold: 1, fill: "FFEAF1E5" });
  put([], { plain: 1 }); ws.getRow(r).height = 50;
  const S = signs(), sg = { plain: 1, merge: [[1, 3], [4, 6], [7, 9]], align: { 1: "center", 4: "center", 7: "center" } };
  put([S[0][0], , , S[1][0], , , S[2][0]], { ...sg, bold: 1 }); put([S[0][1], , , S[1][1], , , S[2][1]], sg);
  if (est.years.some(byGrid) && stumps(st).plots) {      // the count sheet, with its own formulas
    const gs = wb.addWorksheet(survey(st).tab, { pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }), c = stumps(st), S = survey(st), { t, ha } = S.plots[st.grid.plot], L = "CDEFG".slice(0, S.cls.length);
    gs.columns = [30, 14, ...S.cls.map(t => Math.max(11, t.length + 3)), 12].map(width => ({ width }));
    gs.addRow([S.title]); gs.addRow([`हर ग्रिड पॉइंट पर गिना गया क्षेत्र: ${t} = ${num(ha, 5)} हे.`]); gs.addRow(["कार्य योग्य रकबा (हे.)", st.area]);
    gs.addRow(["ग्रिड पॉइंट", "रकबा (हे.)", ...S.cls, "योग"]);
    const row = (a, b, vals, form) => { const k = gs.rowCount + 1; gs.addRow([a, b, ...vals.map((v, i) => form ? fx(form(L[i]), v) : v || 0), fx(`SUM(C${k}:${L.at(-1)}${k})`, add(vals))]); };
    c.rows.forEach((v, i) => { if (v) row(i + 1, ha, v); });
    const z = gs.rowCount;
    row("योग", fx(`SUM(B5:B${z})`, c.ha), c.sum, l => `SUM(${l}5:${l}${z})`);
    row(`प्रति हेक्टेयर ${S.what}`, undefined, c.per, l => `${l}${z + 1}/$B$${z + 1}`); gs.getRow(z + 2).numFmt = "#,##0.00";
    row(`कूप में कुल ${S.what}`, undefined, c.all, l => `ROUND(${l}${z + 2}*$B$3,0)`);
    gs.eachRow((x, k) => x.eachCell({ includeEmpty: k > 3 }, q => { q.font = { name: "Mangal", size: k === 1 ? 13 : 10, bold: k === 1 || k === 4 || k > z }; if (k > 3) q.border = box; if (q.col === "2" && k > 4) q.numFmt = "0.00000"; }));
  }
  return wb;
}

try { const saved = localStorage.getItem(KEY); if (saved) st = accept(JSON.parse(saved)); } catch { st = blank(); }
fillForm(); render();
