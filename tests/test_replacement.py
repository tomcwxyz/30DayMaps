"""Replacement tests use fake Stripe, Blob and Prodigi; never place a live order."""
import hashlib
import io
from pathlib import Path

import pytest
from PIL import Image

from maps import fulfil, replacement

PID = "pi_abcdef12345678"
ORIGINAL = "ord_original"
PATH = "Pipers-Pool-A3-print.png"


class Response:
    status_code = 200
    def __init__(self, body=None, data=None):
        self.body, self.data = body, data
    def json(self):
        return self.body
    def __enter__(self):
        return self
    def __exit__(self, *args):
        return False
    def iter_content(self, size):
        yield self.data


class HTTP:
    def __init__(self, artwork):
        self.artwork = artwork
        self.orders = []
        self.updates = []
        self.metadata = {"prodigi_order": ORIGINAL, "print_status": "shipped"}
    def get(self, url, **kwargs):
        if url == "https://blob.example/private":
            return Response(data=self.artwork)
        if "/checkout/sessions" in url:
            return Response({"data": [{"id": "cs_live_a1b2c3d4e5f6", "payment_status": "paid",
                "metadata": {"shop": "peaks", "recipe": "{}"},
                "payment_intent": {"id": PID, "metadata": self.metadata},
                "customer_details": {"email": "customer@example.test"},
                "shipping_details": {"name": "Test Person", "address": {"line1": "1 Test Road",
                    "city": "Test", "postal_code": "NE1 1AA", "country": "GB"}}}]})
        assert url.endswith("/orders/" + ORIGINAL)
        return Response({"order": {"shippingMethod": "Standard",
                     "items": [{"sku": "GLOBAL-FAP-A3", "copies": 1, "sizing": "fillPrintArea"}]}})
    def post(self, url, **kwargs):
        if url.endswith("/orders"):
            self.orders.append(kwargs["json"])
            return Response({"order": {"id": "ord_replacement"}})
        self.updates.append(kwargs["data"])
        return Response({})


@pytest.fixture
def setup(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_live_fake")
    monkeypatch.setenv("PRODIGI_API_KEY", "fake")
    monkeypatch.setenv("PRODIGI_ENV", "live")
    png = io.BytesIO()
    Image.new("RGB", (40, 30), "red").save(png, format="PNG")
    artwork = png.getvalue()
    digest = hashlib.sha256(artwork).hexdigest()
    http = HTTP(artwork)
    puts = []
    def uploader(cmd, *args):
        if cmd == "put":
            puts.append(Path(args[0]).read_bytes())
            return {"pathname": args[1]}
        assert cmd == "sign"
        return {"url": "https://blob.example/private"}
    return http, digest, uploader, puts


def test_verify_only_reads_and_checks_exact_png(setup, tmp_path):
    http, digest, uploader, puts = setup
    output = replacement.verified_artwork(PATH, digest, tmp_path / "art.png", http=http, uploader=uploader)
    assert output.read_bytes() == http.artwork
    assert not puts and not http.orders and not http.updates


def test_mismatch_never_orders_or_uploads(setup):
    http, digest, uploader, puts = setup
    with pytest.raises(fulfil.FulfilError, match="checksum"):
        replacement.replace(PID, "a"*64, PATH, http=http, uploader=uploader)
    assert not puts and not http.orders and not http.updates


def test_replacement_uses_exact_bytes_and_preserves_original(setup):
    http, digest, uploader, puts = setup
    assert replacement.replace(PID, digest, PATH, http=http, uploader=uploader) == "ord_replacement"
    assert puts == [http.artwork]
    assert len(http.orders) == 1
    payload = http.orders[0]
    assert payload["idempotencyKey"] == PID + "-replacement-1"
    assert payload["items"][0]["sku"] == "GLOBAL-FAP-A3"
    assert payload["items"][0]["copies"] == 1
    assert payload["recipient"]["address"]["line1"] == "1 Test Road"
    assert "email" not in payload["recipient"]
    assert all("metadata[prodigi_order]" not in m for m in http.updates)
    assert http.updates[-1]["metadata[replacement_order]"] == "ord_replacement"
    http.metadata["replacement_order"] = "ord_replacement"
    assert replacement.replace(PID, digest, PATH, http=http, uploader=uploader) == "ord_replacement"
    assert len(http.orders) == 1


def test_source_cannot_be_a_url(setup, tmp_path):
    http, digest, uploader, _ = setup
    with pytest.raises(fulfil.FulfilError, match="pathname"):
        replacement.verified_artwork("https://example.com/file.png", digest, tmp_path / "art.png",
                                     http=http, uploader=uploader)
