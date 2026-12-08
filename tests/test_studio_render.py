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

def test_studio_browser_print_and_pdf(tmp_path, monkeypatch):
    """Opt-in real Chromium render, run in the Studio proof workflow."""
    import os
    if os.environ.get("STUDIO_BROWSER_TEST") != "1":
        pytest.skip("Studio browser proof runs separately")
    from PIL import Image
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="420mm" viewBox="0 0 600 850">'
           '<rect width="600" height="850" fill="#FFF6E7"/><path d="M100 100H400V400H100Z" fill="#8D512D"/>'
           '<text x="300" y="750" text-anchor="middle" font-size="40">Barcelona</text></svg>')
    monkeypatch.setattr(studio_render, "verified_svg", lambda _: ({"paper":"A3"}, svg))
    result = studio_render.render("{}", tmp_path, ("print","web","pdf"))
    with Image.open(result["print"]) as im:
        assert im.width >= 3500 and im.height >= 4960
        assert im.getpixel((10,10))[:3] == (255,246,231)
        assert abs(im.info["dpi"][0]-300) < 1
    with Image.open(result["web"]) as im:
        assert im.height == 1600
    assert result["pdf"].read_bytes().startswith(b"%PDF")
