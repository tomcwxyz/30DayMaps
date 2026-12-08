"""Review private supplier quotes and suggest conservative EUR retail prices.

Never edits shop.json, enables sales, or sends orders. Inputs are explicit
commercial assumptions, not tax or payment-provider advice.
"""
import argparse
import csv
from decimal import Decimal, ROUND_CEILING
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
D = Decimal

def candidate_price(cost, vat, payment_rate, payment_fixed, donation, margin, step):
    # Gross receipt R; net sales R/(1+VAT); margin as share of net sales.
    # Treat supplier VAT as unrecoverable until the accountant confirms otherwise.
    denominator = (1-margin)/(1+vat)-payment_rate
    if denominator <= 0 or step <= 0:
        raise ValueError("Invalid pricing assumptions")
    minimum = (cost+payment_fixed+donation)/denominator
    return (minimum/step).to_integral_value(rounding=ROUND_CEILING)*step

def review(rows, countries, papers, **assumptions):
    by_key = {}
    for row in rows:
        key = (row["paper"],row["country"])
        if key in by_key:
            raise ValueError("Duplicate supplier quote")
        by_key[key] = row
    results = []
    for paper in papers:
        valid, missing = [], []
        for country in countries:
            row = by_key.get((paper,country),{})
            if (row.get("environment") != "live" or row.get("currency") != "EUR" or
                row.get("finish") != "unframed" or row.get("status") != "review: local quote"):
                missing.append(country)
                continue
            try:
                total = D(row["total"])
                if not total.is_finite() or total < 0:
                    raise ValueError()
            except (ArithmeticError, ValueError, KeyError):
                missing.append(country)
                continue
            valid.append((country,total))
        if missing or not valid:
            results.append({"paper":paper,"status":"HOLD","missing":",".join(missing),
                            "worst_country":"","max_supplier_cost":"","minimum_delivered_price":""})
            continue
        country,cost=max(valid,key=lambda pair:pair[1])
        results.append({"paper":paper,"status":"REVIEW","missing":"","worst_country":country,
                        "max_supplier_cost":str(cost),"minimum_delivered_price":str(candidate_price(cost,**assumptions))})
    return results

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("quotes",type=Path)
    p.add_argument("--countries",nargs="+",required=True)
    p.add_argument("--papers",nargs="+",required=True)
    for arg in ("vat","payment-rate","payment-fixed","donation","margin","step"):
        p.add_argument("--"+arg,type=D,required=True)
    p.add_argument("--output",type=Path,required=True)
    args=p.parse_args()
    assumptions={k:getattr(args,k) for k in ("vat","payment_rate","payment_fixed","donation","margin","step")}
    if any(not v.is_finite() or v < 0 for v in assumptions.values()) or args.margin>=1 or args.payment_rate>=1 or args.step<=0:
        p.error("Use finite nonnegative assumptions; rates are fractions, not percentages")
    output=args.output.expanduser().resolve()
    if output.is_relative_to(ROOT):
        p.error("Keep private reports outside the public repository")
    with args.quotes.open(newline="",encoding="utf-8") as file:
        result=review(list(csv.DictReader(file)),args.countries,args.papers,**assumptions)
    with output.open("w",newline="",encoding="utf-8") as file:
        output.chmod(0o600)
        writer=csv.DictWriter(file,fieldnames=list(result[0]))
        writer.writeheader()
        writer.writerows(result)
    print("Private price review written. No shop configuration changed.")

if __name__=="__main__":
    main()
