from decimal import Decimal as D
from maps.eu_price_review import candidate_price, review

ASSUMPTIONS=dict(vat=D(".25"),payment_rate=D(".03"),payment_fixed=D(".30"),
                 donation=D("1.20"),margin=D(".40"),step=D("1"))

def row(country,total,status="review: local quote",env="live"):
    return dict(paper="A4",country=country,total=total,status=status,
                environment=env,currency="EUR",finish="unframed")

def test_price_covers_target_after_vat_and_donation():
    gross=candidate_price(D("12"),**ASSUMPTIONS)
    net=gross/D("1.25")
    contribution=net-gross*D(".03")-D(".30")-D("1.20")-D("12")
    assert contribution/net>=D(".40")
    assert gross==D("30")

def test_worst_destination_used_and_missing_quote_holds():
    prices=review([row("FR","8"),row("DE","12")],["FR","DE"],["A4","A3"],**ASSUMPTIONS)
    assert prices[0]["worst_country"]=="DE"
    assert prices[0]["minimum_delivered_price"]=="30"
    assert prices[1]["status"]=="HOLD"
    assert review([row("FR","8",env="sandbox")],["FR"],["A4"],**ASSUMPTIONS)[0]["status"]=="HOLD"
