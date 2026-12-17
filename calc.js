// Pure estimate arithmetic. Used by the page, the Excel export and test.js.
const YEAR_NAMES = ["प्रथम", "द्वितीय", "तृतीय", "चतुर्थ", "पंचम", "षष्ठम", "सप्तम", "अष्टम", "नवम", "दशम", "ग्यारहवाँ", "बारहवाँ", "तेरहवाँ",
  "चौदहवाँ", "पन्द्रहवाँ", "सोलहवाँ", "सत्रहवाँ", "अठारहवाँ", "उन्नीसवाँ", "बीसवाँ"];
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

// st: {model, area, density, fence (0 = use norms), wage, esc (% per year), fy (start year), ny, ov: {"year.row": {q, r, d, off}}, extra: {year: [row]}}
function estimate(norms, st) {
  const m = norms[st.model], plants = Math.round(st.area * st.density);
  const fence = st.fence > 0 ? st.fence : normFence(m, st.area);
  const driver = { ha: st.area, plant: plants, fence, fix: 1 };
  const secs = {};      // total of each section, by the place of its heading
  const years = m.years.slice(0, st.ny || m.years.length).map((src, yi) => {
    const extra = (st.extra?.[yi] || []);
    const rows = [...src, ...(extra.length ? [{ s: "अन्य कार्य" }, ...extra.map(r => ({ ...r, extra: 1 }))] : [])];
    let section = 0, head, no = 0, days = 0, sum = 0; const qty = {};
    const out = rows.map((r0, i) => {
      if (r0.s !== undefined) { section = 0; head = `${yi}.${i}`; return r0; }
      const id = `${yi}.${r0.extra ? "x" + r0.id : i}`, o = st.ov?.[id] || {};
      const sel = r0.o ? (r0.f === undefined ? o : st.ov?.[r0.f])?.o || 0 : 0;      // chosen specification
      const r = { ...r0, ...r0.o?.[sel] }, off0 = !!(r.off || r.opt);
      const x = { ...r, id, sel, d: o.d ?? r.d, off: o.off ?? off0, off0, changed: {} };
      if (r.pct) {
        x.rate = o.r ?? r.pct; x.base = r.of ? secs[r.of] || 0 : section; x.amt = rnd(x.base * x.rate / 100);
      } else {
        const q0 = r.q * driver[r.by || "fix"];
        if (r.bal) x.qty = o.q ?? Math.max(0, rnd(qty[r.bal[0]] - qty[r.bal[1]], 3));
        else x.qty = o.q ?? (r.int ? Math.max(Math.round(q0), q0 > 0 ? 1 : 0) : rnd(q0, 3));
        qty[i] = x.qty;
        // A rate can be man-days, rupees, or (fencing lump sum) rupees that include 0.25 man-day per metre.
        const mixed = r.md > 0 && r.rs > 0;
        x.mode = mixed ? (o.r === undefined ? "mixed" : "rs") : r.md > 0 ? "md" : "rs";
        x.rate = o.r ?? (mixed ? r.rs + r.md * st.wage : r.md || r.rs);
        if (x.mode === "md") { x.days = rnd(x.qty * x.rate / r.per, 2); x.amt = rnd(x.days * st.wage); }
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
    const fyi = m.fyo?.[yi] ?? yi, pct = fyi * st.esc, escAmt = rnd(sum * pct / 100), total = sum + escAmt;
    return { name: `${YEAR_NAMES[yi]} वर्ष`, fy: `${st.fy + fyi}-${String((st.fy + fyi + 1) % 100).padStart(2, "0")}`, rows: out, days: rnd(days, 2), sum, pct, escAmt, total };
  });
  return { m, plants, fence, years, secs, total: years.reduce((a, y) => a + y.total, 0) };
}

function warnings(m, st) {
  const w = [];
  if (!(st.area > 0)) return [["stop", `${m.base === "हे." ? "रकबा" : "लंबाई"} भरें।`]];
  if (m.fence && m.base === "हे.") {
    const min = Math.ceil(minFence(st.area));
    if (!m.plants && st.fence > m.fence * st.area) w.push(["note", `नार्म्स में फेंसिंग ${m.fence} र.मी./हे., यानी ${Math.round(m.fence * st.area).toLocaleString("en-IN")} र.मी. है। भरी गई लंबाई इससे अधिक है; प्राक्कलन में कारण लिखें।`]);
    if (m.plants && st.fence > 0 && st.fence < min) w.push(["stop", `${st.area} हे. को घेरने के लिए कम से कम ${min.toLocaleString("en-IN")} र.मी. फेंसिंग चाहिए। भरी गई लंबाई ${st.fence.toLocaleString("en-IN")} र.मी. जाँचें।`]);
    if (!(st.fence > 0)) w.push(["note", st.area < 5 && m.perim ? "फेंसिंग लंबाई वर्गाकार क्षेत्र मानकर ली गई है। GPS परिधि भरें।" : "फेंसिंग लंबाई नार्म्स के औसत से ली गई है। GPS परिधि भरें।"]);
  }
  if (m.cap && st.wage > 0) {
    const lim = rnd(st.area * m.cap[1] * st.wage), got = estimate({ [st.model]: m }, st).secs[m.cap[0]] || 0, n = x => "₹" + Math.abs(rnd(x)).toLocaleString("en-IN");
    if (Math.abs(got - lim) > 5) w.push(["note", `भू-जल संरक्षण कार्य ${n(got)}; नार्म्स से ${n(lim)}। ` + (got > lim ? `${n(got - lim)} अधिक है: दूसरे कार्य की बचत एवं तकनीकी स्वीकृति आवश्यक (${m.sub}, टीप 5)।` : `${n(lim - got)} शेष।`)]);
  }
  if (m.clump && st.density > 0 && st.density < 50) w.push(["stop", "50 भिर्रे प्रति हे. से कम होने पर बांस वृक्षारोपण (तालिका-13) का प्राक्कलन बनाएँ (तालिका-4, टीप 2)।"]);
  if (m.clump && st.density > 100) w.push(["note", "नार्म्स की अधिकतम दर 100 भिर्रे प्रति हे. के मान से है (तालिका-4, टीप 3)।"]);
  if (st.model === "t8" && st.area > 10) w.push(["stop", "10 हे. से बड़े सिंचित रोपण के लिए पहले PCCF का अनुमोदन आवश्यक है (तालिका-8, टीप 4)।"]);
  return w;
}
if (typeof module !== "undefined") module.exports = { estimate, warnings, normFence, minFence, rnd };
