"""Build the 30DayMaps homepage from a small, explicit catalogue.

Only link to assembled interactive experiences. Printed map studies without
published images link to their source and rendering workflow, not fake previews.
"""
import argparse
from html import escape
from pathlib import Path
from shutil import copyfile

REPO = "https://github.com/tomcwxyz/30DayMaps"
TREE = REPO + "/tree/main/"
BLOB = REPO + "/blob/main/"
MAPS = [
    dict(day="04", topic="Clusters", title="A rolling stone gathers no moss", desc="What can recorded moss species tell us about patterns of biodiversity?", path="moss/", source=TREE+"challenges/04-clusters", colour="#d5dfc6", image="moss/exports/day04-all-eight-recorded-a3-300dpi.png"),
    dict(day="05", topic="Sight", title="What's outside your window?", desc="Explore recorded wildlife around a place, through the months of the year.", path="day05-wildlife/", source=TREE+"challenges/05-sight/outside-your-window", colour="#e4d8b5"),
    dict(day="05", topic="Sight", title="What the mountain sees", desc="A terrain-derived panorama, visibility and the landscape from Dale Head.", path="day05-dale-head/", source=TREE+"challenges/05-sight/dale-head", colour="#cbd8dc"),
    dict(day="08", topic="Utopia", title="North East, 2050", desc="What might better access to woodland look like? A hypothetical intervention grounded in real geography.", path="day08-utopia/", source=BLOB+"maps/day08_day09.py", image="day08-utopia/data/2050.png"),
    dict(day="09", topic="Urban–rural", title="Where does the city end?", desc="A transect through the North East, exploring the transition between urban and rural land cover.", path="day09-urban-rural/", source=BLOB+"maps/day08_day09.py", image="day09-urban-rural/data/transect.png"),
]
PRINTS = [
    dict(day="01", topic="Points", title="The pillars that mapped England", desc="Trig pillars, their distribution, height and geographical isolation.", source=TREE+"challenges/01-points", workflow="render-trigs.yml", colour="#ded8ca"),
    dict(day="03", topic="Polygons", title="The woods that remember", desc="Ancient woodland, fragmentation and the shapes of the places that remain.", source=TREE+"challenges/03-polygons", workflow="render-woods.yml", colour="#d1dbce"),
    dict(day="03", topic="Polygons", title="Four more polygon maps", desc="Land parcels, access land, watersheds and building footprints.", source=BLOB+"challenges/03-polygons/MORE-POLYGONS.md", workflow="render-day03-extras.yml", colour="#e7ddc6"),
    dict(day="↗", topic="Side quest", title="The loneliest bus stops", desc="How far is a bus stop from its nearest neighbour? A geographical experiment, not a measure of service frequency.", source=TREE+"explorations/loneliest-bus-stops", workflow="render-buses.yml", colour="#d6dce4"),
]
INDEX = dict(day="↗", topic="Side quest", title="Who says it's a good place?", desc="Change the weights of the Good Place Index and compare it with IMD. Because what we really needed was another index.", path="index-of-indices/", source=TREE+"explorations/index-of-indices", colour="#decdbf")

def link(href, text):
    return f'<a href="{escape(href,quote=True)}">{escape(text)}</a>'

def card(item, root, interactive):
    e=escape
    target=item.get("path") or item["source"]
    img=item.get("image")
    if img and (root/img).is_file():
        visual=f'<a class="visual" href="{e(target,quote=True)}" aria-label="{e(item["title"],quote=True)}"><img src="{e(img,quote=True)}" alt="Map from {e(item["title"],quote=True)}" loading="lazy"></a>'
    else:
        visual=f'<a class="visual text" style="--cover:{item.get("colour","#dbe1d2")}" href="{e(target,quote=True)}" aria-label="{e(item["title"],quote=True)}"><span class="numeral" aria-hidden="true">{e(item["day"])}</span><span class="mark">{e(item["topic"])}</span></a>'
    links=[link(target,"Explore map" if interactive else "View print" if item.get("path") else "Read the study")]
    links.append(link(item["source"],"Source & method") if interactive else link(REPO+"/actions/workflows/"+item["workflow"],"Render outputs"))
    return f'<article class="card">{visual}<div class="meta"><span class="tag">{e(item["topic"])}</span><span class="tag">{"Interactive" if interactive else "Cartographic study"}</span></div><h3>{link(target,item["title"])}</h3><p class="description">{e(item["desc"])}</p><div class="links">{"".join(links)}</div></article>'

def build(root):
    root=Path(root)
    for m in MAPS:
        if not (root/m["path"]/"index.html").is_file():
            raise FileNotFoundError(f"Missing published experience: {m['path']}")
    maps=list(MAPS)
    if all((root/part).is_file() for part in ("index-of-indices/index.html","index-of-indices/data/national-ranks.json","index-of-indices/data/boundaries.geojson")):
        maps.append(INDEX)
    prints=list(PRINTS)
    for filename,title in (("day04-bog-mosses-a3-300dpi.png","Bog mosses"),("day04-stone-and-wall-mosses-a3-300dpi.png","Stone and wall mosses"),("day04-all-eight-recorded-a3-300dpi.png","Eight recorded moss species")):
        path="moss/exports/"+filename
        if (root/path).is_file():
            prints.append(dict(day="04",topic="A3 print",title=title,desc="Source-derived NBN moss map, 300 dpi.",path=path,image=path,source=TREE+"challenges/04-clusters",workflow="export-moss-posters.yml"))
    pending="" if INDEX in maps else '<p class="note"><strong>On the drawing board:</strong> Index of Indices — an experiment in how we measure places. Not yet published.</p>'
    html=f"""<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="Thirty days of cartographic experiments, and the occasional side quest."><title>30DayMaps — a collection of cartographic side quests</title><link rel="stylesheet" href="./gallery.css"></head><body>
<header><a class="brand" href="./">30DayMaps / Field notes</a>{link(REPO,"GitHub")}</header><main>
<section class="hero"><span class="eyebrow">November 2026 · and beyond</span><h1>30DayMaps.</h1><p class="intro">Thirty days of cartographic experiments, and the occasional side quest.</p><p class="muted">A collection of maps made to ask questions, play with data, and see familiar places differently.</p></section>
<section class="section"><div class="section-head"><h2>Maps to explore</h2><span class="eyebrow">{len(maps):02} interactive experiences</span></div><div class="grid">{''.join(card(m,root,True) for m in maps)}</div>{pending}</section>
<section class="section"><div class="section-head"><h2>From the map drawer</h2><span class="eyebrow">Prints &amp; experiments</span></div><p class="muted">These studies are rendered separately. Follow the source and workflow links to see the methodology and available outputs.</p><div class="grid">{''.join(card(m,root,False) for m in prints)}</div></section>
<section class="section"><h2>A note on the maps</h2><p class="note">Each map should answer a question, credit the data, document its technique, and state what it cannot tell us. The code and source notes are available in the repository.</p>{link(REPO,"Explore the project on GitHub")}</section></main><footer>30DayMaps · Independent cartographic experiments · Built using open geographic data where available.</footer></body></html>"""
    (root/"index.html").write_text(html,encoding="utf-8")
    copyfile("web/gallery/gallery.css",root/"gallery.css")
    print(f"Built gallery: {len(maps)} interactive experiences and {len(prints)} cartographic studies")

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site",type=Path)
    build(parser.parse_args().site)
