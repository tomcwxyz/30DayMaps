"""Manual replacement of a paid print; never creates a Stripe charge or emails a customer."""
import hashlib
import os
import re
import tempfile
from pathlib import Path

import requests
from maps import fulfil


def verified_artwork(source_path, expected_hash, out, *, http=requests, uploader=fulfil.blob):
    """Read the independently checked PNG from private Blob, never from public Actions artifacts."""
    if not re.fullmatch(r"[A-Za-z0-9_./-]{1,300}\.png", source_path) or ".." in source_path or source_path.startswith("/"):
        raise fulfil.FulfilError("Enter the private Blob pathname of a PNG")
    if not re.fullmatch(r"[a-f0-9]{64}", expected_hash):
        raise fulfil.FulfilError("An independently verified artwork SHA-256 is required")
    digest = hashlib.sha256()
    total = 0
    url = fulfil.signed_url(uploader, source_path, 1)
    with http.get(url, stream=True, timeout=60) as response:
        if response.status_code != 200:
            raise fulfil.FulfilError("Could not read artwork from private Blob")
        with out.open("wb") as file:
            for chunk in response.iter_content(1024 * 1024):
                total += len(chunk)
                if total > 100 * 1024 * 1024:
                    raise fulfil.FulfilError("Artwork exceeds 100 MB")
                digest.update(chunk)
                file.write(chunk)
    if digest.hexdigest() != expected_hash:
        raise fulfil.FulfilError("Artwork checksum differs from verified file; no replacement submitted")
    from PIL import Image
    with Image.open(out) as image:
        if image.format != "PNG":
            raise fulfil.FulfilError("Artwork is not a PNG")
        width, height = image.size
        image.verify()
    print(f"Verified production PNG: {width} x {height} pixels, SHA-256 {expected_hash}")
    return out


def replace(payment_id, expected_hash, source_path, *, http=requests, uploader=fulfil.blob):
    if not re.fullmatch(r"pi_[A-Za-z0-9]{10,100}", payment_id):
        raise fulfil.FulfilError("Invalid payment ID")
    if not re.fullmatch(r"[a-f0-9]{64}", expected_hash):
        raise fulfil.FulfilError("An independently verified artwork SHA-256 is required")
    key = os.environ["STRIPE_SECRET_KEY"]
    supplier_key = os.environ["PRODIGI_API_KEY"]
    if fulfil.prodigi_base() != fulfil.PRODIGI["live"] or not key.startswith(("sk_live_", "rk_live_")):
        raise fulfil.FulfilError("Live replacement requires live Stripe and Prodigi configuration")
    sessions = fulfil.stripe_get(http, key, "/checkout/sessions",
                                 {"payment_intent": payment_id, "expand[]": "data.payment_intent", "limit": 2})
    if len(sessions.get("data", [])) != 1:
        raise fulfil.FulfilError("Expected exactly one original checkout session")
    order = fulfil.order_from_session(sessions["data"][0])
    if order.pi_id != payment_id or order.product != "print":
        raise fulfil.FulfilError("Not the matching paid print")
    original_id = order.metadata.get("prodigi_order", "")
    if not original_id or order.metadata.get("print_status") != "shipped":
        raise fulfil.FulfilError("Original order must be shipped")
    if order.metadata.get("replacement_order"):
        print("Replacement already recorded; no new order")
        return order.metadata["replacement_order"]
    original = fulfil._check(http.get(f"{fulfil.prodigi_base()}/orders/{original_id}",
                                     headers={"X-API-Key": supplier_key}, timeout=60), "Original order lookup").get("order", {})
    items = original.get("items") or []
    if len(items) != 1 or not items[0].get("sku") or items[0].get("copies") != 1:
        raise fulfil.FulfilError("Original supplier order is not a single-copy print")
    method = original.get("shippingMethod")
    if method not in fulfil.SHIPPING_METHODS:
        raise fulfil.FulfilError("Unknown original shipping method")
    with tempfile.TemporaryDirectory() as tmp:
        artwork = verified_artwork(source_path, expected_hash, Path(tmp) / "verified.png",
                                   http=http, uploader=uploader)
        digest = expected_hash
        path = uploader("put", str(artwork),
                        f"orders/{payment_id}-replacement-1-{digest[:16]}.png")["pathname"]
    payload = fulfil.order_payload(order, items[0]["sku"], method,
                                    fulfil.signed_url(uploader, path, fulfil.PRODIGI_HOURS))
    # Keep the original delivery address, but do not initiate a customer email.
    payload["recipient"].pop("email", None)
    payload["merchantReference"] = payload["idempotencyKey"] = f"{payment_id}-replacement-1"
    payload["items"][0]["sizing"] = items[0].get("sizing") or "fillPrintArea"
    fulfil.stripe_set_metadata(http, key, payment_id, {"replacement_file": path,
                                "replacement_sha256": digest, "replacement_original": original_id})
    response = fulfil._check(http.post(f"{fulfil.prodigi_base()}/orders", json=payload,
                                     headers={"X-API-Key": supplier_key}, timeout=120), "Replacement submission")
    new_id = (response.get("order") or {}).get("id")
    if not new_id or new_id == original_id:
        raise fulfil.FulfilError("Supplier did not confirm a distinct replacement")
    fulfil.stripe_set_metadata(http, key, payment_id, {"replacement_order": new_id})
    print("Replacement accepted and recorded on original payment")
    return new_id


if __name__ == "__main__":
    try:
        if os.environ.get("REPLACEMENT_MODE") == "verify":
            with tempfile.TemporaryDirectory() as tmp:
                verified_artwork(os.environ["ARTWORK_PATH"], os.environ["EXPECTED_SHA256"],
                                 Path(tmp) / "verified.png")
        else:
            replace(os.environ["ORIGINAL_PAYMENT"], os.environ["EXPECTED_SHA256"], os.environ["ARTWORK_PATH"])
    except Exception as error:
        # Public Actions logs must never expose addresses, emails or signed URLs.
        print("Replacement stopped: " + (str(error) if isinstance(error, fulfil.FulfilError)
                                           else type(error).__name__))
        raise SystemExit(1) from None
