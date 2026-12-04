# Usage: download SE.zip from https://download.geonames.org/export/zip/ (or a CSV mirror with province = kommun),
# then: python scripts/gen_postnummer.py path/to/zipcodes.se.csv lib/data
# Builds lib/data/postnummer.json and lib/data/orter.json from GeoNames (CC BY 4.0).
import csv, collections, json, re, sys
src, outdir = sys.argv[1], sys.argv[2]
rows = list(csv.DictReader(open(src, encoding="utf-8")))
LAN = {"Skåne":"Skåne län","Stockholm":"Stockholms län","Västra Götaland":"Västra Götalands län","Östergötland":"Östergötlands län",
 "Västernorrland":"Västernorrlands län","Jönköping":"Jönköpings län","Uppsala":"Uppsala län","Västerbotten":"Västerbottens län",
 "Gävleborg":"Gävleborgs län","Norrbotten":"Norrbottens län","Kalmar":"Kalmar län","Örebro":"Örebro län","Dalarna":"Dalarnas län",
 "Värmland":"Värmlands län","Halland":"Hallands län","Jämtland":"Jämtlands län","Södermanland":"Södermanlands län",
 "Västmanland":"Västmanlands län","Kronoberg":"Kronobergs län","Blekinge":"Blekinge län","Gotland":"Gotlands län"}
def nice(s):
    s = re.sub(r"\s+", " ", s.strip()).lower()
    return re.sub(r"(^|[\s-])(\w)", lambda m: m.group(1) + m.group(2).upper(), s)
for r in rows:
    r["zip"] = r["zipcode"].replace(" ", "")
    r["place"] = nice(r["place"])
kommuner = {r["province"] for r in rows if r["province"]}
byplace = collections.defaultdict(collections.Counter)
for r in rows:
    if r["province"]: byplace[(r["place"], r["state"])][r["province"]] += 1
# 1. fill missing kommun: same postort in the same län, the postort is a kommun, Gotland
for r in rows:
    if r["province"]: continue
    c = byplace.get((r["place"], r["state"]))
    if c: r["province"] = c.most_common(1)[0][0]
    elif r["place"] in kommuner: r["province"] = r["place"]
    elif r["state"] == "Gotland": r["province"] = "Gotland"
# 2. still missing: the nearest postcode in the same län that has a kommun (postcodes are numbered by area)
known = sorted((int(r["zip"]), r["province"], r["state"]) for r in rows if r["province"])
for r in rows:
    if r["province"]: continue
    z = int(r["zip"])
    best = min((k for k in known if k[2] == r["state"]), key=lambda k: abs(k[0] - z), default=None)
    if best: r["province"] = best[1]
# a few rows have no län: take it from the kommun
lan_of = {}
for r in rows:
    if r["state"]: lan_of.setdefault(r["province"], r["state"])
for r in rows:
    if not r["state"]: r["state"] = lan_of.get(r["province"], "")
rows = [r for r in rows if r["province"] and r["state"]]
lans = sorted({LAN[r["state"]] for r in rows})
kom = sorted({(r["province"], LAN[r["state"]]) for r in rows})
kidx = {k: i for i, k in enumerate(kom)}
orts = sorted({(r["place"], kidx[(r["province"], LAN[r["state"]])]) for r in rows})
oidx = {o: i for i, o in enumerate(orts)}
codes = {r["zip"]: oidx[(r["place"], kidx[(r["province"], LAN[r["state"]])])] for r in rows}
data = {
  "source": "GeoNames postal codes for Sweden (geonames.org), CC BY 4.0. Missing kommun filled from the same postort or the nearest postcode.",
  "lan": lans,
  "kommuner": [[k, lans.index(l)] for k, l in kom],
  "orter": [[o, k] for o, k in orts],
  "codes": codes,
}
json.dump(data, open(f"{outdir}/postnummer.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(sorted({o for o, _ in orts}, key=lambda s: s.lower()), open(f"{outdir}/orter.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(codes), "codes", len(kom), "kommuner", len(orts), "orter", len(lans), "län")
