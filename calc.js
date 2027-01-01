// Pure estimate arithmetic. Used by the page, the Excel export and test.js.
const YEAR_NAMES = ["प्रथम", "द्वितीय", "तृतीय", "चतुर्थ", "पंचम", "षष्ठम", "सप्तम", "अष्टम", "नवम", "दशम", "ग्यारहवाँ", "बारहवाँ", "तेरहवाँ",
  "चौदहवाँ", "पन्द्रहवाँ", "सोलहवाँ", "सत्रहवाँ", "अठारहवाँ", "उन्नीसवाँ", "बीसवाँ"];
const yearName = (m, i) => m.parts ? m.parts[i] : `${YEAR_NAMES[i]} वर्ष`;
const rnd = (x, n = 0) => Math.round((x + Number.EPSILON * Math.sign(x)) * 10 ** n + 1e-7) / 10 ** n;

// Shortest boundary that can enclose the area (a circle), in metres.
const minFence = ha => 2 * Math.sqrt(Math.PI * ha * 10000);

// Fencing length when no GPS perimeter is given. Talika 8/9/13 footnote: 5 ha 160, 10 ha 115, 15 ha 95, 20 ha and above 85 rm/ha.
// The norms give nothing below 5 ha, so a square plot is assumed there.
function normFence(m, ha) {
  if (!m.perim) return Math.round(m.fence * ha);
  if (ha < 5) return Math.round(400 * Math.sqrt(ha));
  const t = [[5, 160], [10, 115], [15, 95], [20, 85]];
  if (ha >= 20) return Math.round(85 * ha);
  const i = t.findIndex(([a]) => ha < a), [a0, v0] = t[i - 1], [a1, v1] = t[i];
  return Math.round(ha * (v0 + (v1 - v0) * (ha - a0) / (a1 - a0)));
}

// Area that is surveyed and fenced; can be larger than the area treated (which can even be nil).
const totalArea = (m, st) => m.tot && st.total > 0 ? st.total : st.area;

// Grid point survey of live stumps and pollards, on the plot design of the National Forest Inventory (FSI field manual, draft 1.1 of 2021): a grid point has
// four sub-plots and stumps are counted in the 2.8 m circle of each, 98.5 sq m in all. The norms (Talika 2, rate 5.8(i)) survey 0.1 ha at a point, and the division's
// sanctioned RDF coupes count on that, its ANR coupes on the circles. Either is right as long as it is the area the stumps were really counted on, so the office says which.
// grid.g holds the girths of each sub-plot as written in survey form 5, grid.n the numbers by class where only the abstract is at hand; girths come first.
// A line left blank was not surveyed; a point without stumps is entered as 0. The average takes in the points without stumps, so it is multiplied by the whole
// workable area, not by the 60% (RDF) or 10% (ANR, SMC) of the norms; that share acts through the yearly limit.
const GIRTH = ["21–30", "31–40", "41–50", "51–60", "61–90"], UPTO = [30, 40, 50, 60, 90];
const PLOTS = [{ t: "2.8 मी. त्रिज्या के 4 सब-प्लॉट (NFI, प्रपत्र-पाँच)", ha: .00985 }, { t: "पूरा सैम्पल प्लॉट (नार्म्स 5.8(i))", ha: .1 }];
const STUMP = { cls: GIRTH, unit: " से.मी.", upto: UPTO, over: 20, plots: PLOTS, what: "ठूंठ", measure: "ठूंठों की गोलाई (से.मी.)", by: "गोलाई वर्ग", title: "ठूंठ एवं पोलार्ड गणना पत्रक (ग्रिड पॉइंट सर्वे)", tab: "ठूंठ गणना",
  help: "सर्वे के प्रपत्र-पाँच से हर सब-प्लॉट के जीवित ठूंठ/पोलार्ड (कॉपिस देने वाली प्रजाति) की गोलाई से.मी. में लिखें, जैसे 25, 34, 48।", outside: "गोलाई 21–90 से.मी. से बाहर है; गणना में नहीं ली गई।" };
// RDBF has no stump dressing: its norms (Talika 4) pay by the bamboo clump, below or above 1.5 m across. Survey form 3 counts them in the full 8 m sub-plots, 804 sq m a point.
const CLUMP = { cls: ["1.5 मी. तक", "1.5 मी. से अधिक"], unit: "", upto: [1.5, 10], over: 0, what: "भिर्रे", measure: "भिर्रों का व्यास (मीटर)", by: "व्यास", title: "बांस भिर्रा गणना पत्रक (ग्रिड पॉइंट सर्वे)", tab: "भिर्रा गणना",
  plots: [{ t: "8 मी. त्रिज्या के 4 सब-प्लॉट (NFI, प्रपत्र-तीन)", ha: .0804 }, PLOTS[1]],
  help: "सर्वे के प्रपत्र-तीन से हर सब-प्लॉट के हर बांस भिर्रे का व्यास मीटर में लिखें, जैसे 1.2, 1.8।", outside: "व्यास 10 मी. से अधिक है; गणना में नहीं लिया गया। व्यास मीटर में लिखें, से.मी. में नहीं।" };
const survey = st => st.model === "rdbf" ? CLUMP : STUMP;
const girths = t => (String(t ?? "").replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).match(/\d+(\.\d+)?/g) || []).map(Number);
function stumps(st) {
  const { plot = 0, n = [], g = [] } = st.grid || {}, { cls, upto, over, plots } = survey(st); let out = 0;      // out: sizes outside the classes, such as girths beyond 21-90 cm
  const rows = Array.from({ length: Math.max(n.length, g.length) }, (_, i) => {
    const all = (g[i] || []).flatMap(girths);
    if (!all.length) return n[i]?.some(v => v != null) ? cls.map((_, k) => n[i][k] || 0) : null;
    const c = cls.map(() => 0);
    for (const v of all) if (v > over && v <= upto.at(-1)) c[upto.findIndex(u => v <= u)]++; else if (v) out++;
    return c;
  });
  const done = rows.filter(Boolean), ha = done.length * plots[plot].ha;
  const sum = cls.map((_, i) => done.reduce((a, r) => a + r[i], 0)), per = sum.map(v => ha ? v / ha : 0);
  return { rows, out, plots: done.length, ha, sum, per, all: per.map(v => Math.round(v * st.area)) };
}
// RDBF: the survey gives the clumps per hectare and the share of small ones; the large ones are the balance. No clump found, or the survey taken back: the norm figures again.
function clumps(m, st) {
  const c = stumps(st), all = c.per.reduce((a, v) => a + v, 0);
  m.years.forEach((y, yi) => y.forEach((r, i) => { const o = r.by === "plant" && st.ov[`${yi}.${i}`]; if (o) { delete o.q; if (!Object.keys(o).length) delete st.ov[`${yi}.${i}`]; } }));
  st.density = all || m.plants;
  if (all) { const yi = m.years.findIndex(y => y.some(r => r.c === "PCCF 4.13.3 A")), id = `${yi}.${m.years[yi].findIndex(r => r.c === "PCCF 4.13.3 A")}`; st.ov[id] = { ...st.ov[id], q: Math.min(c.all[0], Math.round(all * st.area)) }; }
}

// st: {model, area, total, density, fence (0 = use norms), wage, esc (% per year), from, ny (first and last project year shown), fy (year of the first one shown), same (survey and work in one year), ov: {"year.row": {q, r, d, off}}, extra: {year: [row]}}
function estimate(norms, st) {
  const m = norms[st.model], two = (st.p33 > 0 || st.p22 > 0) && /^[32]×[32] मी\.$/.test(m.spacing || ""),
    adopt = m.adopt ? Math.round(st.p55 || 0) : 0,      // existing plants taken over at 5×5 m, 400 a hectare; they are not planted
    plants = two ? Math.round((st.p33 || 0) + (st.p22 || 0)) : Math.round(Math.max(0, st.area - adopt / 400) * st.density),   // counts typed per spacing, else per hectare not under adoption
    sp = !two ? m.spacing : st.p33 > 0 && st.p22 > 0 ? "3×3 एवं 2×2 मी." : st.p22 > 0 ? "2×2 मी." : "3×3 मी.";
  const fence = st.fence > 0 ? st.fence : normFence(m, totalArea(m, st)), tot = totalArea(m, st);
  const driver = { ha: st.area, tot, plant: plants, all: plants + adopt, p33: two ? st.p33 || 0 : 0, p22: two ? st.p22 || 0 : 0, p55: adopt, fence, fix: 1 };
  const own = (m.spacing || "").startsWith("2") ? "p22" : "p33", ownName = own === "p22" ? "2×2 मी., सागौन" : "3×3 मी., मिश्रित";      // spacing of the table itself
  const count = stumps(st);
  const secs = {};      // total of each section, by the place of its heading
  const shift = yi => yi && (st.same ?? m.same) && m.same !== undefined ? yi - 1 : yi, from = (st.from || 1) - 1;
  const all = m.years.slice(0, st.ny || m.years.length).map((src, yi) => {
    const extra = (st.extra?.[yi] || []);
    const list = src.map((r, i) => ({ ...r, i, by: r.w && two ? own : r.by })), under = (r, w) => list.filter(x => x.after === r.i && /^p\d/.test(x.by) === w);      // weeding of the other spacings first
    const rows = [...list.filter(r => r.after === undefined).flatMap(r => [r, ...under(r, true), ...under(r, false)]), ...(extra.length ? [{ s: "अन्य कार्य", i: src.length }, ...extra.map(r => ({ ...r, extra: 1 }))] : [])];
    let section = 0, head, no = 0, days = 0, sum = 0; const qty = {};
    const out = rows.map(r0 => {
      const i = r0.i;
      if (r0.s !== undefined) { section = 0; head = `${yi}.${i}`; return { ...r0, id: head }; }
      const id = `${yi}.${r0.extra ? "x" + r0.id : i}`, o = { ...st.ov?.[id] };
      const sel = r0.o ? (r0.f === undefined ? o : st.ov?.[r0.f])?.o || 0 : 0;      // chosen specification
      const r = { ...r0, ...r0.o?.[sel] }, hid = !!r.hid || (/^p\d/.test(r.by) && !driver[r.by]) || (r.when !== undefined && (st.ov?.[r.when]?.o || 0) !== r.is), off0 = !!(hid || r.off || r.opt || (r.by === "ha" && !st.area));
      const x = { ...r, id, sel, lock: fixedRate(m, st.model, r), d: o.d ?? (two && !r.w ? r.d.replaceAll(m.spacing, sp) : r.d) + (r.w && !r.d.startsWith(m.spacing) && (adopt || driver.p22 && driver.p33) ? ` (${ownName})` : ""), hid, off: hid || (o.off ?? off0), off0, changed: {} };
      if (x.lock) o.r = undefined;
      if (r.pct) {
        x.rate = o.r ?? r.pct; x.base = r.of ? secs[r.of] || 0 : section; x.amt = rnd(x.base * x.rate / 100);
      } else {
        const q0 = r.c === "PCCF 3.1.6" ? count.all[GIRTH.findIndex(g => r.d.includes(g))] : r.q * driver[r.by || "fix"];
        if (r.bal) x.qty = o.q ?? Math.max(0, rnd(qty[r.bal[0]] - qty[r.bal[1]], 3));
        else x.qty = o.q ?? (r.int ? Math.max(Math.round(q0), q0 > 0 ? 1 : 0) : rnd(q0, r.times ? 4 : 3));
        qty[i] = x.qty;
        // A rate can be man-days, rupees, or (fencing lump sum) rupees that include 0.25 man-day per metre.
        const mixed = r.md > 0 && r.rs > 0;
        x.mode = mixed ? (o.r === undefined ? "mixed" : "rs") : r.md > 0 ? "md" : "rs";
        x.rate = o.r ?? (mixed ? r.rs + r.md * st.wage : r.md || r.rs);
        if (x.mode === "md") { x.days = rnd(x.qty * (r.times || 1) * x.rate / r.per, 2); x.amt = rnd(x.days * st.wage); }
        else x.amt = rnd(x.qty * x.rate);
        x.changed.q = o.q !== undefined;
      }
      x.changed.r = o.r !== undefined; x.changed.d = o.d !== undefined;
      if (x.off) { x.amt = 0; x.days = 0; return x; }
      if (!r.pct) secs[head] = section += x.amt;
      x.no = ++no; days += x.days || 0; sum += x.amt;
      return x;
    });
    out.forEach((r, i) => {                       // a heading with no work left under it is left out too
      if (r.s === undefined) return;
      const n = out.findIndex((x, j) => j > i && x.s !== undefined), under = out.slice(i + 1, n < 0 ? undefined : n);
      if (under.length && under.every(x => x.off)) out[i] = { ...r, off: true };
    });
    const fyi = shift(yi) - shift(from), pct = m.lim ? 0 : fyi * st.esc, escAmt = rnd(sum * pct / 100), total = sum + escAmt;
    const work = out.some(r => r.by === "tot") ? tot : st.area || tot, f0 = m.fsec?.startsWith(yi + ".") ? secs[m.fsec] || 0 : 0, fen = f0 + rnd(f0 * pct / 100);
    // Lines of the yearly abstract: fencing apart from forestry, each per hectare of its own area.
    const lines = fen ? [{ t: "वानिकी कार्य", amt: total - fen, ha: work }, { t: "फेंसिंग कार्य", amt: fen, f0, ha: tot }].filter(l => l.amt) : [{ t: "", amt: total, ha: work }];
    return { i: yi, lines, main: total - fen, fen, name: yearName(m, yi), fy: `${st.fy + fyi}-${String((st.fy + fyi + 1) % 100).padStart(2, "0")}`, rows: out, days: rnd(days, 2), sum, pct, escAmt, total };
  });
  const years = all.slice(from), total = years.reduce((a, y) => a + y.total, 0);
  const perHa = tot === st.area ? total / st.area : years.flatMap(y => y.lines).reduce((a, l) => a + rnd(l.amt / l.ha), 0);
  return { m, plants, adopt, per: plants || adopt, fence, tot, years, secs, total, perHa, fenced: years.some(y => y.rows.some(r => r.by === "fence" && !r.off)) };
}

// Regular-head works have a fixed yearly budget: the printed norm per hectare at the wage in force. Forestry and fencing are separate limits.
// The dearest fence table sets both, as in the sanctioned estimates. RDBF goes by the clumps counted, and never above 100 clumps/ha.
function limits(norms, st) {
  const m = norms[st.model], flat = m.years.flatMap((rows, y) => rows.map((r, i) => [`${y}.${i}`, r])), tot = totalArea(m, st);
  if (!m.lim) return [];
  const spec = flat.find(([, r]) => r.by === "fence" && r.o && r.f === undefined), counts = {};
  for (const [id, r] of flat) if (r.by === "plant" && st.ov?.[id]?.q !== undefined) counts[id] = { q: st.ov[id].q };
  const at = (ov, density, len) => estimate(norms, { ...st, extra: {}, density, fence: len || 1e-9, ov }).years;
  const top = (len, key) => (spec ? spec[1].o : [0]).map((_, o) => at(spec ? { [spec[0]]: { o } } : {}, 100, len).map(y => y[key])).reduce((a, b) => a.map((v, i) => Math.max(v, b[i])));
  const len = ha => Math.max(m.fence * ha || 0, normFence(m, ha) || 0), main = top(len(st.area), "main"), fen = top(len(tot), "fen"), own = m.clump ? at(counts, st.density).map(y => y.main) : main;
  return main.map((v, i) => ({ main: Math.min(v, own[i]), fen: fen[i] }));
}
const SLACK = 5;      // rupees, for rounding of man-days

// Rates printed in the norms cannot be changed. Still open: rows priced from a site design, contingencies of works with a fixed budget
// (they take up what is left), added rows, and market rates of the CAMPA format, which is not a norm table.
const fixedRate = (m, k, r) => !r.extra && !r.est && (k.startsWith("campa") ? /^PCCF \d/.test(r.c) : !(m.lim && r.d.startsWith("अन्य आकस्मिक")));

function warnings(m, st) {
  const w = [];
  const tot = totalArea(m, st), from = st.from || 1, to = st.ny || m.years.length;
  if (!(st.area > 0) && !(m.tot && tot > 0)) return [["stop", `${m.parts ? "पौधों की संख्या" : m.base === "हे." ? "रकबा" : "लंबाई"} भरें।`]];
  if (m.tot && st.total > 0 && st.total < st.area) w.push(["stop", "कुल रकबा कार्य योग्य रकबे से कम है। जाँचें।"]);
  if (m.fence && m.base === "हे." && m.years.slice(from - 1, to).flat().some(r => r.by === "fence")) {
    const min = Math.ceil(minFence(st.area));
    if (!m.plants && st.fence > m.fence * tot) w.push(["note", `नार्म्स में फेंसिंग ${m.fence} र.मी./हे., यानी ${Math.round(m.fence * tot).toLocaleString("en-IN")} र.मी. है। भरी गई लंबाई इससे अधिक है; प्राक्कलन में कारण लिखें।`]);
    if (m.plants && st.fence > 0 && st.fence < min) w.push(["stop", `${st.area} हे. को घेरने के लिए कम से कम ${min.toLocaleString("en-IN")} र.मी. फेंसिंग चाहिए। भरी गई लंबाई ${st.fence.toLocaleString("en-IN")} र.मी. जाँचें।`]);
    if (!(st.fence > 0)) w.push(["note", st.area < 5 && m.perim ? "फेंसिंग लंबाई वर्गाकार क्षेत्र मानकर ली गई है। GPS परिधि भरें।" : "फेंसिंग लंबाई नार्म्स के औसत से ली गई है। GPS परिधि भरें।"]);
  }
  const girth = st.wage > 0 ? estimate({ [st.model]: m }, st).years.flatMap(y => y.rows).filter(r => r.c === "PCCF 3.1.6" && !r.off) : [];
  if (girth.length && !stumps(st).plots && girth.every(r => !r.qty)) w.push(["stop", "ठूंठ ड्रेसिंग की राशि अभी शून्य है। प्राक्कलन के अंत में ग्रिड पॉइंट सर्वे की ठूंठ गणना भरें, या क्षेत्रफल वाला विकल्प चुनें।"]);
  const dense = girth.length ? stumps(st).per.reduce((a, v) => a + v, 0) : 0;      // 9.75 man-days/ha at the lowest rate, 2.5 per hundred, is 390 stumps
  if (dense > 390) w.push(["stop", `सर्वे से ${rnd(dense).toLocaleString("en-IN")} ठूंठ प्रति हे. आ रहे हैं; नार्म्स की 9.75 मा.दि./हे. दर में अधिकतम 390 आते हैं। हर ग्रिड पॉइंट पर गिना गया क्षेत्र सही चुना है या नहीं, जाँचें।`]);
  if (m.lim && st.wage > 0) {
    const norms = { [st.model]: m }, lim = limits(norms, st), n = x => "₹" + rnd(x).toLocaleString("en-IN");
    estimate(norms, st).years.forEach((y, k) => [["main", m.fsec?.startsWith(y.i + ".") ? "वानिकी कार्य" : "व्यय"], ["fen", "फेंसिंग"]].forEach(([key, t]) => {
      if (y[key] > lim[k][key] + SLACK) w.push(["stop", `${y.name}: ${t} नार्म्स की निर्धारित सीमा ${n(lim[k][key])} से ${n(y[key] - lim[k][key])} अधिक है। मात्रा कम करें; प्रिंट एवं Excel तब तक बंद हैं।`, true]);
    }));
  }
  if (m.cap && st.wage > 0 && from <= 2 && to >= 2) {
    const lim = rnd(st.area * m.cap[1] * st.wage), got = estimate({ [st.model]: m }, st).secs[m.cap[0]] || 0, n = x => "₹" + Math.abs(rnd(x)).toLocaleString("en-IN");
    if (Math.abs(got - lim) > 5) w.push(["note", `भू-जल संरक्षण कार्य ${n(got)}; नार्म्स से ${n(lim)}। ` + (got > lim ? `${n(got - lim)} अधिक है: दूसरे कार्य की बचत एवं तकनीकी स्वीकृति आवश्यक (${m.sub}, टीप 5)।` : `${n(lim - got)} शेष।`)]);
  }
  if (m.clump && !stumps(st).sum.some(v => v)) w.push(["note", stumps(st).plots ? "ग्रिड पॉइंट सर्वे में अभी कोई भिर्रा दर्ज नहीं है; भिर्रों की संख्या नार्म्स के मान से है।" : "भिर्रों की संख्या ग्रिड पॉइंट सर्वे से नहीं ली गई है। प्राक्कलन के अंत में गणना पत्रक भरें, या प्रति हेक्टेयर संख्या जाँचें।"]);
  if (m.clump && st.density > 0 && st.density < 50) w.push(["stop", "50 भिर्रे प्रति हे. से कम होने पर बांस वृक्षारोपण (तालिका-13) का प्राक्कलन बनाएँ (तालिका-4, टीप 2)।"]);
  if (m.clump && st.density > 100) w.push(["note", "नार्म्स की अधिकतम दर 100 भिर्रे प्रति हे. के मान से है (तालिका-4, टीप 3)।"]);
  if (st.model === "t8" && st.area > 10) w.push(["stop", "10 हे. से बड़े सिंचित रोपण के लिए पहले PCCF का अनुमोदन आवश्यक है (तालिका-8, टीप 4)।"]);
  return w;
}
if (typeof module !== "undefined") module.exports = { stumps, clumps, PLOTS, CLUMP, estimate, limits, SLACK, warnings, normFence, minFence, rnd };
