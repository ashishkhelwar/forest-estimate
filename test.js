// node test.js : checks the arithmetic against the printed norms and an HQ-approved estimate.
const assert = require("assert");
const N = require("./norms.js"), { estimate, warnings, normFence, minFence } = require("./calc.js");

// 1. Every Talika row at 1 ha (1 km) must give the printed amount. The book rounds some man-days to whole days
//    (up to half a day's wage), and costs two Talika-8 rows at an old wage of 318 instead of 365.
let rows = 0;
for (const [k, m] of Object.entries(N)) {
  if (k === "campa") continue;
  const e = estimate(N, { model: k, area: 1, density: m.plants, fence: m.fence, wage: 365, esc: 0, fy: 2026 });
  e.years.forEach((y, i) => {
    let old = 0;
    for (const r of y.rows) if (r.amt !== undefined) {
      rows++;
      const at318 = k === "t8" && i === 2 && [4134, 6996].includes(r.x);
      if (at318) old += r.amt - r.x;
      else assert(Math.abs(r.amt - r.x) <= 183, `${k} वर्ष ${i + 1}: ${r.d} ${r.amt} != ${r.x}`);
    }
    assert(Math.abs(y.total - old - m.printed[i]) < Math.max(450, m.printed[i] * .002), `${k} year ${i + 1}: ${y.total} vs ${m.printed[i]}`);
  });
}
assert.equal(rows, 282);

// 2. CAMPA format, letter 3355 (4.216 ha): years 13 and 20 as approved, with that site's own guard, fence repair and fire line.
const st = { model: "campa", area: 4.216, density: 1000, fence: 1000, wage: 363, esc: 5, fy: 2026, ny: 20, ov: {} };
for (const y of [12, 19]) N.campa.years[y].forEach((r, i) => {
  if (r.d?.startsWith("सुरक्षा श्रमिक")) st.ov[`${y}.${i}`] = { q: 156 };
  if (r.d?.startsWith("फेंसिंग मरम्मत")) st.ov[`${y}.${i}`] = { q: 49.6 };   // printed as 50, amount 13,094
});
const e = estimate(N, st);
assert(Math.abs(e.years[12].total - 145708) <= 3, "letter 3355 year 13: " + e.years[12].total);
assert(Math.abs(e.years[19].total - 177582) <= 3, "letter 3355 year 20: " + e.years[19].total);
assert.equal(e.years[19].fy, "2045-46");

// 3. Sample: 440 rm needs 161 poles; percentages apply to the fencing section only.
const s = estimate(N, { ...st, area: 1.4, fence: 440, ov: {} }).years[0].rows;
assert.equal(s.find(r => r.d?.includes("पोल क्रय")).qty, 161);
const f = s.filter(r => r.amt !== undefined).slice(2, 7).reduce((a, r) => a + r.amt, 0);
assert.equal(s.find(r => r.pct === 2).amt, Math.round(f * .02));

// 4. Edits, removed rows, added rows, guards.
const base = { model: "t9", area: 10, density: 1100, fence: 0, wage: 365, esc: 0, fy: 2026 };
const a = estimate(N, base), b = estimate(N, { ...base, ov: { "0.1": { off: true } } });
assert.equal(a.total - b.total, a.years[0].rows[1].amt);
const c = estimate(N, { ...base, extra: { 0: [{ id: 1, d: "x", u: "नग", q: 2, rs: 50, md: 0, per: 1, rl: "₹" }] } });
assert.equal(c.total - a.total, 100);
assert.equal(normFence(N.t9, 10), 1150); assert.equal(normFence(N.t9, 20), 1700);
for (let ha = .5; ha < 60; ha += .5) assert(normFence(N.t9, ha) >= minFence(ha), "norm fence too short at " + ha);
assert.equal(warnings(N.t9, { ...base, area: 20, fence: 1300 })[0][0], "stop");
console.log("ok:", rows, "norm rows, letter 3355, sample poles, edits and guards");
