"""Prepare national GPI/IMD ranks; explicit source headers avoid guessing."""
import argparse
import json
from pathlib import Path
import pandas as pd

N = 33755
PREFIX = 'E'
DOMAIN_KEYS = ("opportunities", "wellbeing", "resilience", "connections", "agency")

def read(path, sheet, header):
    if Path(path).suffix.lower() == ".csv":
        return pd.read_csv(path, header=header, dtype=str)
    return pd.read_excel(path, sheet_name=sheet, header=header, dtype=str)

def ranks(frame, col, direction):
    vals = pd.to_numeric(frame[col], errors="raise")
    if vals.isna().any() or ((vals % 1) != 0).any() or not vals.between(1, N).all():
        raise ValueError(f"{col}: expected integer national ranks in 1..{N}")
    vals = vals.astype(int)
    return N + 1 - vals if direction == "strongest-first" else vals

def codes(frame, col):
    vals = frame[col].str.strip()
    if len(vals) != N or not vals.str.fullmatch(PREFIX + r"010\d{5}").fillna(False).all() or vals.duplicated().any():
        raise ValueError(f"Expected {N:,} distinct national 2021 LSOA codes")
    return vals

def main():
    global N, PREFIX
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("gpi")
    p.add_argument("--nation",choices=["england","wales"],default="england")
    p.add_argument("--sheet", default=0)
    p.add_argument("--header", type=int, default=0, help="zero-based header row")
    p.add_argument("--inspect", action="store_true")
    p.add_argument("--code", default="LSOA Code")
    p.add_argument("--name", default="LSOA Name")
    p.add_argument("--rank", default="Good Place Index (GPI) Rank")
    for key in DOMAIN_KEYS:
        p.add_argument("--"+key, default=f"GPI {dict(connections='Trusted Connections').get(key,key.title())} Domain Rank")
    p.add_argument("--direction", choices=["weakest-first","strongest-first"], default="strongest-first")
    p.add_argument("--imd")
    p.add_argument("--imd-code", default="LSOA code (2021)")
    p.add_argument("--imd-rank", default="Index of Multiple Deprivation (IMD) Rank (where 1 is most deprived)")
    p.add_argument("--imd-header", type=int, default=0)
    p.add_argument("--output", default="national-ranks.json")
    a = p.parse_args()
    if a.nation == 'wales': N, PREFIX = 1917, 'W'
    sheet = int(a.sheet) if str(a.sheet).isdigit() else a.sheet
    if a.inspect:
        if Path(a.gpi).suffix.lower() != ".csv":
            print("Sheets:", pd.ExcelFile(a.gpi).sheet_names)
        frame = read(a.gpi, sheet, a.header)
        print("Columns:", list(frame.columns))
        print(frame.head(3).to_string(index=False))
        return
    if not all(getattr(a,k) for k in ("code","rank","direction",*DOMAIN_KEYS)):
        p.error("Specify code, rank, rank direction and all five domain rank headers; use --inspect first")
    frame = read(a.gpi, sheet, a.header)
    code = codes(frame,a.code)
    rank = ranks(frame,a.rank,a.direction)
    ds = [ranks(frame,getattr(a,k),a.direction) for k in DOMAIN_KEYS]
    scores = [pd.to_numeric(frame[getattr(a,k).replace(" Rank"," Score")], errors="raise") for k in DOMAIN_KEYS]
    if any(s.isna().any() or not s.between(0,100.00001).all() for s in scores):
        raise ValueError("Invalid transformed domain scores")
    imd = {}
    if a.imd:
        other = read(a.imd,0,a.imd_header)
        imd = dict(zip(codes(other,a.imd_code),ranks(other,a.imd_rank,"weakest-first")))
        if set(imd) != set(code):
            raise ValueError("GPI and IMD geography mismatch")
    out = []
    for i,c in enumerate(code):
        row = {"code":c,"rank":int(rank.iloc[i]),"domains":[int(d.iloc[i]) for d in ds],"scores":[float(s.iloc[i]) for s in scores]}
        if "Local Authority Name" in frame:
            row["authority"] = str(frame["Local Authority Name"].iloc[i])
        if a.name and pd.notna(frame[a.name].iloc[i]):
            row["name"] = str(frame[a.name].iloc[i])
        if imd:
            row["imd"] = int(imd[c])
        out.append(row)
    Path(a.output).write_text(json.dumps(out,separators=(",",":")), encoding="utf-8")
    print(f"Wrote {len(out)} national rows to {a.output}")

if __name__ == "__main__":
    main()
