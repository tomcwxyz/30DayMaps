import csv
import io
from unittest.mock import patch
from maps.unframed_quotes import report

SHOP = {"sizes": {"A4": {"prodigi_sku": "GLOBAL-FAP-A4"}},
        "eu": {"candidate_countries": ["FR", "DE"]}}

def quote(origin="DE", tax=True, currency="EUR", outcome="Created"):
    costs = {k: {"amount": v, "currency": currency}
             for k,v in {"items":"5.00","shipping":"3.00","totalTax":"1.60","totalCost":"9.60"}.items()}
    if not tax:
        del costs["totalTax"]
    return {"outcome": outcome, "quotes": [{"shipmentMethod":"Standard",
            "costSummary":costs, "shipments":[{"fulfillmentLocation":{"countryCode":origin}}]}]}

def run(data):
    with patch("maps.unframed_quotes.request", side_effect=[{"product":{"productDimensions":{"width":210}}}, data]) as call:
        rows = list(csv.DictReader(io.StringIO(report(SHOP,"test","sandbox",["FR"]))))
        assert len(rows) == 1
        assert call.call_count == 2
        assert call.call_args.args[0].endswith("/quotes")
        assert call.call_args.args[2]["items"] == [{"sku":"GLOBAL-FAP-A4","copies":1,"assets":[{"printArea":"default"}]}]
        return rows[0]

def test_local_unframed_quote():
    assert run(quote())["status"] == "review: local quote"

def test_unknown_or_external_origin_and_incomplete_costs_held():
    for data in [quote(origin="GB"),quote(origin=""),quote(tax=False),quote(currency="GBP"),quote(outcome="Failed")]:
        assert run(data)["status"].startswith("hold:")
