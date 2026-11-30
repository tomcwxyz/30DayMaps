"""Compare UK framed product and delivery choices; log retail recommendations only."""
from decimal import Decimal, ROUND_CEILING
import os
from urllib.error import HTTPError
from maps.peaks_quotes import request
from maps.peaks_frame_verify import geometry, SIZES

BASE = "https://api.prodigi.com/v4.0"
# Exact product IDs from Prodigi's published catalogue. Non-A-series formats
# are separate candidate sizes; never substitute them for an A-series order.
CANDIDATES = {
    "A4": ["GLOBAL-CFP-A4"],
    "A3": ["GLOBAL-CFP-A3"],
    "A2": ["GLOBAL-CFP-A2"],
    "pano75": ["GLOBAL-CFP-10X30"],
    "pano90": ["GLOBAL-CFP-12X36"],
    "20x25cm": ["GLOBAL-FRA-ALU-8X10"],
    "28x35.5cm": ["GLOBAL-BFP-11X14"],
    "40x50cm": ["GLOBAL-BFP-16X20"],
    "45x60cm": ["GLOBAL-BFP-18X24"],
    "60x90cm": ["GLOBAL-FRA-ALU-24X36"],
}



def price(total, margin, reserve=Decimal(".05")):
    p = (total + Decimal("1.20")) / (Decimal(".985") - margin - reserve)
    return int(p.to_integral_value(rounding=ROUND_CEILING))


def compare(key):
    for paper, skus in CANDIDATES.items():
        for sku in skus:
            try:
                p = request(f"{BASE}/products/{sku}", key).get("product", {})
            except HTTPError as e:
                if e.code in (401, 403):
                    raise SystemExit("Prodigi authentication failed") from None
                print(f"{paper} {sku}: catalogue HTTP {e.code}")
                continue
            colours = ("black", "gold", "silver") if "FRA-ALU" in sku else ("black", "natural", "white")
            for finish in colours:
                if paper in SIZES and not geometry(p, paper, finish)[0]:
                    print(f"{paper} {sku} {finish}: exact-size UK variant not verified")
                    continue
                colour = next((c for c in p.get("attributes", {}).get("color", []) if c.lower() == finish), None)
                if not colour or not any("GB" in v.get("shipsTo", []) and v.get("attributes", {}).get("color") == colour for v in p.get("variants", [])):
                    print(f"{paper} {sku} {finish}: no UK variant")
                    continue
                try:
                    r = request(f"{BASE}/quotes", key, {"destinationCountryCode":"GB", "currencyCode":"GBP",
                        "items":[{"sku":sku,"copies":1,"attributes":{"color":colour},"assets":[{"printArea":"default"}]}]})
                except HTTPError as e:
                    if e.code in (401,403):
                        raise SystemExit("Prodigi authentication failed") from None
                    print(f"{paper} {sku} {finish}: quote HTTP {e.code}")
                    continue
                if str(r.get("outcome", "")).lower() not in ("created", "ok"):
                    print(f"{paper} {sku} {finish}: quote not OK ({r.get('outcome', 'unknown')})")
                    continue
                for q in r.get("quotes", []):
                    method = q.get("shipmentMethod", "").lower()
                    if method not in ("budget", "standard"):
                        continue
                    if {s.get("fulfillmentLocation", {}).get("countryCode") for s in q.get("shipments", [])} != {"GB"}:
                        continue
                    c = q.get("costSummary", {})
                    try:
                        costs = [c[n] for n in ("items","shipping","totalTax","totalCost")]
                        if any(v.get("currency") != "GBP" for v in costs):
                            raise ValueError("currency mismatch")
                        item, ship, tax, total = (Decimal(v["amount"]) for v in costs)
                        branding = Decimal(c.get("branding", {}).get("amount", "0"))
                        if not all(v.is_finite() and v >= 0 for v in (item,ship,tax,total,branding)) or total <= 0:
                            raise ValueError("invalid cost")
                        if abs(item + ship + tax + branding - total) > Decimal(".02"):
                            raise ValueError("cost reconciliation")
                    except (KeyError, ValueError, ArithmeticError):
                        print(f"{paper} {sku} {finish} {method}: HOLD inconsistent quote")
                        continue
                    print(f"{paper} {sku} {finish} {method}: retail GBP {price(total,Decimal('.10'))} at 10%, {price(total,Decimal('.15'))} at 15%, {price(total,Decimal('.25'))} at 25%; costs reconciled")
    

if __name__ == "__main__":
    compare(os.environ["PRODIGI_API_KEY"])
