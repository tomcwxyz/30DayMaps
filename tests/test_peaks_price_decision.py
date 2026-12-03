from maps.peaks_price_decision import decisions


def row(colour, total="27.50", **overrides):
    return dict(environment="live", paper="A4", finish=colour, sku="GLOBAL-CFP-A4",
                country="GB", currency="GBP", fulfilment_country="GB", status="Ok; supplier colour="+colour,
                total=total, **{}) | overrides


def result(rows):
    return dict(decisions(rows))["A4"]


def test_requires_all_three_colours_and_uses_most_expensive():
    assert result([row("black"), row("white")]).startswith("HOLD")
    assert "GBP 45" in result([row("black"), row("white"), row("natural")])
    assert "GBP 60" in result([row("black"), row("white"), row("natural", "39") ])


def test_rejects_sandbox_wrong_currency_origin_or_issues():
    for overrides in ({"environment":"sandbox"}, {"currency":"USD"},
                      {"fulfilment_country":"DE"}, {"status":"createdWithIssues"},
                      {"sku":"GLOBAL-CFP-A4-BACKLOADER"}, {"total":"NaN"}):
        assert result([row("black"), row("white"), row("natural") | overrides]).startswith("HOLD")
