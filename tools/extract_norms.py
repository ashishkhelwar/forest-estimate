"""Build norms.js from the division's 'Norms 2026 (Unicode, corrected).xlsx' (Talika 8-13)
plus the CAMPA-approved project format (letters 3353/3355, 01.10.2026).

usage: python3 tools/extract_norms.py "<path to workbook>"

Row: {c code, d description, q quantity per driver unit, by ha|plant|fence|fix, u unit,
      md man-days per `per` units, rs rupees per unit, per divisor, rl rate label, n note, opt = left out until the officer adds it,
      o list of specifications: t label + the fields it changes (first = default), f = follow the choice made on row f}
amount = q * driver * (md / per * wage + rs)
"""
import json, re, sys, warnings
import openpyxl
warnings.simplefilter("ignore")
F = sys.argv[1]
A, B = openpyxl.load_workbook(F), openpyxl.load_workbook(F, data_only=True)
WAGE = 365
clean = lambda s: re.sub(r"\s+([,।)])", r"\1", " ".join(str(s).split())).replace("प्रीस्ट्रेस्ड्", "प्रीस्ट्रेस्ड").replace("पौधा)े", "पौधा)").replace("स.ेमी.", "से.मी.").replace("अप्र्रैल", "अप्रैल").replace("र्मीटर", "मीटर").replace("खुदाइर्", "खुदाई").replace("व़िद्युत", "विद्युत").replace("मेंें", "में").replace("काबनिक", "कार्बनिक").replace("चारो ं", "चारों ")
UNIT = {"Hect.": "हे.", "Hect": "हे.", "ha": "हे.", "ha.": "हे.", "Plants": "पौधे", "पौधा": "पौधे", "Pits": "गड्ढे", "Kg": "कि.ग्रा.",
        "Kg.": "कि.ग्रा.", "Ltr.": "लीटर", "Mtr.": "मी.", "mt": "मी.", "Nos": "नग", "no": "नग", "Rm.": "र.मी.", "र.मीटर": "र.मी.",
        "मा.दि. प्रति हे.": "हे.", "प्रति कि.मी.": "कि.मी."}

LABEL = {"मा.दिवस/हे.": "मा.दि./हे.", "मा.दि/हे.": "मा.दि./हे.", "मा.दि/सैकड़ा": "मा.दि./सैकड़ा", "मा.दि./सै.": "मा.दि./सैकड़ा",
         "मा.दि. प्रति सौ पौधा": "मा.दि./सैकड़ा", "मा.दि/हजार": "मा.दि./हजार", "मा.दि/कि.मी.": "मा.दि./कि.मी.", "मा.दि/माह": "मा.दि./हे.", "मा.दि./माह": "मा.दि./हे.",
         "मा.दि/नग": "मा.दि./नग", "मा.दि/मी.": "मा.दि./नग", "मा.दि/सौ. र.मी.": "मा.दि./सौ र.मी.", "प्रति सौ.र.मी.": "मा.दि./सौ र.मी.", "दिवस प्रति माह": "मा.दि./माह",
         "रुपये/किलो": "₹/कि.ग्रा.", "रुपये/लि.": "₹/लीटर", "रुपये/पौधे": "₹/पौधा", "रुपये/गडढ़ा": "₹/गड्ढा", "रुपये/र.मी.": "मा.दि./र.मी.",
         "प्रति. हे.": "₹/हे.", "प्रति हेक्टे.": "₹/हे.", "मा.दि./हजार": "₹/हे."}   # last: T8 yr-4 pump upkeep, label misprinted

def talika(sheet, cols, plants, fence, years):
    """cols: no, code, desc, qty, unit, rate, label, md, amount"""
    a, b = A[sheet], B[sheet]
    no, code, desc, qty, unit, rate, label, mdc, amt = cols
    out, cur, checks = [], None, []
    for r in range(6, a.max_row + 1):
        g = lambda c: a[f"{c}{r}"].value
        v = lambda c: b[f"{c}{r}"].value
        head = next((str(g(c)).strip() for c in "ABC" if g(c)), "")
        if re.fullmatch(r"(प्रथम|द्वितीय|तृतीय|चतुर्थ|पंचम|षष्ठम) वर्ष", head):
            cur = []; out.append(cur); continue
        if isinstance(g(amt), str) and g(amt).startswith("=SUM") and cur:
            if not str(g(code) or "").strip() and len(out) > len(checks) and "सर्वेक्षण" not in head:
                checks.append(v(amt))
                if len(checks) == years: break
            continue
        d = g(desc)
        if cur is None or not d or isinstance(d, (int, float)) or clean(d).startswith("=") and not v(desc): continue
        d = clean(v(desc))
        if "कार्य विवरण" in d: continue
        if sheet == "8 Irri Mix" and d.startswith("ikuh"): d = "पानी सिंचाई कार्य"   # formula pointing at a Kruti Dev string
        if not isinstance(v(amt), (int, float)):
            cur.append({"s": re.sub(r" - \d+ .*प्रति.*$", "", d).rstrip(" :-")}); continue
        Q, N, P, T = v(qty), v(rate), v(mdc), v(amt)
        u = str(g(unit) or "").strip(); lb = clean(g(label) or "")
        row = {"c": clean(g(code) or "").replace("PCCF Norms", "PCCF Rate"), "d": d}
        mdbased = isinstance(g(mdc), str) and g(mdc).startswith("=")
        if u == "Times":                                   # irrigation: times x plants/1000
            row.update(q=round(P / 1.82 / plants, 9), by="plant", u="हजार पौधे×बार", md=1.82, rs=0, per=1, rl="मा.दि./हजार पौधा-बार")
        elif isinstance(g(rate), str) and "Fencing" in g(rate):
            row.update(q=Q / fence, by="fence", u="र.मी.", md=0.25, rs=round(N - 0.25 * WAGE, 4), per=1, rl="₹/र.मी.")
        elif not isinstance(Q, (int, float)) or N is None or not mdbased and not u:          # lump sum
            row.update(q=1, by="ha", u="हे.", md=0, rs=T, per=1, rl="₹/हे.")
        elif mdbased:
            per = next(x for x in (1, 100, 1000) if abs(Q * N / x - P) <= 0.51 and abs(Q * N / x - P) / P < .09)
            row.update(q=Q, by="ha", u=UNIT.get(u, u) or "हे.", md=N, rs=0, per=per, rl=lb)
        else:
            row.update(q=Q, by="ha", u=UNIT.get(u, u) or "हे.", md=0, rs=N, per=1, rl=lb)
        if row["by"] == "ha":
            if row["u"] in ("पौधे", "गड्ढे", "कि.ग्रा.", "लीटर"): row.update(q=round(row["q"] / plants, 9), by="plant")
            elif row["u"] == "र.मी.": row.update(q=row["q"] / fence, by="fence")
        row["rl"] = LABEL.get(row["rl"], row["rl"])
        row["x"] = round(T, 2)                             # printed norm amount, used only by the test
        if "Invasive" in d and row["c"] == "": row["c"] = "CAMPA Rate"
        cur.append(row)
    return out, checks

M = {}
def add(key, name, sub, base, plants, spacing, fence, cols, sheet, years, **kw):
    y, chk = talika(sheet, cols, plants, fence, years)
    assert len(y) >= years and len(chk) == years, (sheet, len(y), len(chk))
    M[key] = dict(name=name, sub=sub, base=base, plants=plants, spacing=spacing, fence=fence, wage=WAGE, esc=0, years=y[:years], printed=[round(c, 2) for c in chk], **kw)

STD, BAM = list("BCDLMNOPQ"), list("ABCKLMNOP")
add("t9", "असिंचित मिश्रित वृक्षारोपण", "तालिका-9", "हे.", 1100, "3×3 मी.", 85, STD, "9 Unirri Mix", 6, perim=1)
add("t8", "सिंचित मिश्रित वृक्षारोपण", "तालिका-8", "हे.", 1100, "3×3 मी.", 85, STD, "8 Irri Mix", 6, perim=1)
add("t13", "असिंचित बांस वृक्षारोपण", "तालिका-13", "हे.", 400, "5×5 मी.", 85, BAM, "13 Bamboo", 6, perim=1)
add("t12", "नदी तट वृक्षारोपण", "तालिका-12", "हे.", 1100, "3×3 मी.", 130, STD, "12 River Bank", 5)
add("t11", "सड़क किनारे वृक्षारोपण", "तालिका-11", "कि.मी.", 4000, "3×2 मी.", 4400, STD, "11 Road Side", 5)

# ---- Talika 10 teak: its own layout (D unit, E man-days or kg, F rate, G per hectare) ----
def teak():
    a, b = A["10 Teak"], B["10 Teak"]; out = []
    for lo, hi in ((13, 30), (35, 46), (50, 56)):
        cur = []; out.append(cur)
        for r in range(lo, hi + 1):
            d, e, t, u = a[f"C{r}"].value, b[f"E{r}"].value, b[f"G{r}"].value, str(a[f"D{r}"].value or "")
            if not d: continue
            d = clean(d); row = {"c": clean(a[f"B{r}"].value or ""), "d": d}
            if t is None: cur.append({"s": d.rstrip(" :-")}); continue
            if "रासायनिक खाद" in d: row.update(q=e / 2500, by="plant", u="कि.ग्रा.", md=0, rs=30, per=1, rl="₹/कि.ग्रा.")
            elif "स्टेकिंग" in d: row.update(q=1, by="plant", u="पौधे", md=1, per=1000, rs=0, rl="मा.दि./हजार")   # printed amount uses 1.00, rate column says 2.75
            elif "सैकड़ा" in u or "परिवहन" in d:
                row.update(q=round(t / WAGE / e * 100 / 2500, 6), by="plant", u="पौधे", md=e, per=100, rs=0, rl="मा.दि./सैकड़ा")
            elif "कि.मी." in u: row.update(q=round(t / WAGE / e * 1000, 3), by="ha", u="मी.", md=e, per=1000, rs=0, rl="मा.दि./कि.मी.")
            else: row.update(q=1, by="ha", u="हे.", md=round(t / WAGE, 4), per=1, rs=0, rl="मा.दि./हे.")
            row["x"] = round(t, 2); cur.append(row)
    return out
M["t10"] = dict(name="सागौन वृक्षारोपण", sub="तालिका-10", base="हे.", plants=2500, spacing="2×2 मी.", fence=0, wage=WAGE, esc=0, years=teak(),
                printed=[round(B["10 Teak"][f"G{r}"].value, 2) for r in (31, 47, 57)])

# ---- CAMPA-approved format: same items as the division's revised estimates (Oct 2026); years 11-20 from letter 3355 ----
def R(c, d, q, by, u, rate, rl, n=None):
    per = {"सैकड़ा": 100, "हजार": 1000, "कि.मी.": 1000}.get(rl.split("/")[-1], 1)
    md = rl.startswith("मा.दि.")
    return {"c": c, "d": d, "q": q, "by": by, "u": u, "md": rate if md else 0, "rs": 0 if md else rate, "per": per if md else 1, "rl": rl, **({"n": n} if n else {})}
S = lambda t: {"s": t}
surv = lambda r: R("Special Rate", "अनुश्रवण एवं मूल्यांकन – रोपित पौधों की ऊँचाई एवं गोलाई मापन (अक्टूबर व जनवरी), डाटा एनालिसिस एवं अभिलेखन", 1, "plant", "पौधे", r, "₹/पौधा")
repair = lambda: R("Special Rate", "फेंसिंग मरम्मत कार्य (5 प्रतिशत)", .05, "fence", "र.मी.", 264, "₹/र.मी.")
guard = lambda: R("Special Rate", "सुरक्षा श्रमिक – प्रत्येक 20 हे. हेतु एक श्रमिक, अप्रैल से मार्च (12 माह × 26 दिवस)", 15.6, "ha", "मा.दि.", 1, "मा.दि./दिवस")
cont = lambda r: R("Special Rate", "अन्य आकस्मिक व्यय – साइनबोर्ड, गेट आदि की मरम्मत/निरीक्षण पथ एवं चौकीदार हट का रखरखाव", 1, "ha", "हे.", r, "₹/हे.")
weed = lambda n=3: [R("PCCF 4.11.1.2", "प्रथम निंदाई एवं गुड़ाई – एक मीटर व्यास में (अर्धचन्द्राकार थाला सहित)", 1, "plant", "पौधे", 1.2, "मा.दि./सैकड़ा"),
    R("PCCF 4.11.2.2", "द्वितीय निंदाई एवं गुड़ाई – 1 मी. चौड़ी पट्टी में", 1, "plant", "पौधे", 2, "मा.दि./सैकड़ा"),
    R("PCCF 4.11.3.2", "तृतीय निंदाई एवं गुड़ाई – एक मीटर व्यास में", 1, "plant", "पौधे", 1.2, "मा.दि./सैकड़ा")][:n]
SAFE = S("सुरक्षा एवं अन्य आकस्मिक कार्य"); SURV = S("अनुश्रवण एवं मूल्यांकन"); FREP = S("फेंसिंग मरम्मत")
K = "कि.ग्रा."
Y = [[
 S("क्षेत्र सर्वेक्षण एवं परियोजना निर्माण"),
 R("PCCF 1.1.1", "क्षेत्र का सीमांकन – 3 मी. चौड़ी लाईन कटाई सफाई, जी.पी.एस. सर्वे कर के.एम.एल. फाईल तैयार करते हुए सीमा में खूँटा लगाना", 1, "ha", "हे.", .85, "मा.दि./हे."),
 R("PCCF 1.1.2", "वन संनिधि उपचार मानचित्र बनाना तथा उपचार वर्ग को मानचित्र पर अंकित कर प्रोजेक्ट रिपोर्ट तैयार करना", 1, "ha", "हे.", .25, "मा.दि./हे."),
 S("फेंसिंग कार्य – GPS परिधि अनुसार"),
 {**R("PCCF Model Tender Spec.", "प्रीस्ट्रेस्ड आर.सी.सी. पोल क्रय, लंबाई 2 मी. (10% स्टे पोल सहित)", 1.1 / 3, "fence", "नग", 415, "₹/नग"), "int": 1},
 R("PCCF Model Tender Spec.", "1.6 मी. ऊँचाई की 100×100 मि.मी. छेद, 4 मि.मी. GI तार की चैनलिंक जाली क्रय (1.6 व.मी./र.मी. @ 2.37 कि.ग्रा./व.मी.)", 3.792, "fence", K, 90.22, "₹/कि.ग्रा."),
 R("PCCF 1.6.5", "चैनलिंक फेंसिंग – 40×40×40 से.मी. गड्ढे, पोल को 1:2:4 कांक्रीट से फिक्स कर जाली को बाइंडिंग वायर से बाँधना (कांक्रीट मूल्य छोड़कर)", 1, "fence", "र.मी.", .25, "मा.दि./र.मी."),
 R("RES SOR 0413(a)+0416(a)-0414", "1:2:4 सीमेंट कांक्रीट (20 मि.मी. मेटल) – प्रति पोल 0.40×0.40×0.40 – 0.30×0.10×0.10 घ.मी.", .061 * 1.1 / 3, "fence", "घ.मी.", 3617.2, "₹/घ.मी."),
 R("RES SOR 1335(a)", "चैनलिंक जाली पर ब्रश से 3 कोट इनेमल पेंट (दोनों ओर)", .32, "fence", "10 व.मी.", 163.3, "₹/10 व.मी."),
 {"c": "Special Rate", "d": "ट्रेवल प्वाइंट से कार्यस्थल तक जाली/पोल/सीमेंट/रेत/गिट्टी ढुलाई – फेंसिंग व्यय का 2%", "pct": 2},
 {"c": "Special Rate", "d": "अन्य आकस्मिक व्यय – फेंसिंग व्यय का 1%", "pct": 1},
 S("जड़ भंडार क्षेत्र उपचार"),
 R("PCCF 1.3.1", "ठूंठ ड्रेसिंग – 20 से.मी. से अधिक गोलाई के कॉपिस प्रजाति के जीवित ठूंठ एवं पोलार्ड का प्रतिकर्तन (20% क्षेत्र)", .2, "ha", "हे.", 9.75, "मा.दि./हे."),
 R("PCCF 1.2.2", "क्षेत्र की सफाई – 20 से.मी. गोलाई तक की अनुपयोगी कॉपिस/विकृत अग्रिम पौधों की कटाई एवं ठूंठ ड्रेसिंग (50% क्षेत्र)", .5, "ha", "हे.", 5, "मा.दि./हे."),
 S("रोपणी में पौधा तैयारी"),
 {**R("Special Rate", "15×25 से.मी. पॉलीपॉट में शीर्ष एवं मध्य वितान के मिश्रित एवं फलदार पौधों की तैयारी – प्रथम वर्ष (20% अधिक पौधे कैजुअल्टी सहित)", 1.2, "plant", "पौधे", 6, "मा.दि./सैकड़ा"), "int": 1},
 S("रोपण क्षेत्र का उपचार"),
 R("PCCF 1.4.3", "3×3 मी. अंतराल में मिश्रित पौधा रोपण हेतु स्टेकिंग", 1, "plant", "गड्ढे", 3.5, "मा.दि./हजार"),
 R("Special Rate", "मिट्टी परीक्षण", 1, "fix", "LS", 300, "₹/LS"),
 R("PCCF 1.5.2.3", "मिश्रित पौधा रोपण हेतु 3×3 मी. अंतराल में 45×45×45 से.मी. गड्ढा खुदाई (50% कड़ी एवं 50% नरम मिट्टी)", 1, "plant", "गड्ढे", 6, "मा.दि./सैकड़ा"),
 R("Market Rate", "गड्ढों की 50% मिट्टी परिवर्तन हेतु उपजाऊ मिट्टी – 0.091125 घ.मी. प्रति गड्ढा / 2", .0455625, "plant", "घ.मी.", 300, "₹/घ.मी."),
 S("क्षेत्र सुरक्षा एवं अन्य कार्य"),
 R("PCCF 5.4.5 & 5.4.6", "सम्पूर्ण क्षेत्र को सेक्टर में विभाजित कर 3 मी. चौड़ी अग्नि सुरक्षा पट्टी (80 मी./हे.)", 80, "ha", "मी.", 2.5, "मा.दि./कि.मी."),
 R("Special Rate", "अन्य आकस्मिक व्यय – साइनबोर्ड, गेट, निरीक्षण/चौकीदार हट", 1, "ha", "हे.", 12000, "₹/हे."),
 R("Special Rate", "निरीक्षण पथ का निर्माण", 1, "ha", "हे.", 2019, "₹/हे."),
], [
 SURV, surv(1.8),
 S("रोपणी में पौधा तैयारी कार्य"),
 R("Special Rate", "15×25 से.मी. पॉलीपॉट पौधों का द्वितीय वर्ष रखरखाव (20% अधिक पौधे सहित)", 1.2, "plant", "पौधे", 1, "मा.दि./सैकड़ा"),
 {**R("Special Rate", "10% मृत पौधा प्रतिस्थापन हेतु पौधा तैयारी (10% अतिरिक्त सहित)", .11, "plant", "पौधे", 6, "मा.दि./सैकड़ा"), "int": 1},
 S("रोपण क्षेत्र उपचार"),
 R("Special Rate", "पौधा परिवहन – पॉलीपॉट पौधे नर्सरी से रोपण गड्ढे तक", 1.2, "plant", "पौधे", 8, "₹/पौधा"),
 R("Special Rate", "पौधा रोपण कार्य 45×45×45 से.मी. गड्ढों में (खाद एवं मिट्टी भराई सहित; 3.55 रोपण + 0.45 भराई)", 1, "plant", "पौधे", 4, "मा.दि./सैकड़ा"),
 S("रोपण एवं निंदाई के समय उपयोग हेतु खाद क्रय"),
 R("Local Rate", "वर्मीकम्पोस्ट/समिति द्वारा उत्पादित कार्बनिक खाद (5 कि.ग्रा. प्रति गड्ढा)", 5, "plant", K, 12, "₹/कि.ग्रा."),
 R("Local Rate", "डी.ए.पी. – 50 ग्राम प्रति पौधा", .05, "plant", K, 30, "₹/कि.ग्रा."),
 R("Local Rate", "नीम खली – 150 ग्राम प्रति पौधा", .15, "plant", K, 40, "₹/कि.ग्रा."),
 R("Local Rate", "कीटनाशक क्लोरोपायरीफॉस – 3 एम.एल. प्रति पौधा", .003, "plant", "लीटर", 1000, "₹/लीटर"),
 R("Local Rate", "एन.पी.के. – निंदाई के समय 50 ग्राम × 3 बार = 150 ग्राम प्रति पौधा", .15, "plant", K, 30, "₹/कि.ग्रा."),
 R("Special Rate", "मिट्टी परीक्षण प्रतिवेदन अनुसार बायोफर्टिलाइजर, हार्मोन एवं एन्जाइम", 1, "plant", "पौधे", 10, "₹/पौधा"),
 S("निंदाई कार्य"), *weed(), SAFE, guard(), cont(10000),
], [
 SURV, surv(2.7), FREP, repair(),
 S("रोपणी में पौधा तैयारी"),
 {**R("Special Rate", "10% मृत पौधा प्रतिस्थापन हेतु पौधों का द्वितीय वर्ष रखरखाव", .11, "plant", "पौधे", 1, "मा.दि./सैकड़ा"), "int": 1},
 S("मृत पौधा प्रत्यारोपण (10 प्रतिशत)"),
 {**R("PCCF 1.5.2.2", "मृत पौधों से बने खाली स्थान पर 45×45×45 से.मी. गड्ढा खुदाई (नरम मिट्टी)", .1, "plant", "गड्ढे", 5, "मा.दि./सैकड़ा"), "int": 1},
 {**R("Special Rate", "पौधों का परिवहन (पॉलीथीन 15×25 से.मी.)", .11, "plant", "पौधे", 8, "₹/पौधा"), "int": 1},
 R("Local Rate", "कीटनाशक क्लोरोपायरीफॉस – 3 एम.एल. प्रति पौधा", .00033, "plant", "लीटर", 1000, "₹/लीटर"),
 {**R("PCCF 4.10.2.3", "खाली स्थान पर खोदे गए गड्ढों में पौधों का रोपण", .1, "plant", "पौधे", 3.55, "मा.दि./सैकड़ा"), "int": 1},
 S("खाद क्रय"),
 R("Local Rate", "एन.पी.के. – 50 ग्राम × 3 बार = 150 ग्राम प्रति पौधा", .15, "plant", K, 30, "₹/कि.ग्रा."),
 R("Local Rate", "वर्मी कम्पोस्ट – 200 ग्राम × 3 बार = 600 ग्राम प्रति पौधा", .6, "plant", K, 12, "₹/कि.ग्रा."),
 S("निंदाई कार्य"), *weed(), SAFE, guard(), cont(2500),
], [
 SURV, surv(2.7), FREP, repair(), S("निंदाई एवं खाद"), *weed(2),
 R("Market Rate", "वर्मी कम्पोस्ट – 250 ग्राम × 2 बार = 500 ग्राम प्रति पौधा", .5, "plant", K, 12, "₹/कि.ग्रा."),
 R("Market Rate", "एन.पी.के. – 50 ग्राम × 2 बार = 100 ग्राम प्रति पौधा", .1, "plant", K, 30, "₹/कि.ग्रा."),
 SAFE, guard(), cont(2500)]]
for yr in range(5, 21):
    y = [SURV, surv(2.7), FREP, repair()]
    if yr == 10: y += [S("अन्य कल्चरल आपरेशन"), R("Special Rate", "दस वर्षीय थिनिंग – सागरिया फार्मूला से स्वस्थ पौधों की गणना कर औसत गोलाई के दस गुना अंतराल पर कटाई", 1, "ha", "हे.", 2914, "₹/हे.")]
    y += [SAFE, guard()]
    if yr > 10: y += [R("PCCF 5.4.5 & 5.4.6", "अग्नि सुरक्षा कार्य – निर्मित 3 मी. चौड़ी अग्नि सुरक्षा पट्टी की कटाई, सफाई एवं जलाई (400 मी./हे.)", 400, "ha", "मी.", 2.5, "मा.दि./कि.मी.")]
    Y.append(y + [cont(2500 if yr < 7 else 1000 if yr < 11 else 2000)])
# Heads that HQ sanctioned for some sites only (approvals of 01.10.2026). Kept last so row numbers in saved files do not move.
OPT = [{"s": "अतिरिक्त कार्य (स्थल की आवश्यकता अनुसार)"},
 R("Special Rate CAMPA", "Invasive Alien Species Removal – सघन क्षेत्र में जड़ सहित निकालकर ढेर लगाना (40% क्षेत्र)", 0.4, "ha", "हे.", 30, "मा.दि./हे.", "स्वीकृत प्राक्कलनों में 28% से 40% क्षेत्र।"),
 R("Special Rate CAMPA", "अनुपयोगी झाड़ियों एवं ठूंठों को खोदकर कार्य स्थल से बाहर हटाना (20% क्षेत्र)", 0.2, "ha", "हे.", 50, "मा.दि./हे.", "स्वीकृत प्राक्कलनों में 18% से 73% क्षेत्र।"),
 R("PCCF Job Rate & RES SOR", "भू-जल संरक्षण कार्य – स्टैगर्ड कन्टूर ट्रेंच, लूज बोल्डर चेकडैम आदि", 1, "ha", "हे.", 12000, "₹/हे."),
 R("Market Rate", "भू-जल जाँच हेतु वाटर रेसिस्टिविटी टेस्ट", 1, "fix", "बोर", 6000, "₹/बोर"),
 R("Market Rate", "बोरवेल खनन, केसिंग सहित पूर्ण", 1, "fix", "बोर", 150000, "₹/बोर"),
 R("Market Rate", "सोलर/विद्युत/डीजल पंप स्थापना, उपकरण एवं पाइप सहित", 1, "fix", "पंप", 450000, "₹/पंप", "स्वीकृत दर ₹2,50,000 से ₹4,85,000।"),
 R("Special Rate", "प्रशिक्षण – नर्सरी, रोपण, वनसंवर्धन, वन सुरक्षा, प्रचार-प्रसार, फोटो/वीडियोग्राफी", 1, "ha", "हे.", 3000, "₹/हे.", "स्वीकृत दर ₹3,000 से ₹3,300।"),
 R("Special Rate", "आस्था मूलक कार्य", 1, "ha", "हे.", 50000, "₹/हे.", "स्वीकृत दर ₹50,000 से ₹88,427।")]
for r in OPT[1:]: r["opt"] = 1
Y[0] += OPT

M = {"campa": dict(name="असिंचित क्षतिपूर्ति वृक्षारोपण", sub="कैम्पा परियोजना प्रारूप", base="हे.", plants=1000, spacing="3×3 मी.", fence=85, perim=1, wage=363, esc=5, years=Y), **M}

# Places where the printed norm contradicts its own description. Printed figure kept; user sees the note.
def note(key, year, frag, text):
    hit = [r for r in M[key]["years"][year - 1] if frag in r.get("d", "")]
    assert len(hit) == 1, (key, year, frag, len(hit)); hit[0]["n"] = text
note("campa", 1, "पौधों की तैयारी", "दर 6 मा.दि. प्रति सैकड़ा है, ₹6 प्रति पौधा नहीं।")
note("campa", 1, "उपजाऊ मिट्टी", "स्वीकृत दर ₹300 से ₹350।")
note("t11", 2, "क्लोरोपायरीफॉस", "नार्म्स में 40 लीटर/कि.मी. मुद्रित है; 2 मि.ली. प्रति पौधा से 8 लीटर होता है।")
note("t11", 3, "फेन्सिंग मरम्मत", "नार्म्स में 6.5 र.मी./कि.मी. मुद्रित है; 4,400 र.मी. का 5% = 220 र.मी. होता है।")
note("t10", 1, "स्टेकिंग", "नार्म्स में दर 2.75 मा.दि./हजार लिखी है, पर मुद्रित राशि 1.00 मा.दि./हजार से निकाली गई है।")

# ---- Specifications to choose from. First entry = the row as it stands. ----
def options(key, year, frag, opts, follow=()):
    """opts: [(label, changes)]; follow: [(frag of a dependent row, [changes])], same order as opts."""
    rows = M[key]["years"][year - 1]
    def find(t):
        hit = [i for i, r in enumerate(rows) if t in r.get("d", "")]
        assert len(hit) == 1, (key, year, t, hit); return hit[0]
    i = find(frag); rows[i]["o"] = [{"t": t, **c} for t, c in opts]
    for t, ch in follow:
        assert len(ch) == len(opts); rows[find(t)].update(o=ch, f=i)

def cell(sheet, frag):     # "per running metre" figure printed at the foot of a fencing table
    for row in B[sheet].iter_rows():
        v = [c.value for c in row if c.value is not None]
        if v and frag in str(v[0]): return v[1]
    raise AssertionError((sheet, frag))
FT = [("1ए", "Fencing 1", "प्रीस्ट्रेस्ड पोल (3 मी.) + कांटातार", .25), ("1बी", "Fencing 2", "प्रीस्ट्रेस्ड पोल (3 मी.) + चैनलिंक 100×100 मि.मी.", .25),
      ("1सी", "Fencing 3", "लकड़ी के खूंटे (2.5 मी.) + कांटातार", .23), ("1डी", "Fencing 4", "आर.सी.सी. पोल (2.5 मी.) + कांटातार", .25),
      ("1ई", "Fencing 5", "आर.सी.सी. पोल (2.5 मी.) + चैनलिंक 100×100 मि.मी.", .25), ("16", "2024", "ईंट की नींव पर चैनलिंक", 0)]
for key, year, own in (("t8", 1, "1बी"), ("t9", 2, "1बी"), ("t13", 1, "1बी"), ("t12", 1, "1ए"), ("t11", 1, "1ए")):
    rows = M[key]["years"][year - 1]; row = next(r for r in rows if r.get("by") == "fence" and r["rs"] > 0)
    opts = []
    for tab, sheet, label, md in sorted(FT, key=lambda x: x[0] != own):
        rate = cell(sheet, "प्रति रनिंग मीटर" if md else "Estimated cost per"); rs = round(rate - md * WAGE, 4)
        text = f"{label} (तालिका-{tab}) – ₹{rate:,.0f}/र.मी."
        if tab == own: assert abs(rs - row["rs"]) < .01, (key, rs, row["rs"]); opts.append((text, {}))
        else: opts.append((text, {"d": f"चयनित रोपण स्थल की फेंसिंग – {label}। विस्तृत प्राक्कलन तालिका-{tab} अनुसार", "md": md, "rs": rs}))
    options(key, year, row["d"], opts)

MESH = "1.6 मी. ऊँचाई की {}×{} मि.मी. छेद, {} मि.मी. GI तार की चैनलिंक जाली"
sor = lambda m, w, code, rate: (f"{m}×{m} मि.मी., {w} मि.मी. तार – SOR ₹{rate}/व.मी.", {"c": f"RES SOR {code}", "d": MESH.format(m, m, w) + ", प्रदाय एवं लगाना (1.6 व.मी./र.मी.)",
    "q": 1.6, "u": "व.मी.", "rs": rate, "rl": "₹/व.मी.", "n": "SOR 2021 की इस दर में जाली लगाना शामिल है।"})
options("campa", 1, "चैनलिंक जाली क्रय", [
    ("100×100 मि.मी., 4 मि.मी. तार – 2.37 कि.ग्रा./व.मी.", {}),
    ("50×50 मि.मी., 4 मि.मी. तार – 4.50 कि.ग्रा./व.मी.", {"d": MESH.format(50, 50, 4) + " क्रय (1.6 व.मी./र.मी. @ 4.50 कि.ग्रा./व.मी.)", "q": 7.2}),
    sor(75, 4, "0936(a)", 449.6), sor(100, 4, "0936(b)", 374.6), sor(75, 3.15, "0935(a)", 342.9), sor(100, 3.15, "0935(b)", 292.8),
    ("कांटातार, 5 लाइन एवं विकर्ण – 0.764 कि.ग्रा./र.मी.", {"d": "कांटातार क्रय – 5 लाइन एवं विकर्ण (0.764 कि.ग्रा./र.मी.)", "q": .764, "rs": 91.4})],
    [("चैनलिंक फेंसिंग – 40×40×40", [{}] * 6 + [{"d": "तार फेंसिंग – 40×40×40 से.मी. गड्ढे, पोल को 1:2:4 कांक्रीट से फिक्स कर कांटातार लगाकर टाइट करना (कांक्रीट मूल्य छोड़कर)"}]),
     ("इनेमल पेंट", [{}] * 6 + [{"off": True}])])
options("campa", 1, "पोल क्रय", [("प्रीस्ट्रेस्ड आर.सी.सी. पोल, अंतराल 3 मी. – ₹415", {}),
    ("आर.सी.सी. पोल, अंतराल 2.5 मी. – ₹275", {"d": "आर.सी.सी. पोल क्रय, लंबाई 2 मी., अंतराल 2.5 मी. (20% सपोर्टिंग पोल सहित)", "q": .48, "rs": 275})],
    [("सीमेंट कांक्रीट (20 मि.मी. मेटल)", [{}, {"q": .061 * .48}])])
PIT = "मिश्रित पौधा रोपण हेतु 3×3 मी. अंतराल में {} से.मी. गड्ढा खुदाई ({})"
SOIL = "गड्ढों की 50% मिट्टी परिवर्तन हेतु उपजाऊ मिट्टी – {} घ.मी. प्रति गड्ढा / 2"
options("campa", 1, "गड्ढा खुदाई", [("45×45×45 से.मी., 50% कड़ी + 50% नरम – 6 मा.दि.", {}),
    ("45×45×45 से.मी., कड़ी मिट्टी – 6 मा.दि.", {"c": "PCCF 1.5.2.2", "d": PIT.format("45×45×45", "कड़ी मिट्टी")}),
    ("45×45×45 से.मी., नरम मिट्टी – 5 मा.दि.", {"c": "PCCF 1.5.1.2", "d": PIT.format("45×45×45", "नरम मिट्टी"), "md": 5}),
    ("60×60×60 से.मी., 50% कड़ी + 50% नरम – 12 मा.दि.", {"d": PIT.format("60×60×60", "50% कड़ी एवं 50% नरम मिट्टी"), "md": 12}),
    ("30×30×30 से.मी., 50% कड़ी + 50% नरम – 2.75 मा.दि.", {"c": "PCCF 1.5.1.1 & 1.5.2.1", "d": PIT.format("30×30×30", "50% कड़ी एवं 50% नरम मिट्टी"), "md": 2.75})],
    [("उपजाऊ मिट्टी", [{}, {}, {}, {"d": SOIL.format("0.216"), "q": .108}, {"d": SOIL.format("0.027"), "q": .0135}])])
FIRE = "सम्पूर्ण क्षेत्र को सेक्टर में विभाजित कर 3 मी. चौड़ी अग्नि सुरक्षा पट्टी (400 मी./हे.)"
options("campa", 1, "अग्नि सुरक्षा पट्टी", [("80 मी./हे.", {}), ("400 मी./हे.", {"d": FIRE, "q": 400})])
options("campa", 1, "साइनबोर्ड, गेट, निरीक्षण", [("₹12,000/हे.", {})] + [(f"₹{r:,}/हे.", {"rs": r}) for r in (5000, 15000, 20000)])
options("campa", 1, "Invasive", [("सघन क्षेत्र – 30 मा.दि./हे.", {}), ("सामान्य क्षेत्र – 20 मा.दि./हे.", {"d": "Invasive Alien Species Removal – जड़ सहित निकालकर ढेर लगाना (40% क्षेत्र)", "md": 20})])
SCT = "कड़ी मिट्टी में एस.सी.टी. {} से.मी. माप की खुदाई कर प्राप्त मिट्टी को फैलाना एवं मेढ़ बनाना"
T30 = {"c": "PCCF 4.15.2.2", "d": SCT.format("30×30×300"), "md": .16}; T45 = {"c": "Special Rate", "d": SCT.format("45×45×300"), "md": .25}
L30, L45 = "एस.सी.टी. 30×30×300 से.मी. – 0.16 मा.दि./नग", "एस.सी.टी. 45×45×300 से.मी. – 0.25 मा.दि./नग"
nag = {"u": "नग", "rs": 0, "rl": "मा.दि./नग"}
options("campa", 1, "भू-जल संरक्षण कार्य", [("एकमुश्त – ₹12,000/हे.", {}), (L30 + " (150/हे.)", {**T30, **nag, "q": 150}), (L45 + " (125/हे.)", {**T45, **nag, "q": 125})])
options("t9", 2, "में एस.सी.टी. 30", [(L30, {}), (L45, T45)])
options("t12", 1, "में एस.सी.टी. 30", [(L30, {}), (L45, T45)])
options("t13", 1, "में एस.सी.टी. 45", [(L45, {}), (L30, T30)])

open("norms.js", "w").write("// Generated by tools/extract_norms.py. Do not edit by hand.\nconst NORMS = " + json.dumps(M, ensure_ascii=False, separators=(",", ":")).replace("},{", "},\n{") + ";\nif (typeof module !== 'undefined') module.exports = NORMS;\n")
for k, m in M.items():
    print(k, [sum('s' not in r for r in y) for y in m["years"]], m.get("printed"))
    if "printed" in m: print("   x-sums", [round(sum(r.get("x", 0) for r in y), 2) for y in m["years"]])
