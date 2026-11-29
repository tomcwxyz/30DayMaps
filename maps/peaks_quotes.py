"""Read-only Prodigi product and price audit for Peaks; never submits orders."""
import argparse
import csv
import io
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

CONFIG = Path(__file__).resolve().parents[1] / "web/peaks/shop.json"


def request(url, key, payload=None, method=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = Request(url, data=data, method=method, headers={
        "X-API-Key": key, "Content-Type": "application/json"
    })
    with urlopen(req, timeout=30) as response:
        return json.load(response)


def report(shop, key, env, countries):
    base = "https://api.prodigi.com/v4.0" if env == "live" else "https://api.sandbox.prodigi.com/v4.0"
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["environment", "paper", "finish", "sku", "country", "currency", "item", "shipping",
                     "tax", "total", "fulfilment_country", "dimensions", "status"])
    variants = [(paper, "unframed", info["prodigi_sku"]) for paper, info in shop["sizes"].items()]
    candidates = {paper: info["prodigi_sku"] for paper, info in shop["frames"]["sizes"].items()}
    candidates.update({"pano75": "GLOBAL-CFP-10X30", "pano90": "GLOBAL-CFP-12X36"})
    # A-series SKUs are candidates; audit the documented backloader alternatives too.
    alternatives = [(paper, colour, f"GLOBAL-CFP-{paper}-BACKLOADER")
                    for paper in ("A4", "A3", "A2") for colour in shop["frames"]["colours"]]
    variants += [(paper, colour, sku) for paper, sku in candidates.items() for colour in shop["frames"]["colours"]]
    variants += alternatives
    catalogue = {}
    for paper, finish, sku in variants:
        if sku not in catalogue:
            try:
                catalogue[sku] = request(f"{base}/products/{sku}", key).get("product", {})
            except HTTPError as error:
                if error.code in (401, 403):
                    raise SystemExit(f"Prodigi authentication failed (HTTP {error.code})") from None
                catalogue[sku] = {"error": error.code}
        product = catalogue[sku]
        dimensions = json.dumps(product.get("productDimensions", {}), separators=(",", ":"))
        colours = product.get("attributes", {}).get("color", [])
        # Use catalogue's exact spelling for quote requests.
        colour = next((c for c in colours if c.lower() == finish), None)
        for country in countries:
            currency = "GBP" if country == "GB" else "EUR"
            row = [env, paper, finish, sku, country, currency]
            if "error" in product or not product:
                writer.writerow(row + [""] * 5 + [dimensions, "product lookup failed " + str(product.get("error", ""))])
                continue
            if finish != "unframed" and not colour:
                writer.writerow(row + [""] * 5 + [dimensions, "colour not in catalogue"])
                continue
            matches = [v for v in product.get("variants", [])
                       if country in v.get("shipsTo", []) and (not colour or v.get("attributes", {}).get("color") == colour)]
            if product.get("variants") and not matches:
                writer.writerow(row + [""] * 5 + [dimensions, "variant not available in destination"])
                continue
            item = {"sku": sku, "copies": 1, "assets": [{"printArea": "default"}]}
            if colour:
                item["attributes"] = {"color": colour}
            try:
                result = request(f"{base}/quotes", key, {
                    "shippingMethod": "standard", "destinationCountryCode": country,
                    "currencyCode": currency, "items": [item]
                })
                quote = next((q for q in result.get("quotes", []) if q.get("shipmentMethod", "").lower() == "standard"), None)
                if not quote:
                    writer.writerow(row + [""] * 5 + [dimensions, "no standard quote"])
                    continue
                summary = quote.get("costSummary", {})
                costs = [summary.get(name, {}).get("amount", "") for name in ("items", "shipping", "totalTax", "totalCost")]
                origins = ",".join(sorted({s.get("fulfillmentLocation", {}).get("countryCode", "") for s in quote.get("shipments", [])}))
                writer.writerow(row + costs + [origins, dimensions, result.get("outcome", "unknown") + (f"; supplier colour={colour}" if colour else "")])
            except HTTPError as error:
                if error.code in (401, 403):
                    raise SystemExit(f"Prodigi authentication failed (HTTP {error.code})") from None
                writer.writerow(row + [""] * 5 + [dimensions, f"quote HTTP {error.code}"])
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env", choices=["sandbox", "live"], default=os.environ.get("PRODIGI_ENV") or "sandbox")
    parser.add_argument("--countries", nargs="+", default=["GB", "IE", "FR", "DE", "NL", "ES"])
    parser.add_argument("--all-eu", action="store_true")
    parser.add_argument("--uk-only", action="store_true", help="Audit UK only")
    parser.add_argument("--output", default="peaks-quotes.csv")
    args = parser.parse_args()
    shop = json.loads(CONFIG.read_text())
    countries = ["GB"] if args.uk_only else (["GB", *shop["eu"]["candidate_countries"]] if args.all_eu else args.countries)
    if not set(countries) <= {"GB", *shop["eu"]["candidate_countries"]}:
        parser.error("Only UK and EU countries are supported")
    result = report(shop, os.environ["PRODIGI_API_KEY"], args.env, countries)
    Path(args.output).write_text(result, encoding="utf-8")
    print("Quote audit complete. No orders submitted. Keep the report private.")


if __name__ == "__main__":
    main()
