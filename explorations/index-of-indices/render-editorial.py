"""Generate four editorial chapters from the existing shared workbench template.

The original source HTML remains a development/test fixture, not a second user-facing UI.
Only geographic chapters initialise maps or download national rank/geometry data.
"""
from pathlib import Path
from html import escape
import argparse
import json
import posixpath
import re

CHAPTERS = [
    ("weights/", "Who says it's a good place?", "Same places, different priorities.", "Change what counts most and watch the bottom 10% change with it.", "01"),
    ("compare/", "Spot the difference", "Two indices, two answers.", "Put the Good Place Index next to the deprivation index and see where they part ways.", "02"),
    ("connections/", "It's all connected", "Many indices share the same roots.", "See who made them, what data they use, and which ones borrow from each other.", "03"),
    ("meta/", "Who says it's a good index?", "Score the scorers.", "Decide what makes an index worth trusting, then rate eleven of them.", "04"),
]
VISUALS = [
    '<svg viewBox="0 0 280 120" aria-hidden="true"><g stroke="#a2b0a1" stroke-width="2"><path d="M35 28H245M35 60H245M35 92H245"/></g><g fill="#50745f"><circle class="shift" cx="183" cy="28" r="9"/><circle class="shift" cx="88" cy="60" r="9"/><circle class="shift" cx="132" cy="92" r="9"/></g></svg>',
    '<svg viewBox="0 0 280 120" aria-hidden="true"><circle cx="112" cy="60" r="49" fill="#819b83" fill-opacity=".52"/><circle class="shift" cx="168" cy="60" r="49" fill="#ba896a" fill-opacity=".48"/><circle cx="112" cy="60" r="49" stroke="#819b83" fill="none"/><circle cx="168" cy="60" r="49" stroke="#ba896a" fill="none"/></svg>',
    '<svg viewBox="0 0 280 120" aria-hidden="true"><g fill="none" stroke="#85998b" stroke-width="2"><path class="flow" pathLength="100" d="M35 27C90 27 85 16 140 16M35 27C90 27 85 60 140 60M35 92C90 92 85 60 140 60M35 92C90 92 85 104 140 104M140 16C195 16 195 40 245 40M140 60C195 60 195 40 245 40M140 104C195 104 195 88 245 88"/></g><g fill="#638570"><circle cx="35" cy="27" r="8"/><circle cx="35" cy="92" r="8"/><circle cx="140" cy="16" r="8"/><circle cx="140" cy="60" r="8"/><circle cx="140" cy="104" r="8"/><circle cx="245" cy="40" r="8"/><circle cx="245" cy="88" r="8"/></g></svg>',
    '<svg viewBox="0 0 280 120" aria-hidden="true"><g fill="#d9ded2"><rect x="35" y="18" width="210" height="18"/><rect x="35" y="51" width="210" height="18"/><rect x="35" y="84" width="210" height="18"/></g><g class="range" fill="#a5b6a5"><rect x="35" y="18" width="164" height="18"/><rect x="35" y="51" width="180" height="18"/><rect x="35" y="84" width="132" height="18"/></g><g class="range" fill="#4c735d"><rect x="35" y="18" width="84" height="18"/><rect x="35" y="51" width="130" height="18"/><rect x="35" y="84" width="55" height="18"/></g></svg>'
]

def between(text, start, end):
    first = text.index(start)
    return text[first:text.index(end, first)]

def relative(route, target):
    current = route.rstrip("/") or "."
    dest = target.rstrip("/") or "."
    result = posixpath.relpath(dest, current)
    return ("./" if result == "." else result + "/") if target.endswith("/") or target == "" else result

def link(route, target, label, current=False):
    return f'<a href="{escape(relative(route,target),quote=True)}"'+(' aria-current="page"' if current else '')+f'>{escape(label)}</a>'

def shell(template, route, chapter, title, intro, content, *, nation="england", geo=False, home=False):
    root = relative(route, "")
    data = relative(route, "wales/data/" if nation == "wales" else "data/")
    head = template.split("</head>",1)[0]
    head = re.sub(r'<html[^>]*>',f'<html lang="en-GB" data-nation="{nation}" data-view="{chapter}" data-data-root="{data}">',head,count=1)
    page_title = escape(title) if home else f'{escape(title)} — Index of Indices'
    head = re.sub(r'<title>.*?</title>',f'<title>{page_title}</title>',head,count=1)
    head = re.sub(r'<meta name="description"[^>]*>','',head)
    head = head.replace('</title>',f'</title><meta name="description" content="{escape(intro,quote=True)}">',1)
    head = head.replace('href="./lineage.css"',f'href="{root}lineage.css"').replace('href="./vendor/leaflet.css"',f'href="{root}vendor/leaflet.css"')
    if not geo:
        head = re.sub(r'<link rel="stylesheet" href="[^"]*leaflet.css">','',head)
    head += f'<link rel="stylesheet" href="{root}editorial.css"></head>'
    nav = ''.join(link(route,p,label,chapter==p.rstrip('/')) for p,label in [
        ("weights/","01 Good place?"),("compare/","02 Spot the difference"),("connections/","03 Connections"),("meta/","04 Good index?")])
    if nation=="wales":
        nav = nav.replace(f'href="{relative(route,"weights/")}"',f'href="{relative(route,"wales/")}"').replace(f'href="{relative(route,"compare/")}"',f'href="{relative(route,"wales/compare/")}"')
    header = f'<header class="editorial-header"><a class="editorial-brand" href="{root}">Index of Indices.</a><div class="editorial-tools"><a href="{root}../">30DayMaps</a><button id="motion-toggle" type="button" aria-pressed="false">Reduce motion</button></div></header><nav class="chapter-nav" aria-label="Experiments">{nav}</nav>'
    hero = f'<section class="editorial-hero"><span class="eyebrow">{("A 30DayMaps experiment" if home else "Experiment "+next(x[4] for x in CHAPTERS if x[0].rstrip("/")==chapter))}</span><h1>{escape(title)}</h1><p>{escape(intro)}</p></section>'
    footer = '<footer class="editorial-footer"><p>An independent project. Each index belongs to its makers and keeps its own method and purpose. Scores made here are experiments, not official figures.</p><p><a href="https://github.com/tomcwxyz/30DayMaps/tree/main/explorations/index-of-indices">Code, data and method</a> · <a href="'+root+'connections/">All indices and sources</a></p></footer>'
    scripts = f'<script type="module" src="{root}motion.mjs"></script>'
    if geo: scripts += f'<script src="{root}vendor/leaflet.js"></script><script type="module" src="{root}app.mjs"></script>'
    elif chapter=="connections": scripts += f'<script type="module">import {{loadCatalogue}} from "{root}catalogue.mjs";loadCatalogue();</script>'
    elif chapter=="meta": scripts += f'<script type="module">import {{loadMeta}} from "{root}meta.mjs";loadMeta();</script>'
    return head+'<body><main class="editorial'+(' editorial-home' if home else '')+'">'+header+hero+content+footer+'</main>'+scripts+'</body></html>'

def nations(route,nation,chapter):
    e="weights/" if chapter=="weights" else "compare/"
    w="wales/" if chapter=="weights" else "wales/compare/"
    return '<nav class="nation-links" aria-label="National explorer"><span>Country:</span>'+link(route,e,"England",nation=="england")+link(route,w,"Wales / Cymru",nation=="wales")+'<small>Each country is ranked on its own.</small></nav>'

def end(route,target,label):
    return '<nav class="chapter-end" aria-label="Continue exploring">'+link(route,"","All four experiments")+link(route,target,label+" →")+'</nav>'

def geo_page(template, route, nation, chapter):
    root=relative(route,"")
    data=relative(route,"wales/data/" if nation=="wales" else "data/")
    dep="WIMD" if nation=="wales" else "IMD"
    local=between(template,'<details class="panel"><summary>Load your own data','<div class="layout">')
    status='<div class="notice" id="status" role="status">Loading national data…</div>'
    layout=between(template,'<div class="layout">','<section class="panel"><h2>Spot the difference')
    search=between(layout,'<label>Find a neighbourhood','<p><small>Rank 1')
    map_body=between(layout,'<section><label>Map comparison','</section></div>')+'</section>'
    map_body=map_body.replace('<h3 id="movement-title">Largest movements</h3><div id="movements"></div>','')
    source_footer=between(template,'<footer class="panel">','</footer>')+'</footer>'
    source_footer=source_footer.replace('href="./data/',f'href="{data}').replace('<footer class="panel">','<div class="source-notes">').replace('</footer>','</div>')
    method='<details class="depth"><summary>Data, method and limits</summary>'+local+source_footer+'</details>'
    nav=nations(route,nation,chapter)
    if chapter=="weights":
        aside=between(layout,'<aside>','</aside>')+'</aside>'
        map_body=re.sub(r'<label>Map comparison .*?</label>','',map_body,count=1)
        content=nav+'<div id="weight-summary" class="story-stat" aria-live="polite"><strong id="weight-number">—</strong><p id="weight-denominator">neighbourhoods drop out of the bottom 10% when you change the weights.</p></div>'
        content+='<div class="layout">'+aside+map_body+'</div><details class="depth"><summary>Which places move most?</summary><div id="movements"></div></details>'+method
        content+=status+end(route,"wales/compare/" if nation=="wales" else "compare/","Next: spot the difference")
        return shell(template,route,chapter,"Who says it's a good place?","Every index decides what matters most. What if you decided instead? Move the sliders and see which neighbourhoods drop in or out of the bottom 10%.",content,nation=nation,geo=True)
    map_body=map_body.replace('<h3 id="right-title">Experimental GPI</h3>','<h3 id="right-title">Lowest 10% overlap</h3>')
    map_body=map_body.replace('<option value="alternative">Published vs reweighted GPI</option>','<option value="alternative" hidden>Comparison unavailable</option>')
    summary='<div id="overlap-summary"><div class="story-stat"><strong id="overlap-number">—</strong><p id="overlap-description">Working out how far the two indices agree…</p></div><div class="overlap-bar" aria-hidden="true"><span id="gpi-only-segment"></span><span id="both-segment"></span><span id="dep-only-segment"></span></div><div class="overlap-labels"><div><strong id="gpi-only-count">—</strong><small>GPI only</small></div><div><strong id="both-count">—</strong><small>Both indices</small></div><div><strong id="dep-only-count">—</strong><small id="overlap-dep-label">'+dep+' only</small></div></div><small>Neighbourhoods in the bottom 10% of either index. Each part of the bar is sized by the number of places.</small></div>'
    content=nav+summary+'<h2>Where do they disagree?</h2>'+search+map_body
    content+='<details class="depth"><summary>Compare each part of the Good Place Index</summary><p>Correlation shows how closely two rankings agree. It doesn\'t tell you which one is right.</p><div id="comparison"></div><div id="domain-comparison"></div></details><details class="depth"><summary>The biggest disagreements</summary><div id="disagreements"></div></details>'+method+status+end(route,"connections/","Next: it\'s all connected")
    return shell(template,route,chapter,"Spot the difference",f"The Good Place Index and {dep} 2025 both try to find the places that are struggling most. Mostly they agree. Where they don't is the interesting part.",content,nation=nation,geo=True)

def render(root):
    template=(root/"index.html").read_text()
    welsh=(root/"wales/index.html").read_text()
    assert 'id="lineage-graph"' in template
    pages={}
    cards=[]
    for i,(route,title,point,desc,num) in enumerate(CHAPTERS):
        cards.append(f'<a class="chapter-card" style="--chapter-order:{i}" href="{route}"><div class="chapter-visual">{VISUALS[i]}</div><span class="eyebrow">Experiment {num}</span><h2>{escape(title)}</h2><p>{escape(point)} {escape(desc)}</p><span class="chapter-link">Explore →</span></a>')
    # Read the validated analysis generated during this build; no data fetch on the homepage.
    e=json.loads((root/"data/analysis.json").read_text())["imd"]
    w=json.loads((root/"wales/data/analysis.json").read_text())["imd"]
    assert e["n"]==33755 and w["n"]==1917
    gap=e["g"]-e["overlap"]
    lede=(f'<div class="story-stat home-stat"><strong>{gap:,}</strong><p>of the {e["g"]:,} neighbourhoods the Good Place Index puts in England\'s bottom 10% '
          f'are <em>not</em> in the bottom 10% on the official deprivation index. In Wales it\'s {w["g"]-w["overlap"]:,} of {w["g"]:,}. '
          '<a href="compare/">See where they disagree →</a></p></div>')
    nations_home=('<nav class="nation-links" aria-label="Country"><span>Country:</span>'
                  '<a href="weights/">England</a><a href="wales/">Wales / Cymru</a><small>Each country is ranked on its own.</small></nav>')
    about=('<section class="home-about"><h2>About this project</h2>'
           '<p>Eleven indices, two countries, four experiments. It starts with the <a href="https://www.lloydsbankfoundation.org.uk/our-impact/good-place-index/">Good Place Index</a> '
           'from Lloyds Bank Foundation and OCSI, and compares it with the English and Welsh deprivation indices. '
           'The family tree adds the Community Needs Index, Left Behind Neighbourhoods, the Social Fabric Index, IDACI, the Thriving Places Index, '
           'the Priority Places for Food Index, Access to Healthy Assets and Hazards, and mySociety\'s UK-wide deprivation index.</p>'
           '<p>This is an experiment, not an official ranking or advice on where to live. Rank 1 means the weakest measured conditions. It says nothing about the people who live there.</p></section>')
    content=lede+nations_home+'<div class="chapter-grid">'+''.join(cards)+'</div>'+about
    pages["index.html"]=shell(template,"","home","Index of Indices","Because what we really needed was another index. Rankings of neighbourhoods help decide where money and attention go. Every one rests on choices someone made. These four experiments show you those choices, and let you change them.",content,home=True)
    for nation,t,base in [("england",template,""),("wales",welsh,"wales/")]:
        weights=base or "weights/"
        compare=base+"compare/"
        pages[weights+"index.html"]=geo_page(t,weights,nation,"weights")
        pages[compare+"index.html"]=geo_page(t,compare,nation,"compare")
    route="connections/"
    lineage=between(template,'<section id="lineage"','</section><p><a href="./catalogue.json"')+'</section>'
    catalogue=between(template,'<label>Search indices','<section id="lineage"')
    story=('<section class="connection-story"><h2>When three measures are really two</h2>'
           '<p>Left Behind Neighbourhoods combines earlier deprivation and community need indices. '
           'Agreement between all three is not three independent pieces of evidence.</p>'
           '<div class="dependency-story"><div>English IMD series</div><div>Community Needs Index series</div><span aria-hidden="true">↘</span><span aria-hidden="true">↙</span><strong>Left Behind Neighbourhoods</strong></div>'
           '<p><a href="https://localtrust.org.uk/evidence-insights/left-behind-neighbourhoods/">Read the original definition</a></p></section>')
    content=story+lineage+'<details class="depth"><summary>All eleven indices, with what we could check about each</summary>'+catalogue+'</details><p><a href="../catalogue.json" download>Download every index and link (JSON)</a></p>'+end(route,"meta/","Next: who says it\'s a good index?")
    pages[route+"index.html"]=shell(template,route,"connections","It's all connected","Indices that look separate often share makers, data and methods. That matters. When two indices agree, it means less if they're built from the same parts.",content)
    route="meta/"
    meta=between(template,'<section class="panel" id="meta-index">','<footer class="panel">')
    meta=meta.replace('<h2>Make an index of indices</h2>','').replace('<h3>Decide how to rate the evidence</h3>','<details class="depth" id="meta-edit"><summary>Change the ratings</summary>').replace('<div id="meta-matrix"></div>','<div id="meta-matrix"></div></details>')
    pages[route+"index.html"]=shell(template,route,"meta","Who says it's a good index?","What makes an index worth trusting? Choose what matters to you, rate the evidence, and see how much is still unknown.",meta+end(route,"","Back to the start"))
    for name,html in pages.items():
        target=root/name
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(html,encoding="utf-8")
    print("Generated editorial pages:",", ".join(pages))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=Path)
    render(parser.parse_args().root)
