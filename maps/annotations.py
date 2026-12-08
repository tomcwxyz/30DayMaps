"""Validated WGS84 annotations, rendered at physical print size."""
import math
import re
import unicodedata

from pyproj import Transformer
from shapely.geometry import Point
from matplotlib import patheffects


def validate(raw):
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > 3:
        raise ValueError("Add up to three landmarks")
    result = []
    for a in raw:
        if not isinstance(a, dict):
            raise ValueError("Invalid landmark")
        lat, lon = a.get("lat"), a.get("lon")
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)
               for v in (lat, lon)) or abs(lat) > 85 or abs(lon) > 180:
            raise ValueError("Invalid landmark location")
        label = a.get("label")
        if not isinstance(label, str):
            raise ValueError("Add a landmark label")
        label = " ".join(re.sub(r"[\x00-\x1f\x7f\u2028\u2029]", " ", unicodedata.normalize("NFC", label)).split())
        if not 1 <= len(label) <= 40 or a.get("style") not in ("label", "building", "heart") or a.get("position") not in ("auto", "left", "right", "above"):
            raise ValueError("Invalid landmark design")
        colours = {}
        for key in ("text_colour", "icon_colour"):
            value = a.get(key)
            if value is None or value == "":
                continue
            if not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
                raise ValueError("Invalid landmark colour")
            colours[key] = value.upper()
        result.append(dict(lat=lat, lon=lon, label=label, style=a["style"], position=a["position"], **colours))
    return result


def draw(ax, annotations, buildings, bounds, map_w, map_h, title_pt, ink, bg):
    if not annotations:
        return
    if buildings.crs is None:
        raise ValueError("Landmark rendering needs a map projection")
    transform = Transformer.from_crs(4326, buildings.crs, always_xy=True)
    xmin, ymin, xmax, ymax = bounds
    fpt = max(8, title_pt * .28)
    f = fpt * 25.4 / 72
    pad = f * .6
    for a in annotations:
        icon = a.get("icon_colour") or ink
        text = a.get("text_colour") or ink
        x, y = transform.transform(a["lon"], a["lat"])
        if not (xmin <= x <= xmax and ymin <= y <= ymax):
            raise ValueError(f"Landmark outside print: {a['label']}")
        if a["style"] == "building":
            p = Point(x, y)
            matches = buildings.loc[buildings.geometry.covers(p)]
            if matches.empty:
                raise ValueError(f"No building at landmark: {a['label']}")
            smallest = int(matches.geometry.area.to_numpy().argmin())
            matches.iloc[[smallest]].plot(ax=ax, facecolor=bg, edgecolor=icon, linewidth=fpt*.22, zorder=5)
        mx, my = (x-xmin)/(xmax-xmin)*map_w, (ymax-y)/(ymax-ymin)*map_h
        w = min(map_w-2*pad, len(a["label"])*f*.7+2*pad)
        direction = a["position"] if a["position"] != "auto" else ("right" if mx < map_w/2 else "left")
        tx = mx + (w/2+f*1.4 if direction == "right" else -w/2-f*1.4 if direction == "left" else 0)
        ty = my - f*(2.1 if direction == "above" else 1.2)
        tx = max(w/2+pad,min(map_w-w/2-pad,tx))
        ty = max(f/2+pad,min(map_h-f/2-pad,ty))
        xx, yy = xmin+tx/map_w*(xmax-xmin), ymax-ty/map_h*(ymax-ymin)
        line, = ax.plot([x,xx],[y,yy],color=icon,lw=fpt*.13,zorder=6)
        line.set_path_effects([patheffects.withStroke(linewidth=fpt*.36, foreground=bg)])
        if a["style"] == "heart":
            ax.text(x,y,"♥",ha="center",va="center",fontsize=fpt*1.7,color=icon,zorder=7,
                    path_effects=[patheffects.withStroke(linewidth=fpt*.25,foreground=bg)])
        else:
            ax.plot(x,y,"o",markersize=fpt*.64,markerfacecolor=icon,markeredgecolor=bg,
                    markeredgewidth=fpt*.16,zorder=7)
        ax.text(xx,yy,a["label"],ha="center",va="center",fontsize=fpt,fontweight="semibold",
                color=text,zorder=8,bbox=dict(facecolor=bg,edgecolor="none",boxstyle="square,pad=0.3"),
                clip_on=True, parse_math=False)
