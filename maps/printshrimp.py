"""PrintShrimp UK framed fulfilment. No sandbox; all writes are real."""
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlparse
import os
import json

BASE = "https://api.printshrimp.com/functions/v1"
COLOURS = {"black": "Black", "white": "White", "natural": "Oak"}
SIZES = {"A4": (210, 297), "A3": (297, 420), "A2": (420, 594)}
CONFIG = Path(__file__).resolve().parent.parent / "web/shop/frames.json"


class SupplierError(Exception):
    """Safe message for public workflow logs."""


def settings():
    return json.loads(CONFIG.read_text())


def size_for(paper, colour):
    entry = settings()["sizes"].get(paper, {})
    if colour not in COLOURS or entry.get("printshrimp_size") != paper or paper not in SIZES:
        raise SupplierError("Unsupported PrintShrimp frame size or colour")
    return paper


def validate_artwork(path, size):
    from PIL import Image
    if Path(path).stat().st_size > 50_000_000:
        raise SupplierError("Framed artwork exceeds supplier 50 MB limit")
    with Image.open(path) as image:
        w, h = sorted(image.size)
        a, b = SIZES[size]
        if image.format not in ("PNG", "JPEG") or abs((h / w) / (b / a) - 1) > .02:
            raise SupplierError("Framed artwork aspect ratio or format invalid")


def payload(order, paper, url):
    size = size_for(paper, order.frame)
    if urlparse(url).scheme != "https":
        raise SupplierError("Artwork must use an HTTPS signed link")
    a = order.shipping.get("address") or {}
    customer = {"name": order.shipping.get("name"), "address1": a.get("line1"), "address2": a.get("line2"),
                "city": a.get("city"), "zip": a.get("postal_code"), "country": a.get("country"),
                "shipping": "standard"}
    if customer["country"] != "GB":
        raise SupplierError("PrintShrimp framing is UK-only")
    for name, limit in {"name": 60, "address1": 60, "city": 60, "zip": 20}.items():
        value = customer.get(name)
        if not isinstance(value, str) or not value.strip() or len(value) > limit:
            raise SupplierError("Delivery address needs manual review")
    if len(customer.get("address2") or "") > 60 or any(c.isdigit() for c in customer["city"]):
        raise SupplierError("Delivery address needs manual review")
    return {"external_order_number": order.pi_id,
            "customerInfo": {k:v for k,v in customer.items() if v},
            "products": [{"size": size, "type": "Frame", "variant": COLOURS[order.frame],
                          "image": {"artwork_url": url}}]}


def api(http, key, endpoint, *, params=None, data=None):
    if not key:
        raise SupplierError("PRINTSHRIMP_API_KEY is not configured")
    try:
        if data is None:
            r = http.get(f"{BASE}/{endpoint}", params=params, headers={"x-api-key": key}, timeout=60)
        else:
            r = http.post(f"{BASE}/{endpoint}", json=data, headers={"x-api-key": key}, timeout=120)
        body = r.json()
    except Exception:
        raise SupplierError("PrintShrimp request failed; retry with the same order reference") from None
    return r.status_code, body


def lookup(http, key, ref, *, missing_ok=False):
    code, body = api(http, key, "api-get-order", params={"external_order_number": ref})
    if missing_ok and code == 404:
        return None
    if code >= 400 or not body.get("success") or not body.get("order"):
        raise SupplierError(f"PrintShrimp lookup failed (HTTP {code})")
    order = body["order"]
    if order.get("external_order_number") != ref or not order.get("order_id"):
        raise SupplierError("PrintShrimp order reference mismatch")
    return order


def quote(http, key, size):
    code, body = api(http, key, "api-get-pricing", params={"country":"GB"})
    if code >= 400 or not body.get("success") or body.get("currency") != "GBP":
        raise SupplierError(f"PrintShrimp pricing unavailable (HTTP {code})")
    frame = next((r.get("frame") for r in body.get("sizes", []) if r.get("size") == size), None)
    try:
        cost = Decimal(str(frame["price"])) + Decimal(str(frame["shipping"]))
        if not cost.is_finite() or cost <= 0:
            raise ValueError()
    except (TypeError, KeyError, ValueError, InvalidOperation):
        raise SupplierError("PrintShrimp UK frame cost unavailable") from None
    return cost


def check_price(cost, paid_pence):
    try:
        retail = Decimal(paid_pence) / 100
    except (TypeError, ValueError, InvalidOperation):
        raise SupplierError("Missing paid retail amount") from None
    # At least 10% contribution after UK card fee, donation and 5% reserve.
    if retail <= 0 or cost > retail * Decimal(".835") - Decimal("1.20"):
        raise SupplierError("Current supplier cost exceeds permitted margin; review order manually")


def create(http, key, order, paper, url):
    if not order.session_id.startswith("cs_live_"):
        raise SupplierError("Test Stripe sessions cannot submit real PrintShrimp orders")
    data = payload(order, paper, url)
    existing = lookup(http, key, order.pi_id, missing_ok=True)
    if existing:
        return existing
    check_price(quote(http, key, paper), order.amount_total)
    code, body = api(http, key, "api-create-order", data=data)
    if code == 400 and "already exists" in str(body.get("error", "")).lower():
        return lookup(http, key, order.pi_id)
    result = body.get("order") or {}
    if code != 201 or not body.get("success") or result.get("external_order_number") != order.pi_id or not result.get("order_id"):
        raise SupplierError(f"PrintShrimp order not confirmed (HTTP {code}); retry with same reference")
    return result


if __name__ == "__main__":
    import requests
    key = os.environ.get("PRINTSHRIMP_API_KEY")
    for paper, entry in settings()["sizes"].items():
        check_price(quote(requests, key, paper), entry["price"])
        print(f"{paper}: UK price and margin check passed")
