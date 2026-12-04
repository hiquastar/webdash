# @map Builds the street list (gata + postnummer + postort) for the Adress suggestions in the booking form.
# Usage: python scripts/gen_streets.py .wrangler/streets.csv   (.wrangler/ is never committed)
# Then: npm run db:streets (local D1) or npm run db:streets:remote (live D1), see scripts/load-streets.mjs.
# Data: OpenStreetMap via the Overpass API, licence ODbL ("© OpenStreetMap contributors").
import collections, csv, json, re, sys, time, unicodedata, urllib.parse, urllib.request

# The län to fetch (ISO 3166-2 codes). Skåne and the län around it. Add more here when the company grows.
LAN = {"SE-M": "Skåne", "SE-N": "Halland", "SE-G": "Kronoberg", "SE-K": "Blekinge"}
# The free Overpass servers, tried in turn: the main one is often too busy for a whole län (502, 504).
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
sys.stdout.reconfigure(line_buffering=True)  # show progress at once, also when the output goes to a file

# The same as fold() in lib/fold.ts, so the database and the browser compare the same text.
def fold(s):
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().lower()

assert fold("SÖDRA  Tvärgatan ") == "sodra tvargatan"

# Postort for a postcode when OSM has no addr:city (from the GeoNames list we already have).
pn = json.load(open("lib/data/postnummer.json", encoding="utf-8"))
ort_of = {code: pn["orter"][i][0] for code, i in pn["codes"].items()}

# "KARLSHAMN" -> "Karlshamn", "munka-ljungby" -> "Munka-Ljungby" (like nice() in lib/places.ts)
def nice(s):
    s = re.sub(r"\s+", " ", s.strip()).lower()
    return re.sub(r"(^|[\s-])(\w)", lambda m: m.group(1) + m.group(2).upper(), s)

def fetch(iso):
    # Every node and way with a street in the län. CSV with "|" (never in a street name).
    q = f"""[out:csv("addr:street","addr:postcode","addr:city";false;"|")][timeout:900];
area["ISO3166-2"="{iso}"]->.a;
nw(area.a)["addr:street"];
out;"""
    # A busy server (429, 502, 503, 504) or one that does not answer: try the next one, and after a full round
    # wait and go round again, up to 3 rounds.
    for wait in (60, 180, 0):
        for url in OVERPASS:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(),
                                         headers={"User-Agent": "street-list/1.0"})
            try:
                with urllib.request.urlopen(req, timeout=1000) as r:
                    return r.read().decode("utf-8").splitlines()
            except urllib.error.HTTPError as e:
                if e.code not in (429, 502, 503, 504):
                    raise
                print(f"  {url} busy ({e.code})")
            except (urllib.error.URLError, TimeoutError) as e:
                print(f"  {url} not answering ({e})")
        if not wait:
            raise SystemExit(f"No Overpass server could give {iso}. Try again later.")
        print(f"  all busy, trying again in {wait} s")
        time.sleep(wait)

# (folded street, postcode, folded postort) -> how often each (spelling, postort) was seen. The most common wins.
# About 2/3 of OSM addresses in Skåne have no postcode (checked 2026-10-17): those rows keep postcode ""
# and still help with the spelling and the ort.
seen = collections.defaultdict(collections.Counter)
only = sys.argv[2:]  # optional: only these län, like "SE-K" for a quick test
for iso, name in LAN.items():
    if only and iso not in only:
        continue
    lines = fetch(iso)
    print(name, len(lines), "addresses")
    for line in lines:
        street, code, city = (line.split("|") + ["", "", ""])[:3]
        # Some streets carry junk like '"Holmsjövägen,"' or 'Byggnad 4, Bättringsvägen, ...': tidy or skip.
        street = street.replace('"', "").strip(" ,")
        code, city = re.sub(r"\s", "", code), nice(city)
        # Only correct data, never a guess. A postcode is kept when it is a real one (in the GeoNames list)
        # and agrees with the ort OSM gives. OSM has mistakes like "23704 Nättraby" (Nättraby is 37x).
        if code not in ort_of or (city and fold(city) != fold(ort_of[code])):
            code = ""
        # The postort: from the postcode (the same list the form uses), else what OSM says.
        city = ort_of.get(code) or city
        # A street name has a real word in it: "27" or "6A" is a house number typed in the wrong tag.
        # "�" = a letter OSM stored with a broken encoding ("V�stra"): skip, never show it.
        if not re.search(r"[^\W\d_]{2,}", street) or "," in street or "�" in street or not city:
            continue
        seen[(fold(street), code, fold(city))][(street, city)] += 1
    time.sleep(5)  # be kind to the free Overpass server

# A street without a postcode is dropped when the same street in the same ort has one.
with_code = {(s, o) for s, code, o in seen if code}
rows = [(k, c) for k, c in seen.items() if k[1] or (k[0], k[2]) not in with_code]

with open(sys.argv[1], "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f)
    w.writerow(["name", "postal_code", "city", "search"])
    for (key, code, _), c in sorted(rows):
        (street, city), _ = c.most_common(1)[0]
        w.writerow([street, code, city, key])
print(len(rows), "rows,", sum(1 for k, _ in rows if k[1]), "with a postcode")
