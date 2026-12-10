"""Import the main, waymarked Tour du Mont Blanc from OpenStreetMap."""
import json
import math
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

RELATION = 9678362
SLUG = "tour-du-mont-blanc"
NAME = "Tour du Mont Blanc"
ROOT = Path("web/peaks")
STOPS = [
    ("Les Houches", 45.8905, 6.799),
    ("Les Contamines", 45.821, 6.727),
    ("Les Chapieux", 45.696, 6.738),
    ("Courmayeur", 45.792, 6.972),
    ("La Fouly", 45.933, 7.095),
    ("Champex-Lac", 46.031, 7.117),
    ("Trient", 46.056, 6.995),
    ("La Flégère", 45.96, 6.889),
]

def distance(a, b):
    return 111.32 * math.hypot(a[0]-b[0], (a[1]-b[1])*math.cos(math.radians((a[0]+b[0])/2)))

def fetch_relation(rel):
    url = f"https://api.openstreetmap.org/api/0.6/relation/{rel}/full"
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Peaks route import (peaks.tomcw.xyz)"})
            with urllib.request.urlopen(req, timeout=90) as res:
                return ET.fromstring(res.read())
        except (OSError, ET.ParseError):
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))

def import_route():
    nodes, ways = {}, {}
    def collect(rel):
        root = fetch_relation(rel)
        for node in root.findall("node"):
            nodes[node.get("id")] = (float(node.get("lat")), float(node.get("lon")))
        for way in root.findall("way"):
            ways[way.get("id")] = [n.get("ref") for n in way.findall("nd")]
        relation = next(x for x in root.findall("relation") if x.get("id") == str(rel))
        if rel == RELATION:
            tags = {t.get("k"): t.get("v") for t in relation.findall("tag")}
            assert tags.get("route") in ("hiking", "foot"), tags
            assert "Mont Blanc" in tags.get("name", "").replace("-", " "), tags
        members = []
        for m in relation.findall("member"):
            if m.get("role") in ("alternative", "alternate", "variant", "link", "access", "excursion"):
                continue
            if m.get("type") == "way":
                members.append(m.get("ref"))
            elif m.get("type") == "relation":
                members.extend(collect(int(m.get("ref"))))
        return members
    members = collect(RELATION)
    # Follow the mapped ways, not a straight-line approximation between checkpoints.
    # Reorient individual ways as needed; reject discontinuous or open geometry.
    remaining = [ways[w] for w in dict.fromkeys(members)]
    assert remaining and all(len(w) >= 2 for w in remaining)
    track = remaining.pop(0)
    while remaining:
        found = False
        for i, w in enumerate(remaining):
            if w[0] == track[-1]:
                track.extend(w[1:])
            elif w[-1] == track[-1]:
                track.extend(w[-2::-1])
            elif w[-1] == track[0]:
                track = w[:-1] + track
            elif w[0] == track[0]:
                track = w[:0:-1] + track
            else:
                continue
            remaining.pop(i)
            found = True
            break
        if not found:
            raise ValueError(f"Disconnected OSM route: {len(remaining)} ways remain")
    assert track[0] == track[-1], "OSM route is not a closed loop"
    coords = [nodes[n] for n in track[:-1]]
    start = min(range(len(coords)), key=lambda i: distance(coords[i], STOPS[0][1:]))
    coords = coords[start:] + coords[:start]
    # Conventional anticlockwise direction from Les Houches.
    if distance(coords[len(coords)//20], STOPS[1][1:]) > distance(coords[-len(coords)//20], STOPS[1][1:]):
        coords = [coords[0]] + coords[:0:-1]
    coords.append(coords[0])
    km = sum(distance(a,b) for a,b in zip(coords, coords[1:]))
    assert 145 < km < 185, f"Unexpected TMB length: {km:.1f} km"
    assert len(coords) > 1000
    assert max(distance(a,b) for a,b in zip(coords,coords[1:])) < 1, "Unexpected gap"
    for name, lat, lon in STOPS:
        assert min(distance(p,(lat,lon)) for p in coords) < 3, f"Missing {name}"
    print(f"{NAME}: {km:.1f} km, {len(coords)} points")
    return coords

def main():
    coords = import_route()
    gpx = ET.Element("gpx", {"version":"1.1", "creator":"Peaks", "xmlns":"http://www.topografix.com/GPX/1/1"})
    meta = ET.SubElement(gpx,"metadata")
    ET.SubElement(meta,"name").text = NAME
    ET.SubElement(meta,"desc").text = "Main waymarked hiking route, OpenStreetMap relation 9678362. © OpenStreetMap contributors (ODbL)."
    trk = ET.SubElement(gpx,"trk")
    ET.SubElement(trk,"name").text = NAME
    seg = ET.SubElement(trk,"trkseg")
    for lat, lon in coords:
        ET.SubElement(seg,"trkpt",{"lat":f"{lat:.6f}", "lon":f"{lon:.6f}"})
    ET.indent(gpx)
    ET.ElementTree(gpx).write(ROOT/"routes"/f"{SLUG}.gpx", encoding="utf-8", xml_declaration=True)
    preset = {"slug": SLUG, "name": NAME, "title": NAME, "subtitle": "France · Italy · Switzerland", "stops_label": "places", "stops": STOPS, "route_source": "osm-relation"}
    for path in [Path("maps/peak_places.json"), ROOT/"places.json"]:
        data = json.loads(path.read_text())
        routes = [r for r in data["routes"] if r["slug"] != SLUG]
        index = next(i for i,r in enumerate(routes) if r["slug"] == "utmb")
        routes.insert(index+1,preset)
        data["routes"] = routes
        if path.parent == ROOT:
            path.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":")))
        else:
            path.write_text(json.dumps(data, ensure_ascii=False, indent=1)+"\n")

if __name__ == "__main__":
    main()
