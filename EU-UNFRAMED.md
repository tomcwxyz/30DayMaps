# EU unframed prints — Peaks and Footprints

Independent of PrintShrimp and the framed-print branch. No production orders or payments are made by the quote audit. Both shop configurations default to EU disabled; UK prices, GBP digital downloads and manual approval remain unchanged.

## Account-specific price and routing audit

Run from a private local checkout with the existing live Prodigi API key in the environment (never commit or paste it into logs):

```sh
python -m maps.unframed_quotes --shop footprints --env live --all-eu --output /tmp/footprints-eu-quotes.csv
python -m maps.unframed_quotes --shop peaks --env live --all-eu --output /tmp/peaks-eu-quotes.csv
```

Uses the existing v4 catalogue and quote endpoints. Each one-copy Standard quote includes country, currency, item price, shipping, wholesale tax, total, fulfilment origin and dimensions. A local quote is a candidate for review, not a guarantee of future origin. Verify dimensions and supplier SKU, costs and origin for each country and size; review the UK baseline too. No CSVs or live prices should be uploaded to the public repository. Sandbox quotes are not suitable for setting retail prices.

## Launch gate

- Resolve VAT/OSS or applicable tax treatment, product safety/GPSR, packaging and customer information requirements before enabling.
- In each shop.json, set eu.countries to approved EU ISO codes, eu.prices to approved size prices in euro cents, and eu.shipping to the reviewed common delivery charge in euro cents. Every enabled country must support every enabled size at the agreed margin; use a conservative common rate or keep unsuitable countries out. No implicit exchange-rate conversion. A1 and panoramic sizes remain unpriced until their routes are checked.
- Enable eu.enabled only after verification. UK prices stay unchanged and digital remains GBP. The browser selects the country; the shared server calculates prices and restricts Stripe shipping addresses to exactly that country. Existing UK checkouts without a selected country remain compatible.
- Test both brands on mobile and desktop, test GBP/EUR Stripe sessions, ensure chosen size and destination are pinned, and confirm emails, artwork, manual approval and tracking with a sandbox order. Do not submit a live order merely to test.
- Before approving a real EU order, review the latest Prodigi quote for that SKU/destination and confirm local origin and margin; the supplier may reroute. Country and currency are checked against the paid session; existing approval controls must remain enabled.

Reference: https://www.prodigi.com/print-api/docs/v4/

## Private pricing review

Use `python -m maps.eu_price_review --help` to calculate a conservative minimum delivered EUR price from the live quote CSV. Supply the proposed country and paper allowlists, the maximum applicable retail VAT rate (as a fraction), payment percentage and fixed charge in EUR, EUR equivalent of the £1 donation, target contribution margin (as a share of net sales), and rounding step. Do not use illustrative rates as actual tax/fee advice. The review holds any size without a verified local live quote for every selected country and uses the highest delivered cost. It does not publish wholesale costs or change the shop. If charging delivery separately, the sum of print and delivery prices must meet the minimum delivered price.
