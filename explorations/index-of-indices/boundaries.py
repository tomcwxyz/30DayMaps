"""Fetch complete national ONS 2021 BSC boundaries in bounded batches."""
import argparse
import json
import sys
import urllib.request
import urllib.parse
import time
from pathlib import Path

BASE = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Lower_layer_Super_Output_Areas_December_2021_Boundaries_EW_BSC_V4/FeatureServer/0/query"

def get(params):
    for attempt in range(3):
        try:
            req=urllib.request.Request(BASE+"?"+urllib.parse.urlencode(params),headers={"User-Agent":"30DayMaps/IndexOfIndices (research)"})
            with urllib.request.urlopen(req,timeout=60) as resp:
                data=json.load(resp)
            if "error" in data:
                raise RuntimeError(str(data["error"]))
            return data
        except Exception:
            if attempt==2: raise
            time.sleep(2**attempt)

def checked_features(expected, data):
    if data.get("type") != "FeatureCollection":
        raise ValueError("Expected GeoJSON FeatureCollection")
    features=[]
    for f in data.get("features",[]):
        props=f.get("properties",{})
        code=props.get("LSOA21CD") or props.get("lsoa21cd") or props.get("lsoa21_code")
        if code in expected:
            if not f.get("geometry") or f["geometry"]["type"] not in ("Polygon","MultiPolygon"):
                raise ValueError("Invalid feature "+code)
            features.append({"type":"Feature","properties":{"LSOA21CD":code},"geometry":f["geometry"]})
    if len(features)!=len(expected) or {f["properties"]["LSOA21CD"] for f in features}!=expected:
        raise ValueError("Bulk boundary coverage mismatch")
    return features

def bulk(expected,url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"30DayMaps/IndexOfIndices"}),timeout=180) as response:
        return checked_features(expected,json.load(response))

def local(expected,path):
    path=Path(path)
    if path.suffix.lower() in (".geojson",".json"):
        return checked_features(expected,json.loads(path.read_text()))
    import geopandas as gpd
    frame=gpd.read_file(str(path))
    if frame.crs is None:
        raise ValueError("Boundary CRS missing")
    return checked_features(expected,json.loads(frame.to_crs(4326).to_json()))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ranks")
    parser.add_argument("output")
    parser.add_argument("--local",help="Local GeoJSON, shapefile, zipped shapefile or GeoPackage")
    args=parser.parse_args()
    ranks=json.loads(Path(args.ranks).read_text())
    expected={r["code"] for r in ranks}
    import re
    national = (len(expected)==33755 and all(re.fullmatch(r"E010\d{5}",c) for c in expected)) or (len(expected)==1917 and all(re.fullmatch(r"W010\d{5}",c) for c in expected))
    if not national or len(ranks)!=len(expected):
        raise ValueError("Expected complete English or Welsh 2021 LSOA ranks")
    if args.local:
        features=local(expected,args.local)
        Path(args.output).write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
        print("Validated local boundary coverage:",len(features))
        return
    urls=[
        "https://open-geography-portalx-ons.hub.arcgis.com/api/download/v1/items/04c65a08ecff4858bffc16e9ca9356f4/geojson?layers=0",
        "https://open-geography-portalx-ons.hub.arcgis.com/api/download/v1/items/b976e08d5c894df3901963469bd4f84f/geojson?layers=0",
        "https://hub.arcgis.com/api/v3/datasets/04c65a08ecff4858bffc16e9ca9356f4_0/downloads/data?format=geojson&spatialRefId=4326"
    ]
    for url in urls:
        try:
            features=bulk(expected,url)
            Path(args.output).write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
            print("Validated bulk boundary coverage:",len(features),url)
            return
        except Exception as exc:
            print("Bulk download unavailable:",url,exc)
    print("Attempting service batches")
    features=[]
    seen=set()
    ordered=sorted(expected)
    for start in range(0,len(ordered),200):
        batch=ordered[start:start+200]
        where="LSOA21CD IN ("+",".join("'"+x+"'" for x in batch)+")"
        data=get({"where":where,"outFields":"LSOA21CD","returnGeometry":"true","outSR":"4326","f":"geojson"})
        returned=data.get("features",[])
        if data.get("exceededTransferLimit") or {f["properties"]["LSOA21CD"] for f in returned}!=set(batch) or len(returned)!=len(batch):
            raise ValueError("Incomplete boundary batch at "+str(start))
        for f in returned:
            code=f["properties"]["LSOA21CD"]
            if code in seen or not f.get("geometry") or f["geometry"]["type"] not in ("Polygon","MultiPolygon"):
                raise ValueError("Invalid feature "+code)
            seen.add(code)
            f["properties"]={"LSOA21CD":code}
            features.append(f)
    if seen!=expected: raise ValueError("National coverage mismatch")
    Path(args.output).write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
    print("Validated boundary coverage:",len(seen))
if __name__=="__main__": main()
