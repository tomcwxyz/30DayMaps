"""Resolve publisher download links and validate the official WIMD overall ranks."""
import argparse
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse, unquote
from urllib.request import Request, urlopen
import pandas as pd

GPI_PAGE = "https://www.lloydsbankfoundation.org.uk/our-impact/good-place-index/"
WIMD_PAGE = "https://www.gov.wales/welsh-index-multiple-deprivation-2025"
GPI_HASH = "a755137c2dffd08bb6a4b7b77ba02c23c017fa0186da40e9c0028d814175099b"

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.current = None
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.current = [dict(attrs).get("href", ""), ""]
    def handle_data(self, data):
        if self.current:
            self.current[1] += data + " "
    def handle_endtag(self, tag):
        if tag == "a" and self.current:
            self.links.append(tuple(self.current))
            self.current = None

def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; IndexOfIndices research)"}), timeout=90) as r:
        return r.read()

def resolve(page, predicate):
    parser = Links()
    parser.feed(fetch(page).decode("utf-8", errors="replace"))
    links = sorted(set(urljoin(page, href) for href, label in parser.links if predicate(unquote(href).lower(), " ".join(label.lower().split()))))
    links = [u for u in links if urlparse(u).scheme == "https" and urlparse(u).hostname == urlparse(page).hostname]
    if len(links) != 1:
        raise ValueError(f"Expected one matching official download from {page}, found {links}")
    return links[0]

def get_gpi(out):
    url = resolve(GPI_PAGE, lambda href, label: href.endswith(".xls") and ("good-place-index-and-domains-wales" in href or "raw data - wales" in label))
    data = fetch(url)
    digest = hashlib.sha256(data).hexdigest()
    if digest != GPI_HASH:
        raise ValueError(f"Welsh source differs from supplied workbook; review before release: {digest}")
    out.write_bytes(data)
    print("Verified exact Welsh source workbook", url, digest)
    return url

def get_wimd(out):
    url = resolve(WIMD_PAGE, lambda href, label: href.endswith(".ods") and ("index and domain ranks by small area" in label or ("index-and-domain-ranks" in href and "small-area" in href)))
    data = fetch(url)
    out.write_bytes(data)
    print("WIMD source", url, hashlib.sha256(data).hexdigest())
    return url

def extract_wimd(path, codes, out):
    # The ODS may have multi-row headers. Accept only a rank column associated with the
    # overall WIMD measure, accompanied by exactly the same 1,917 unique geography codes.
    book = pd.ExcelFile(path, engine="odf")
    matches = {}
    for sheet in book.sheet_names:
        frame = pd.read_excel(book, sheet_name=sheet, header=None, dtype=str)
        for code_col in frame.columns:
            col = frame[code_col].fillna("").str.strip()
            mask = col.str.fullmatch(r"W010\d{5}")
            if mask.sum() != len(codes) or set(col[mask]) != codes or col[mask].duplicated().any():
                continue
            first = mask[mask].index[0]
            for rank_col in frame.columns:
                if rank_col == code_col:
                    continue
                head = " ".join(frame.loc[:first-1, rank_col].dropna().astype(str)).lower() if first else ""
                head = " ".join(head.split())
                if not ("rank" in head and ("overall" in head or "wimd" in head or "index of multiple deprivation" in head)):
                    continue
                if any(word in head for word in ("decile", "quintile", "quartile", "group", "domain", "2019")):
                    continue
                ranks = pd.to_numeric(frame.loc[mask,rank_col], errors="coerce")
                if ranks.isna().any() or (ranks % 1 != 0).any() or set(ranks.astype(int)) != set(range(1,len(codes)+1)):
                    continue
                result = dict(zip(col[mask], ranks.astype(int)))
                key = tuple(sorted(result.items()))
                matches[key] = (sheet, head, result)
    if len(matches) != 1:
        raise ValueError(f"Could not identify one unambiguous complete WIMD overall rank series; found {len(matches)}")
    sheet, head, values = next(iter(matches.values()))
    pd.DataFrame({"code": list(values), "rank": list(values.values())}).to_csv(out, index=False)
    print("Validated WIMD overall ranks:", sheet, head, len(values))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("work",type=Path)
    parser.add_argument("--local-gpi",type=Path)
    parser.add_argument("--local-wimd",type=Path)
    args=parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    gpi=args.work/"gpi-wales.xls"
    wimd=args.work/"wimd.ods"
    if args.local_gpi:
        data=args.local_gpi.read_bytes()
        if hashlib.sha256(data).hexdigest()!=GPI_HASH:
            raise ValueError("Local workbook differs from the supplied Welsh source")
        gpi.write_bytes(data)
        gpi_url=GPI_PAGE
    else:
        gpi_url=get_gpi(gpi)
    frame=pd.read_excel(gpi, sheet_name="GPI Data Wales",dtype=str)
    codes=set(frame["LSOA Code"].str.strip())
    if len(frame)!=1917 or len(codes)!=1917 or not all(re.fullmatch(r"W010\d{5}",c) for c in codes):
        raise ValueError("Incomplete Welsh workbook")
    if args.local_wimd:
        wimd.write_bytes(args.local_wimd.read_bytes())
        wimd_url=WIMD_PAGE
    else:
        wimd_url=get_wimd(wimd)
    extract_wimd(wimd,codes,args.work/"wimd-ranks.csv")
    (args.work/"sources.json").write_text(json.dumps({"gpi":gpi_url,"gpi_sha256":GPI_HASH,"wimd":wimd_url,"wimd_sha256":hashlib.sha256(wimd.read_bytes()).hexdigest()},indent=2))

if __name__=="__main__":
    main()
