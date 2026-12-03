"""Public-safe pricing decision: never display supplier costs or private report data."""
import csv
from decimal import Decimal, ROUND_CEILING, InvalidOperation
from pathlib import Path
import sys

# Price in pounds. Require 25% contribution after 1.5% + 20p payment fee,
# £1 charity donation and 5% replacement/contingency reserve.
PRICES = {"A4": 45, "A3": 55, "A2": 75, "pano75": 75, "pano90": 89}
COLOURS = {"black", "natural", "white"}
SKUS = {"A4": "GLOBAL-CFP-A4", "A3": "GLOBAL-CFP-A3", "A2": "GLOBAL-CFP-A2",
        "pano75": "GLOBAL-CFP-10X30", "pano90": "GLOBAL-CFP-12X36"}


def decisions(rows):
    for paper, target in PRICES.items():
        selected = [r for r in rows if r["paper"] == paper and r["sku"].upper() == SKUS[paper]
                    and r["finish"] in COLOURS and r["environment"] == "live"
                    and r["country"] == "GB" and r["currency"] == "GBP"
                    and r["fulfilment_country"] == "GB" and r["status"].split(";")[0].lower() in ("ok", "created")]
        costs = {}
        for r in selected:
            try:
                total = Decimal(r["total"])
                if total.is_finite() and total > 0:
                    costs[r["finish"]] = max(total, costs.get(r["finish"], Decimal(0)))
            except InvalidOperation:
                pass
        if set(costs) != COLOURS:
            yield paper, "HOLD: incomplete clean UK quotes for all three colours"
            continue
        required = (max(costs.values()) + Decimal("1.20")) / Decimal("0.685")
        price = max(Decimal(target), (required / 5).to_integral_value(rounding=ROUND_CEILING) * 5)
        # Publish retail recommendation only, not the wholesale quote or margin.
        yield paper, f"Retail candidate GBP {price:.0f}; all colours quoted; confirm dimensions and sample before enabling"


if __name__ == "__main__":
    with Path(sys.argv[1]).open() as f:
        for paper, result in decisions(list(csv.DictReader(f))):
            print(f"{paper}: {result}")
