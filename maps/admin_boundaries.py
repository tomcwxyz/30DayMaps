"""Pinned May 2026 ONS UK local authority boundary source for Footprints."""
import re

import geopandas as gpd
import requests
from shapely.geometry import shape
from shapely import make_valid

URL = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_May_2026_Boundaries_UK_BGC/FeatureServer/0/query"
CREDIT = "Contains OS data © Crown copyright and database right 2026; ONS 2026"


def valid_code(code):
    return isinstance(code, str) and re.fullmatch(r"[ENSW]\d{8}", code) is not None


def fetch(code, crs, session=requests):
    if not valid_code(code):
        raise ValueError("Unknown council boundary")
    response = session.get(URL, params={
        "where": f"LAD26CD = '{code}'", "outFields": "LAD26CD,LAD26NM",
        "returnGeometry": "true", "outSR": "4326", "f": "geojson",
        "resultRecordCount": "1", "orderByFields": "LAD26NM",
    }, timeout=30)
    response.raise_for_status()
    features = response.json().get("features", [])
    if len(features) != 1 or features[0]["properties"]["LAD26CD"] != code:
        raise ValueError("Council boundary unavailable")
    geom = shape(features[0]["geometry"])
    if geom.geom_type not in ("Polygon", "MultiPolygon") or geom.is_empty:
        raise ValueError("Invalid council boundary")
    if not geom.is_valid:
        geom = make_valid(geom)
    return gpd.GeoSeries([geom], crs=4326).to_crs(crs)
