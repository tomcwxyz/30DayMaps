"""Read-only Prodigi audit for Peaks and Footprints unframed prints; never submits orders."""
import argparse
import csv
import io
import json
import os
import time
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def request(url, key, payload=None, method=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = Request(url, data=data, method=method, headers={
        "X-API-Key": key, "Content-Type": "application/json"
    })
    for attempt in range(3):
        try:
            with urlopen(req, timeout=30) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (TimeoutError, URLError, ConnectionError):
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def valid_cost(value):
    try:
        amount = Decimal(str(value))
        return amount.is_finite() and amount >= 0
    except InvalidOperation:
        return False


def report(shop, key, env, countries):
    base = "https://api.prodigi.com/v4.0" if env == "live" else "https://api.sandbox.prodigi.com/v4.0"
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["environment", "paper", "finish", "sku", "country", "currency", "item", "shipping",
                     "tax", "total", "fulfilment_country", "dimensions", "status"])
    variants = [(paper, "unframed", info["prodigi_sku"]) for paper, info in shop["sizes"].items()]
    catalogue = {}
    for paper, finish, sku in variants:
        if sku not in catalogue:
            try:
                catalogue[sku] = request(f"{base}/products/{sku}", key).get("product", {})
            except HTTPError as error:
                if error.code in (401, 403):
                    raise SystemExit(f"Prodigi authentication failed (HTTP {error.code})") from None
                catalogue[sku] = {"error": error.code}
            except (TimeoutError, URLError, ConnectionError):
                catalogue[sku] = {"error": "network timeout"}
        product = catalogue[sku]
        dimensions = json.dumps(product.get("productDimensions", {}), separators=(",", ":"))
        for country in countries:
            currency = "GBP" if country == "GB" else "EUR"
            row = [env, paper, finish, sku, country, currency]
            if "error" in product or not product:
                writer.writerow(row + [""] * 5 + [dimensions, "product lookup failed " + str(product.get("error", ""))])
                continue
            item = {"sku": sku, "copies": 1, "assets": [{"printArea": "default"}]}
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
                local = bool(origins) and set(origins.split(",")) <= set(shop["eu"]["candidate_countries"] if country != "GB" else ["GB"])
                verified = (result.get("outcome") in ("Ok", "Created") and local and all(valid_cost(cost) for cost in costs) and all(summary.get(n, {}).get("currency") == currency for n in ("items", "shipping", "totalTax", "totalCost")))
                writer.writerow(row + costs + [origins, dimensions, "review: local quote" if verified else "hold: missing cost, currency or local origin"])
            except HTTPError as error:
                if error.code in (401, 403):
                    raise SystemExit(f"Prodigi authentication failed (HTTP {error.code})") from None
                writer.writerow(row + [""] * 5 + [dimensions, f"quote HTTP {error.code}"])
            except (TimeoutError, URLError, ConnectionError):
                writer.writerow(row + [""] * 5 + [dimensions, "hold: network timeout"])
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env", choices=["sandbox", "live"], default=os.environ.get("PRODIGI_ENV") or "sandbox")
    parser.add_argument("--countries", nargs="+", default=["GB", "IE", "FR", "DE", "NL", "ES"])
    parser.add_argument("--all-eu", action="store_true")
    parser.add_argument("--uk-only", action="store_true", help="Audit UK only")
    parser.add_argument("--output", required=True)
    parser.add_argument("--shop", choices=["peaks", "footprints", "both"], default="footprints")
    args = parser.parse_args()
    brands = ["footprints", "peaks"] if args.shop == "both" else [args.shop]
    shop = json.loads((ROOT / "web" / brands[0] / "shop.json").read_text())
    for brand in brands[1:]:
        other = json.loads((ROOT / "web" / brand / "shop.json").read_text())
        if set(shop["eu"]["candidate_countries"]) != set(other["eu"]["candidate_countries"]):
            raise SystemExit("Shop country lists differ; audit separately")
        for paper, info in other["sizes"].items():
            if paper in shop["sizes"] and shop["sizes"][paper]["prodigi_sku"] != info["prodigi_sku"]:
                raise SystemExit("Shared paper uses different supplier SKUs; audit separately")
            shop["sizes"][paper] = info
    countries = ["GB"] if args.uk_only else (["GB", *shop["eu"]["candidate_countries"]] if args.all_eu else args.countries)
    if not set(countries) <= {"GB", *shop["eu"]["candidate_countries"]}:
        parser.error("Only UK and EU countries are supported")
    result = report(shop, os.environ["PRODIGI_API_KEY"], args.env, countries)
    # Prevent accidental disclosure of account-specific prices in this public repository.
    output = Path(args.output).expanduser().resolve()
    if output.is_relative_to(ROOT):
        parser.error("Choose an output path outside the public repository")
    output.write_text(result, encoding="utf-8")
    output.chmod(0o600)
    print("Quote audit complete. No orders submitted. Keep the report private.")


if __name__ == "__main__":
    main()
