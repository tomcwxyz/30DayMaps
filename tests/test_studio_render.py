import hashlib
import json
from types import SimpleNamespace

import pytest
from maps import fulfil, studio_render


def test_studio_snapshot_validation():
    data = b'<svg xmlns="http://www.w3.org/2000/svg"></svg>'
    digest = hashlib.sha256(data).hexdigest()
    recipe = {"kind": "studio", "paper": "A1", "hash": digest}
    seen = []
    def signer(p):
        seen.append(p)
        return "https://example.test/signed"
    def fetch(url, timeout):
        assert url == "https://example.test/signed"
        return SimpleNamespace(content=data, raise_for_status=lambda: None)
    r, svg = studio_render.verified_svg(json.dumps(recipe), signer=signer, fetch=fetch)
    assert svg == data.decode()
    assert seen == [f"studio/v1/{digest}.svg"]
    with pytest.raises(fulfil.FulfilError, match="fingerprint"):
        studio_render.verified_svg(dict(recipe, hash="a"*64), signer=signer, fetch=fetch)
    with pytest.raises(fulfil.FulfilError, match="Invalid"):
        studio_render.verified_svg(dict(recipe, hash="../unsafe"), signer=signer, fetch=fetch)
    assert fulfil.paper_of(SimpleNamespace(shop="footprints", recipe=json.dumps(recipe))) == "A1"
