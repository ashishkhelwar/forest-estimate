// node test.js : checks the arithmetic against the printed norms and an HQ-approved estimate.
const assert = require("assert");
const N = require("./norms.js"), { estimate, limits, warnings, normFence, minFence } = require("./calc.js");

// 1. Every Talika row at 1 ha (1 km) must give the printed amount. The book rounds some man-days to whole days
//    (up to half a day's wage), and costs two Talika-8 rows at an old wage of 318 instead of 365.
let rows = 0;
for (const [k, m] of Object.entries(N)) {
  if (["campa", "campai", "rdf", "rdbf", "anr", "pwc", "wsm", "smc", "nursery"].includes(k)) continue;
  const e = estimate(N, { model: k, area: 1, density: m.plants, fence: m.fence, wage: 365, esc: 0, fy: 2026 });
  e.years.forEach((y, i) => {
    let old = 0;
    for (const r of y.rows) if (r.amt !== undefined && !r.hid) {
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

// 2b. Sanctioned first-year estimates of 01.10.2026, rebuilt by entering each site's own quantities and rates.
const row = t => { const i = N.campa.years[0].findIndex(r => r.d?.includes(t)); assert(i > 0, t); return "0." + i; };
const year1 = (area, fence, edits) => estimate(N, { model: "campai", area, density: 1000, fence, wage: 363, esc: 5, fy: 2026, ny: 1, ov: Object.fromEntries(Object.entries(edits).map(([t, v]) => [row(t), v])) }).years[0].total;
const on = (q, r) => ({ off: false, ...(q && { q }), ...(r && { r }) });
const five = year1(5, 1440, { "इनेमल": { q: 230.4 }, "ठूंठ ड्रेसिंग – 20": { q: 1.0985 }, "क्षेत्र की सफाई": { q: 2 }, "मिट्टी परीक्षण": { off: true }, "उपजाऊ मिट्टी": { q: 160, r: 325 },
  "Invasive": on(2), "झाड़ियों": on(1), "स्टैगर्ड": on(5, 2090.8), "रेसिस्टिविटी": on(), "बोरवेल": on(), "पंप स्थापना": on(1, 250000) });
assert(Math.abs(five - 1860759) <= 3, "5 ha site: " + five);
// 32 ha: the sanctioned sheet adds up to 1,15,98,117 but prices plants at Rs 6 each and staking for 1,000 pits only; both corrected here.
const big = year1(32, 3689, { "सीमेंट कांक्रीट": { q: 60.89, r: 4550 }, "क्षेत्र की सफाई": { q: 10 }, "मिट्टी परीक्षण": { r: 6400 }, "गड्ढा खुदाई": { o: 3 }, "उपजाऊ मिट्टी": { q: 3456, r: 350 }, "अग्नि सुरक्षा": { q: 12800 }, "साइनबोर्ड": { r: 15000 },
  "Invasive": on(8.8), "झाड़ियों": on(5.6), "स्टैगर्ड": on(), "रेसिस्टिविटी": on(3), "बोरवेल": on(3), "पंप स्थापना": on(3, 485000), "प्रशिक्षण": on(0, 3300), "आस्था": on(1, 2829654) });
assert(Math.abs(big - (11598117 + (836352 - 230400) + (40656 - 1271))) <= 3, "32 ha site: " + big);
// 1.4 ha: years 5 to 9 as sanctioned, to the rupee.
assert.deepEqual(estimate(N, { ...st, area: 1.4, fence: 440, ov: {} }).years.slice(4, 9).map(y => y.total), [25219, 26270, 24591, 25537, 26482]);
// Optional heads cost nothing and leave no heading behind until added.
const plain = estimate(N, { ...st, area: 10, fence: 0, ov: {} }).years[0].rows;
assert(plain.filter(r => r.opt && !r.hid).length === 5 && plain.filter(r => r.opt).every(r => r.off && r.amt === 0) && plain.filter(r => r.s).at(-1).off);
// Borewell, water test and pump make it an irrigated plantation: never in the unirrigated one, even if asked for, and there from the start in the other. Nothing else differs.
const wet = ["रेसिस्टिविटी", "बोरवेल", "पंप स्थापना"].map(row), both = ["campa", "campai"].map(model => estimate(N, { ...st, model, area: 10, fence: 0, ov: model === "campa" ? Object.fromEntries(wet.map(id => [id, { off: false }])) : {} }));
assert(both[0].years[0].rows.filter(r => wet.includes(r.id)).every(r => r.hid && r.off && !r.amt)); assert.deepEqual(both[1].years[0].rows.filter(r => wet.includes(r.id)).map(r => r.amt), [6000, 150000, 450000]);
assert.equal(both[1].years[0].total - both[0].years[0].total, 606000);
// Watering and pump upkeep in years 2 to 5 of the irrigated one only, as Talika 8 a year later: 5, 9+10, 6+5, 6+5 waterings of every plant at 1.82 days per 1,000 plants, pump ₹4,000 then ₹3,000/ha.
const extra = both[1].years.map((y, i) => y.total - both[0].years[i].total), wet2 = i => both[1].years[i].rows.filter(r => r.after !== undefined && r.d && !r.hid && i > 0);
[[1, [5], 0], [2, [9, 10], 4000], [3, [6, 5], 3000], [4, [6, 5], 3000]].forEach(([i, n, p]) => {
  const w = wet2(i); assert.deepEqual(w.map(r => r.qty), [...n.map(x => x * 10), ...(p ? [10] : [])]); assert(w.every(r => r.rate === (r.qty === 10 && p ? p : 1.82)));
  assert(Math.abs(extra[i] - w.reduce((s, r) => s + r.amt, 0) * (1 + .05 * i)) <= 2, "watering year " + (i + 1));   // rates rise 5% a year
});
assert(extra.slice(5).every(x => x === 0));
const y2 = both[1].years[2].rows, wi = y2.findIndex(r => r.s === "पानी सिंचाई कार्य"); assert(y2[wi + 4].s.startsWith("सुरक्षा एवं अन्य"));

// Spacing typed on the form goes into the row text. Weeding and staking are paid by spacing, everything else by the number of plants.
const isWeed = r => /^PCCF.* 4\.11\./.test(r.c || "") && r.d.includes("निंदाई"), weeds = (e, i) => e.years[i].rows.filter(r => isWeed(r) && !r.off), cost = a => a.reduce((t, r) => t + r.amt, 0);
const sp = estimate(N, { ...st, area: 10, fence: 0, ov: {}, p33: 6000, p22: 10000 }), one = estimate(N, { ...st, area: 10, fence: 0, ov: {}, density: 1600 });
assert(sp.plants === 16000 && sp.years[0].rows.some(r => r.d?.includes("3×3 एवं 2×2 मी. अंतराल")));
const stake = e => e.years.flatMap(y => y.rows).filter(r => /^PCCF (Rate )?1\.4\./.test(r.c || "") && !r.off).map(r => [r.c, r.qty, r.rate, r.amt]);
assert.equal(one.years[0].sum - sp.years[0].sum, stake(one)[0][3] - stake(sp)[0][3] - stake(sp)[1][3]);
[1, 2, 3].forEach(i => assert.equal(one.years[i].sum - sp.years[i].sum, cost(weeds(one, i)) - cost(weeds(sp, i))));
// Compartment 1001: 12,000 mixed, 10,000 teak, 4,000 adopted. Weeding of a full year as in the division's estimate; the CAMPA format has no third weeding in year 4.
const c1001 = { ...st, area: 26, fence: 3626, ny: 5, ov: {}, p33: 12000, p22: 10000, p55: 4000 };
for (const model of ["campa", "campai"]) {
  const e = estimate(N, { ...c1001, model }), w = i => weeds(e, i);
  assert.equal(e.plants, 22000); assert.equal(e.adopt, 4000);
  for (const i of [1, 2]) { assert.equal(cost(w(i)), 413820); assert.deepEqual(w(i).map(r => [r.c.slice(5), r.qty, r.rate]), [["4.11.1.2", 12000, 1.2], ["4.11.1.1", 10000, 1.1], ["4.11.1.4", 4000, 1.4], ["4.11.2.2", 12000, 2], ["4.11.2.1", 10000, 1.2], ["4.11.2.4", 4000, 4], ["4.11.3.2", 12000, 1.2], ["4.11.3.1", 10000, 1.1], ["4.11.3.4", 4000, 1.4]]); }
  assert.equal(cost(w(3)), 301290); assert(w(1).every(r => r.lock));
  const at = (i, t) => e.years[i].rows.find(r => r.d?.startsWith(t) && !r.off);
  assert.equal(at(1, "अंगीकरण").amt, 20328); assert.equal(at(1, "अनुश्रवण").amt, 46800); assert.equal(at(2, "अनुश्रवण").amt, 70200);      // all as printed for 1001
  assert.equal(at(1, "एन.पी.के.").qty, 3300); assert.equal(at(2, "एन.पी.के.").qty, 3900); assert.equal(at(2, "वर्मी").qty, 15600);
}
// Staking as printed for 1001 (15,246 + 9,983), in every plantation table; the teak table prints its own 2×2 amount at 1.00.
for (const model of ["campa", "campai", "t8", "t9", "t12"]) assert.deepEqual(stake(estimate(N, { ...c1001, model })), [["PCCF 1.4.3", 12000, 3.5, 15246], ["PCCF 1.4.2", 10000, 2.75, 9983]]);
assert.deepEqual(stake(estimate(N, { ...c1001, p33: 0 })).map(r => r[2]), [2.75]); assert.deepEqual(stake(estimate(N, { ...c1001, model: "t10", ny: 3 })).map(r => r[2]), [1, 3.5]);
// Only one spacing: one set of weeding rows. Without counts nothing of this shows, and adopted plants alone take 400 to a hectare out of the planting.
assert.deepEqual(weeds(estimate(N, { ...c1001, p33: 0, p55: 0 }), 1).map(r => r.rate), [1.1, 1.2, 1.1]);
assert.deepEqual(weeds(estimate(N, { ...c1001, p33: 0, p22: 0, p55: 0 }), 1).map(r => r.rate), [1.2, 2, 1.2]);
assert.equal(estimate(N, { ...c1001, p33: 0, p22: 0 }).plants, 16000); assert.equal(estimate(N, { ...c1001, model: "t9" }).adopt, 0);
assert.deepEqual(weeds(estimate(N, { ...c1001, model: "t10", ny: 3, p22: 0 }), 0).map(r => r.rate), [1.2, 2, 1.2]);      // the teak table with mixed plants at 3×3

// 2c. Choosing a specification gives the sanctioned or printed figure, and rows that depend on it follow.
const pickRow = (t, label) => { const r = N.campa.years[0][+row(t).slice(2)], i = r.o.findIndex(x => x.t.startsWith(label)); assert(i > 0, label); return { [row(t)]: { o: i } }; };
const y1 = (area, fence, ov) => estimate(N, { ...st, area, fence, ov }).years[0].rows.filter(r => r.d), amt = (rows, t) => rows.find(r => r.d.includes(t));
assert.equal(amt(y1(1.4, 440, pickRow("चैनलिंक जाली क्रय", "50×50")), "चैनलिंक जाली क्रय").amt, 285817);
const pit60 = y1(32, 3689, pickRow("गड्ढा खुदाई", "60×60×60"));
assert.deepEqual([amt(pit60, "गड्ढा खुदाई").amt, amt(pit60, "उपजाऊ मिट्टी").qty], [1393920, 3456]);
const rcc = y1(5, 100, pickRow("पोल क्रय", "आर.सी.सी."));
assert.deepEqual([amt(rcc, "पोल क्रय").amt, amt(rcc, "सीमेंट कांक्रीट (20").qty], [13200, 2.928]);
assert(amt(y1(5, 1000, pickRow("चैनलिंक जाली क्रय", "कांटातार")), "इनेमल").off);
for (const m of Object.values(N)) for (const y of m.years) y.forEach(r => { if (r.f !== undefined) { const [a, b] = r.f.split("."); assert.equal(r.o.length, m.years[a][b].o.length); }; });

// 2d. RDF: Talika 3B, 3C and 3A at 100 ha give the printed yearly totals; then a coupe of 112 ha with its own counts.
const rdfAt = (id, label) => ({ [id]: { o: N.rdf.years[id[0]][+id.slice(2)].o.findIndex(x => x.t.includes(label)) } });
const rr = (y, t) => { const i = N.rdf.years[y].findIndex(r => r.d?.includes(t)); assert(i > 0, t); return `${y}.${i}`; };
const rdf = (area, fence, ov) => estimate(N, { model: "rdf", area, density: 0, fence, wage: 365, esc: 0, fy: 2026, ov });
const wall = rr(1, "कड़ी मिट्टी में खुदाई");
for (const [label, printed] of [["1डी", [51100, 3235108.78, 338537.5, 505402.94, 246375, 257325]], ["1ए", [51100, 3182820.32, 343100, 502788.52, 246375, 257325]], ["1सी", [51100, 1907685.38, 343100, 439031.77, 246375, 257325]]])
  rdf(100, 0, rdfAt(wall, label)).years.forEach((y, i) => assert(Math.abs(y.total - printed[i]) <= 2, `RDF ${label} year ${i + 1}: ${y.total} vs ${printed[i]}`));
const stump = rr(1, "ठूंठ ड्रेसिंग"), trench = rr(1, "भू-जल संरक्षण कार्य (");
const coupe = rdf(112, 9000, { [stump]: { ...rdfAt(stump, "गोलाई")[stump], q: 1984 }, [rr(1, "31–40")]: { q: 1550 }, [rr(1, "41–50")]: { q: 1550 }, [rr(1, "51–60")]: { q: 224 }, [rr(1, "61–90")]: { q: 672 },
  [trench]: { ...rdfAt(trench, "कंटूर")[trench], q: 4950 }, [rr(1, "ए-फ्रेम")]: { q: 24750 } });
const cr = coupe.years[1].rows.filter(r => r.amt > 0), total = t => cr.filter(r => t.test(r.d)).reduce((a, r) => a + r.amt, 0);
assert(Math.abs(total(/गोलाई \d\d–/) - 78964) <= 2); assert(Math.abs(total(/ट्रेंच/) - 302631) <= 2); assert.equal(total(/अवरोधक/), 2069550);
assert.deepEqual(coupe.years.map(y => y.fy), ["2026-27", "2026-27", "2027-28", "2028-29", "2029-30", "2030-31"]);
for (const ha of [4, 7.15, 45, 112]) assert(Math.abs(rdf(ha, 0, {}).years[0].total - 511 * ha) < 6, "fixed survey budget at " + ha);
assert(warnings(N.rdf, { model: "rdf", area: 112, fence: 9000 }).some(([k]) => k === "note"));

// 2e. RDBF: Talika 4 at 100 ha, then the 88.44 ha coupe sanctioned in April 2026 (4,621 clumps, 1,500 of them small).
const rb = (y, t) => { const i = N.rdbf.years[y].findIndex(r => r.d?.includes(t)); assert(i > 0, t); return `${y}.${i}`; };
const rdbf = (area, density, ov) => estimate(N, { model: "rdbf", area, density, fence: 0, wage: 365, esc: 0, fy: 2026, ov });
rdbf(100, 100, {}).years.forEach((y, i) => assert(Math.abs(y.total - [51100, 1825000, 307968.75, 257325][i]) <= 2, `RDBF year ${i + 1}: ${y.total}`));
const bt = rb(1, "भू-जल संरक्षण कार्य ("), md = amt => ({ r: amt / 365 / 88.44 });
const sanc = rdbf(88.44, 52.25, { [rb(0, "सैम्पल प्लॉट")]: { q: 8.844 }, [rb(3, "ग्रिड प्वाइंट")]: { q: 8.844 }, [rb(1, "1.5 मी. तक")]: { q: 1500 },
  [bt]: { o: 1, q: 732 }, [rb(1, "ए-फ्रेम")]: { q: 3660 }, [rb(1, "0.60 मी. तक")]: on(210), [rb(1, "0.61 से")]: on(126), [rb(1, "सुरक्षा तथा")]: { q: 341640 / 365 / 6 }, [rb(1, "अन्य आकस्मिक")]: md(110000) });
assert.equal(sanc.years[1].rows.find(r => r.d?.startsWith("1.5 मी. से अधिक")).qty, 3121);
// Year 4 was printed 22 rupees short on contingencies (66.33 man-days x 365).
for (const [i, t] of [[0, 45193], [1, 1322973], [3, 227556 + 22]]) assert(Math.abs(sanc.years[i].total - t) <= 5, `sanctioned RDBF year ${i + 1}: ${sanc.years[i].total} vs ${t}`);
assert.deepEqual([40, 60, 120].map(density => warnings(N.rdbf, { model: "rdbf", area: 10, density, grid: { plot: 0, n: [[1]] } }).map(w => w[0]).join()), ["stop", "", "note"]);
assert.equal(warnings(N.rdbf, { model: "rdbf", area: 10, density: 60 }).length, 1);      // clumps not taken from the survey: said

// 2f. ANR: Talika 2B, 2C and 2A at 100 ha, then the division's own 2026-27 estimate for a 159.54 ha coupe with CPT/CPW.
const an = (y, t) => { const i = N.anr.years[y].findIndex(r => r.d?.includes(t)); assert(i > 0, t); return `${y}.${i}`; };
const anr = (area, fence, ov) => estimate(N, { model: "anr", area, density: 0, fence, wage: 365, esc: 0, fy: 2026, ov });
const cpt = an(0, "साधारण मिट्टी में खुदाई");
[[2244805.98, 259636.42], [2212628.47, 258027.55], [1427930.04, 218792.63]].forEach(([y1, y4], k) =>
  anr(100, 0, { [cpt]: { o: k + 1 } }).years.forEach((y, i) => assert(Math.abs(y.total - [y1, 383250, 408800, y4, 208050, 366825][i]) <= 2, `ANR fence ${k + 1} year ${i + 1}: ${y.total}`)));
const ls = amt => ({ r: amt / 365 / 159.54 });      // contingencies were entered there as lump sums
const ours = anr(159.54, 10370, { [an(0, "सैम्पल प्लॉट")]: { q: 16 }, [an(2, "ग्रिड प्वाइं")]: { q: 16 }, [an(5, "ग्रिड प्वाइंट")]: { q: 16 }, [an(0, "ठूंठ ड्रेसिंग")]: { o: 1, q: 2991 }, [an(0, "41–50")]: { q: 1994 }, [an(0, "क्लीनिंग")]: { q: 16 }, [an(0, "अन्य आकस्मिक")]: ls(87444),
  [an(1, "अन्य आकस्मिक")]: ls(52701), [an(2, "अन्य आकस्मिक")]: ls(43624), [an(5, "अन्य आकस्मिक")]: ls(43624), [an(3, "अन्य आकस्मिक")]: ls(96859), [an(4, "अन्य आकस्मिक")]: ls(14558) });
// Year 1 includes its separate fencing sheet; stump rates there were rounded to the paisa (9.13 for 9.125).
[1003630 + 2100703, 611438, 652200, 414223, 331922, 585233].forEach((t, i) => assert(Math.abs(ours.years[i].total - t) <= 20, `own ANR year ${i + 1}: ${ours.years[i].total} vs ${t}`));
assert.deepEqual(ours.years.map(y => y.fy), ["2026-27", "2027-28", "2028-29", "2029-30", "2030-31", "2031-32"]);
// Trenches instead of the lump sum: A-frame line appears, and the cost stays within the norm of 3 man-days/ha.
const tr = anr(100, 0, { [an(0, "भू-जल संरक्षण कार्य (")]: { o: 1 } }).years[0], lump = anr(100, 0, {}).years[0];
assert(tr.rows.find(r => r.d?.includes("ए-फ्रेम")).amt > 0 && tr.total <= lump.total && tr.total > lump.total * .99);

// 2g. PWC and watershed: Talika 5 at 100 ha, then a coupe sanctioned in 2026-27 (184.38 ha surveyed, 175.59 ha worked, structures counted).
const pw = (y, t) => { const i = N.pwc.years[y].findIndex(r => r.d?.includes(t)); assert(i > 0, t); return `${y}.${i}`; };
const pst = (area, ov) => ({ model: "pwc", area, density: 0, fence: 0, wage: 365, esc: 0, fy: 2026, ov }), pwc = (area, ov) => estimate(N, pst(area, ov));
pwc(100, {}).years.forEach((y, i) => assert(Math.abs(y.total - [51100, 430700, 45351.25, 38325][i]) <= 1, `PWC year ${i + 1}: ${y.total}`));
assert.deepEqual(N.wsm.years, N.pwc.years);
// SMC: Talika 6 at 100 ha, and each year's budget; work listed structure by structure carries its 5% upkeep into year 3.
const sm = (area, ov) => estimate(N, { ...pst(area, ov), model: "smc" }), sr = (y, t) => `${y}.${N.smc.years[y].findIndex(r => r.d?.includes(t))}`;
sm(100, {}).years.forEach((y, i) => assert(Math.abs(y.total - [51100, 825812.5, 83493.75, 50370][i]) <= 1, `SMC year ${i + 1}: ${y.total}`));
const counted = sm(100, { [sr(1, "भू-जल संरक्षण कार्य (")]: { o: 1, q: 200 }, [sr(1, "गेबियन")]: { off: false, q: 1 } });
assert(Math.abs(counted.secs["1.0"] - (200 * 5.074 * 365 + 172455)) < 2); assert(Math.abs(counted.years[2].rows[2].amt - counted.secs["1.0"] * .05) < 1);
const lsp = amt => ({ r: amt / 365 / 175.59 }), pov = { [pw(0, "सीमांकन")]: { q: 184.38 }, [pw(0, "सैम्पल")]: { q: 18 }, [pw(0, "मानचित्र")]: { q: 17304 / 365 / .25 },
  [pw(1, "भू-जल संरक्षण कार्य (")]: { o: 1, q: 40 }, [pw(1, ") 6 मी.")]: { q: 40 }, [pw(1, "कंटूर स्टोन")]: { q: 325 }, [pw(1, "स्टैगर्ड")]: { off: true }, [pw(1, "अन्य आकस्मिक")]: lsp(74993),
  [pw(2, "रखरखाव")]: { o: 1 }, [pw(2, "अन्य आकस्मिक")]: lsp(35009), [pw(3, "ग्रिड प्वाइंट")]: { q: 18 }, [pw(3, "अन्य आकस्मिक")]: lsp(47541) };
pwc(175.59, pov).years.forEach((y, i) => assert(Math.abs(y.total - [94218, 756266, 79718, 67251][i]) <= 3, `sanctioned PWC year ${i + 1}: ${y.total}`));
// The limit note appears only when the structures differ from the norm, and upkeep follows the structures.
assert.equal(warnings(N.pwc, pst(175.59, {})).length, 0); assert(warnings(N.pwc, pst(175.59, pov)).some(w => w[0] === "note" && w[1].includes("अधिक")));
assert(warnings(N.pwc, pst(175.59, { [pw(1, "भू-जल संरक्षण कार्य (")]: { o: 1, q: 1 } }))[0][1].includes("शेष"));

// 2h. How the ranges actually prepare them. Fencing-only RDF: 7.15 ha, nothing to treat, 1,028.6 m all in soft soil.
const R0 = { model: "rdf", area: 0, total: 7.15, density: 0, fence: 1028.6, wage: 365, esc: 0, fy: 2026, from: 1, ny: 2 };
const only = estimate(N, { ...R0, ov: { [wall]: { q: 0 }, [rr(1, "नरम मिट्टी में खुदाई")]: { q: 1028.6 }, [rr(1, "पत्थर दीवार (")]: { q: 0 }, [rr(0, "सैम्पल प्लॉट")]: { q: .715 } } });
[3654, 187720].forEach((t, i) => assert(Math.abs(only.years[i].total - t) <= 3, "fencing-only RDF: " + only.years[i].total)); assert.equal(only.perHa, 511 + 26255);
assert(only.years[1].rows.filter(r => r.by === "ha").every(r => r.off)); assert.equal(only.years[1].lines.length, 1);
// 105.33 ha enclosed, 30.31 ha treated, survey and work in different years: norm ceiling of each year as in the sanctioned sheet.
const R1 = { ...R0, area: 30.31, total: 105.33, fence: 8302, ny: 6, same: false, ov: {} }, g1 = estimate(N, R1), l1 = limits(N, R1);
assert.deepEqual(g1.years.map(y => y.fy), ["2026-27", "2027-28", "2028-29", "2029-30", "2030-31", "2031-32"]);
assert.equal(g1.years[0].rows[1].qty, 105.33); assert(Math.abs(l1[1].main - 184755) <= 3 && Math.abs(l1[3].main / 30.31 - 5054) <= 1 && Math.abs(l1[1].fen / 105.33 - 26255) <= 1, "ceilings: " + l1);
assert.deepEqual(g1.years[1].lines.map(l => l.ha), [30.31, 105.33]);
// One later year alone: year 5 of a running coupe (8.71 ha) in 2026-27, at that year's wage without escalation.
const R5 = { ...R0, area: 8.71, total: 0, fence: 0, from: 5, ny: 5, esc: 5, ov: {} }, y5 = estimate(N, R5);
assert.deepEqual(y5.years.map(y => [y.i, y.fy, y.pct]), [[4, "2026-27", 0]]); assert(Math.abs(limits(N, R5)[0].main - 21461) <= 3);
assert.equal(warnings(N.rdf, R5).length, 0); assert.equal(estimate(N, { ...pst(52.74, {}), from: 3, ny: 3 }).years[0].rows.find(r => r.pct).amt, 8759);
// Fixed yearly budget: an estimate left as the norms have it never crosses it, at any area, fence type or wage.
const stops = x => warnings(N[x.model], x).filter(w => w[2]).length;
for (const k of ["rdf", "anr", "rdbf", "pwc", "wsm", "smc"]) for (const area of [.7, 7.15, 62.98, 175.59]) for (const wage of [355, 365]) {
  const q = { model: k, area, density: N[k].plants, fence: 0, wage, esc: 0, fy: 2026, ov: {} };
  assert.equal(stops(q), 0, `${k} ${area}`);
  N[k].years.forEach((rows, y) => rows.forEach((r, i) => { if (r.by === "fence" && r.o && r.f === undefined) r.o.forEach((_, o) => assert.equal(stops({ ...q, ov: { [`${y}.${i}`]: { o } } }), 0, `${k} fence ${o} at ${area}`)); }));
}
// Yearly budgets per hectare used throughout the division in 2026-27.
const perHa = k => limits(N, { model: k, area: 100, density: N[k].plants, wage: 365, fy: 2026 }).map(l => Math.round(l.main / 100));
assert.deepEqual([perHa("rdf"), perHa("anr"), perHa("pwc")], [[511, 6096, 3431, 5054, 2464, 2573], [6291, 3833, 4088, 2596, 2081, 3668], [511, 4307, 454, 383]]); assert.deepEqual(perHa("smc"), [511, 8258, 835, 504]);
// Crossing it stops the estimate: too much fence, an added row, too many structures. A lower contingency brings it back.
const R7 = { ...R1, area: 60, total: 0, fence: 0 }, cont = rr(1, "अन्य आकस्मिक");
assert.equal(stops({ ...R7, fence: 7000 }), 2); assert.equal(stops({ ...R7, extra: { 4: [{ id: 1, d: "x", u: "नग", q: 1, rs: 500, md: 0, per: 1, rl: "₹" }] } }), 1);
const more = { [rr(1, "सघन जड़")]: { q: 12 } }; assert.equal(stops({ ...R7, ov: more }), 1); assert.equal(stops({ ...R7, ov: { ...more, [cont]: { r: 1.2 } } }), 1); assert.equal(stops({ ...R7, ov: { ...more, [cont]: { r: .9 } } }), 0);
// The coupe of 4,621 clumps went over: security and contingencies above the norm, with its own clump sizes allowed for.
const sb = { model: "rdbf", area: 88.44, density: 52.25, wage: 365, fy: 2026, ov: { [rb(1, "1.5 मी. तक")]: { q: 1500 } } }, sl = limits(N, sb)[1].main;
assert(Math.abs(sanc.years[1].total - sl - 147956 - 61579) < 150, "RDBF over by " + (sanc.years[1].total - sl)); assert.equal(stops(sb), 0);
// RDBF by the grid point survey: 5 points of 804 sq m hold 20 clumps, 8 of them small; one size was written in cm and is told.
const { clumps, CLUMP, stumps } = require("./calc.js");
{ const cs = { ...sb, density: 100, ov: { [rb(1, "1.5 मी. से अधिक")]: { q: 7 } }, grid: { plot: 0, g: [["1.2, 1.5", "1.6", "2", ""], ["0.9 1", "३ 2.5 1.8", "", ""], ["0", "", "", ""], ["1.4,1.1", "2 2 2 2", "", ""], ["1.3 1.0", "1.7", "150", "2.2"].map((t, i) => i === 1 ? "1.7 1.9" : t)], n: [] } };
assert.equal((4 * Math.PI * 64 / 10000).toFixed(4), String(CLUMP.plots[0].ha)); clumps(N.rdbf, cs);
const cr = estimate(N, cs).years[1].rows.filter(r => r.by === "plant").map(r => r.qty), cn = stumps(cs);
assert.deepEqual([cn.sum, cn.out, cn.plots], [[8, 12], 1, 5]); assert(Math.abs(cs.density - 20 / (5 * .0804)) < 1e-9);
assert.deepEqual(cr, [Math.round(cs.density * 88.44), Math.round(8 / .402 * 88.44), cr[0] - cr[1]]); assert.equal(stops(cs), 0);
cs.grid.g = []; clumps(N.rdbf, cs); assert.deepEqual([cs.density, cs.ov], [100, {}]); }      // survey taken back
// Norm rates are locked, also in older files; contingencies and rows priced from a site design stay open. No escalation on a fixed budget.
const lock = estimate(N, { ...R7, esc: 5, ov: { [rr(1, "सघन जड़")]: { r: 99 }, [cont]: { r: .5 } } }), L = lock.years[1].rows;
assert.deepEqual([L.find(r => r.d?.includes("सघन जड़")).rate, L.find(r => r.d?.startsWith("अन्य आकस्मिक")).rate, lock.years[3].pct], [9, .5, 0]);
assert(estimate(N, { ...base0(), ov: { "0.1": { r: 1 } } }).years[0].rows[1].rate !== 1);
function base0() { return { model: "t9", area: 10, density: 1100, fence: 0, wage: 365, esc: 0, fy: 2026 }; }

// Nursery: Talika 15A, 15B and 15C at 50,000 plants; then the division's own projects of 1,00,000 plants at wage 363 and 300, and 44,190 at 363.
const nur = (area, wage, ov = {}) => ({ model: "nursery", area, density: 0, fence: 0, wage, esc: 5, fy: 2026, ov });
for (const [n, w, t] of [[50000, 365, [250924.5, 883386.55, 136735]], [100000, 363, [500849.9, 1760427.1, 272114]], [200000, 300, [938756.5, 3121056.2, 458800]], [44190, 363, [221325.57, 777932.74, 120247.18]], [5059, 363, [25337.71, 89063.4, 13767.38]]]) {
  const e = estimate(N, nur(n, w)); e.years.forEach((y, i) => assert(Math.abs(y.total - t[i]) <= 12, `nursery ${n} part ${i + 1}: ${y.total}`));
  assert.deepEqual(e.years.map(y => y.fy), ["2026-27", "2026-27", "2027-28"]); assert.equal(stops(nur(n, w)), 0);
}
const extraMoney = N.nursery.years[0].findIndex(r => r.d.startsWith("अन्य आकस्मिक")); assert.equal(stops(nur(50000, 365, { ["0." + extraMoney]: { r: .9 } })), 1);
assert.equal(estimate(N, { ...nur(50000, 365), from: 2, ny: 2 }).years[0].fy, "2026-27");

// Soil-moisture work of RDF, RDBF, ANR and CAMPA can list structures as PWC does: same rows, rates and amounts, under the choice, and gone when it is undone.
const pq = [200, 12, 30, 400], pwo = { [pw(1, "भू-जल संरक्षण कार्य (")]: { o: 1, q: pq[0] }, "1.2": { q: pq[1] }, "1.3": { q: pq[2] }, "1.4": { q: pq[3] }, "1.7": { off: false, q: 1 } }, asPwc = pwc(300, pwo).years[1].rows.slice(1, 9);
for (const k of ["campa", "campai", "rdf", "anr", "rdbf"]) {
  const part = r => r.when && r.c !== "PCCF 3.1.6", y = N[k].years.findIndex(rows => rows.some(part)), rows = N[k].years[y], list = rows.flatMap((r, i) => part(r) ? [i] : []), [my, mi] = rows[list[0]].when.split("."), main = `${my}.${mi}`, is = rows[list[0]].is;
  assert.equal(+my, y); assert.deepEqual(list, [...Array(7)].map((_, i) => rows.length - (k.startsWith("campa") ? 8 : 7) + i));      // the 2×2 staking row came later
  const ov = { [main]: { o: is, q: pq[0], off: false } }; [1, 2, 3].forEach(i => ov[`${y}.${list[i - 1]}`] = { q: pq[i] }); ov[`${y}.${list[5]}`] = { off: false, q: 1 };
  const base = { model: k, area: 300, density: N[k].plants, fence: 0, wage: 365, esc: 0, fy: 2026 }, shown = estimate(N, { ...base, ov }).years[y].rows, at = shown.findIndex(r => r.id === main);
  assert.deepEqual(shown.slice(at, at + 8).map(r => [r.d, r.rate, r.amt]), asPwc.map(r => [r.d, r.rate, r.amt]), k);
  assert(estimate(N, { ...base, ov: { ...ov, [main]: {} } }).years[y].rows.filter(part).every(r => r.hid && r.off && !r.amt));
}

// Grid point survey: a coupe of 14 ha with five sample plots of 0.10 ha gives the stump numbers and amounts of its own count sheet.
const { PLOTS } = require("./calc.js"), G14 = [[8, 16, 8, 4, 0], [25, 6, 4, 5, 3], [6, 4, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
assert.deepEqual(stumps({ area: 14, grid: { plot: 1, n: G14 } }).all, [1092, 728, 336, 252, 84]);
const gst = { model: "rdf", area: 14, density: 0, fence: 0, wage: 365, esc: 0, fy: 2026, grid: { plot: 1, n: G14 }, ov: { "1.3": { o: 1 } } }, gr = estimate(N, gst).years[1].rows.filter(r => r.c === "PCCF 3.1.6");
assert.deepEqual(gr.map(r => [r.qty, r.amt]), [[1092, 9965], [728, 7972], [336, 4906], [252, 4599], [84, 2146]]); assert.equal(stops(gst), 0);
// ANR coupe of 159.54 ha, 16 grid points with 3 + 2 live stumps. Its own count sheet has 2,991 and 1,994, taking the four circles as 100 sq m in place of 98.5.
const ast = { model: "anr", area: 159.54, density: 0, fence: 0, wage: 365, esc: 0, fy: 2026, ov: { "0.3": { o: 1 } }, grid: { plot: 0, n: Array.from({ length: 16 }, (_, i) => [+[0, 2, 7].includes(i), 0, +[0, 4].includes(i), 0, 0]) } };
const live = estimate(N, ast).years[0].rows.filter(r => r.c === "PCCF 3.1.6").map(r => r.qty);
assert.deepEqual(live, [3037, 0, 2025, 0, 0]); assert(Math.abs(live[0] * .985 - 2991) <= 1 && Math.abs(live[2] * .985 - 1994) <= 1);
// The choices a new estimate starts with are the count by girth class. SMC: 100 ha, 10 grid points with 2 + 1 stumps, in the second year.
const START = eval("(" + require("fs").readFileSync("app.js", "utf8").match(/const START = (.*);/)[1] + ")");
for (const k in START) for (const [id, v] of Object.entries(START[k])) assert.equal(N[k].years[id.split(".")[0]][id.split(".")[1]].o[v.o].c, "PCCF 3.1.6", k);
const sst = { ...ast, model: "smc", area: 100, ov: START.smc, grid: { plot: 0, n: Array.from({ length: 10 }, (_, i) => [+(i < 2), 0, +(i === 5), 0, 0]) } };
assert.deepEqual(estimate(N, sst).years[1].rows.filter(r => r.c === "PCCF 3.1.6").map(r => [r.qty, r.amt]), [[2030, 18524], [0, 0], [1015, 14819], [0, 0], [0, 0]]); assert.equal(stops(sst), 0);
// Survey form 5: four circles of 2.8 m radius, 98.5 sq m in the NFI manual. A blank line is not a surveyed point, a line of zeros is. A number typed in the row wins; the area basis ignores the survey.
assert.equal((4 * Math.PI * 2.8 ** 2 / 10000).toFixed(5), String(PLOTS[0].ha)); assert.equal(stumps({ area: 10, grid: { plot: 0, n: [[1, null, null, null, null], [null, null, null, null, null], [0, 0, 0, 0, 0]] } }).all[0], Math.round(10 / (2 * PLOTS[0].ha)));
assert.equal(estimate(N, { ...gst, ov: { "1.3": { o: 1, q: 50 } } }).years[1].rows.find(r => r.id === "1.3").qty, 50);
assert.equal(estimate(N, { ...gst, ov: {} }).total, estimate(N, { ...gst, grid: undefined, ov: {} }).total);

// Girths written per sub-plot sort themselves into classes, Hindi digits too; 20 cm and below and above 90 cm are left out and told. They come before typed numbers.
const byGirth = stumps({ area: 50, grid: { plot: 0, g: [["25, 34 48", "", "३०", "61/90"], ["0", "", "", ""], ["", "", "", ""], ["20 95 51", "", "", ""]], n: [[9, 9, 9, 9, 9], [], [], [], [1, 0, 0, 0, 0]] } });
assert.deepEqual([byGirth.rows, byGirth.out, byGirth.plots], [[[2, 1, 1, 0, 2], [0, 0, 0, 0, 0], null, [0, 0, 0, 1, 0], [1, 0, 0, 0, 0]], 2, 4]);
assert.equal(byGirth.all[0], Math.round(3 / (4 * 98.5) * 10000 * 50));
// The same forest, 178 stumps per hectare, gives the same estimate from either plot; the wrong plot for the count is told.
const thick = grid => warnings(N.rdf, { ...gst, fence: 1000, grid }).filter(w => w[1].startsWith("सर्वे से")).length;
assert.deepEqual([thick(gst.grid), thick({ plot: 0, n: G14 })], [0, 1]);
assert(Math.abs(stumps({ area: 14, grid: { plot: 0, n: [[178 * .00985, 0, 0, 0, 0]] } }).all[0] - stumps({ area: 14, grid: { plot: 1, n: [[17.8, 0, 0, 0, 0]] } }).all[0]) <= 1);
// Count by girth class chosen but nothing counted yet: said, not blocked. A survey that found no stumps is an answer.
const told = grid => warnings(N.rdf, { ...gst, fence: 1000, grid }).filter(w => w[1].startsWith("ठूंठ ड्रेसिंग")).length;
assert.deepEqual([told({ plot: 0, n: [] }), told({ plot: 0, n: [[0, 0, 0, 0, 0]] }), told(gst.grid)], [1, 0, 0]); assert.equal(stops({ ...gst, grid: { plot: 0, n: [] } }), 0);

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
console.log("ok:", rows, "norm rows, letter 3355, three sanctioned sites, RDF, ANR and PWC coupes, sample poles, edits and guards");
