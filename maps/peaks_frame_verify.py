"""UK frame launch checks. Live catalogue is GET-only; all test orders go to sandbox."""
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from maps.peaks_quotes import request

LIVE = "https://api.prodigi.com/v4.0"
SANDBOX = "https://api.sandbox.prodigi.com/v4.0"
SIZES = {"A4": (210, 297), "A3": (297, 420), "A2": (420, 594), "pano75": (250, 750), "pano90": (300, 900)}
SHOP = Path(__file__).resolve().parents[1] / "web/peaks/shop.json"
ASSET = "https://pwintyimages.blob.core.windows.net/samples/stars/test-sample-grey.png"


def geometry(product, paper, colour):
    d = product.get("productDimensions", {})
    factor = {"mm": 1, "cm": 10, "in": 25.4, "inch": 25.4}.get(str(d.get("units", "")).lower())
    if not factor:
        return False, "unknown dimension units"
    expected = SIZES[paper]
    try:
        actual = sorted((float(d["width"]) * factor, float(d["height"]) * factor))
        if any(abs(a - e) / e > .025 for a, e in zip(actual, expected)):
            return False, "size mismatch"
        variants = [v for v in product.get("variants", []) if "GB" in v.get("shipsTo", [])
                    and str(v.get("attributes", {}).get("color", "")).lower() == colour]
        for v in variants:
            p = v.get("printAreaSizes", {}).get("default", {})
            w, h = int(p.get("horizontalResolution", 0)), int(p.get("verticalResolution", 0))
            if not w or not h or abs((max(w, h) / min(w, h)) / (expected[1] / expected[0]) - 1) > .025:
                return False, "print area aspect mismatch or missing"
        if not variants:
            return False, "missing UK colour variant"
        return True, f"{actual[0]:.1f} × {actual[1]:.1f} mm; supplier colour={variants[0]['attributes']['color']}"
    except (ValueError, TypeError, KeyError, ZeroDivisionError):
        return False, "missing or invalid dimensions"


def check_catalogue(shop, key):
    all_ok = True
    for paper, item in shop["frames"]["sizes"].items():
        product = request(f"{LIVE}/products/{item['prodigi_sku']}", key).get("product", {})
        for colour in shop["frames"]["colours"]:
            ok, detail = geometry(product, paper, colour)
            print(f"{paper} / {colour}: {'PASS' if ok else 'HOLD'} — {detail}")
            all_ok &= ok
    return all_ok


def check_sandbox(shop, key):
    from maps.fulfil import Order, order_payload
    if not key:
        print("BLOCKED: PRODIGI_SANDBOX_API_KEY is not configured")
        return False
    # Synthetic test order only. The production URL is never used here.
    shipping = {"name": "Peaks Sandbox Test", "address": {"line1": "1 Test Street",
                 "postal_code": "SW1A 1AA", "country": "GB", "city": "London"}}
    for paper in ("A3", "pano75"):
        sku = shop["frames"]["sizes"][paper]["prodigi_sku"]
        for colour in ("black", "natural", "white"):
            ref = f"peaks-uk-framed-smoke-v1-{paper}-{colour}"
            order = Order(session_id=ref, pi_id=ref, metadata={}, recipe="{}", shipping=shipping,
                          email=None, created=0, product="print", name="Peaks Sandbox Test", shop="peaks", frame=colour)
            payload = order_payload(order, sku, "Standard", ASSET)
            try:
                result = request(f"{SANDBOX}/orders", key, payload)
            except HTTPError as e:
                print(f"{paper} / {colour}: sandbox HTTP {e.code}")
                return False
            outcome = str(result.get("outcome", "")).lower()
            if outcome not in ("created", "alreadyexists"):
                print(f"{paper} / {colour}: sandbox HOLD ({outcome})")
                return False
            print(f"{paper} / {colour}: sandbox order accepted ({outcome}); no real order")
    return True


if __name__ == "__main__":
    shop = json.loads(SHOP.read_text())
    ok = check_catalogue(shop, os.environ["PRODIGI_API_KEY"])
    sandbox_ok = check_sandbox(shop, os.environ.get("PRODIGI_SANDBOX_API_KEY"))
    if not (ok and sandbox_ok):
        raise SystemExit("Framed launch verification incomplete")
