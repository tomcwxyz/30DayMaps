# Peaks framed prints and EU delivery

## Status

Both new markets are deliberately disabled in `web/peaks/shop.json`. Existing UK products and the £5 digital file remain unchanged. Candidate framed SKUs and prices are hypotheses until verified. No payment or live order is required for the audit.

## Get account-specific quotes

From the repository root in a private terminal with the live Prodigi API key set as `PRODIGI_API_KEY` (do not commit the key):

```sh
python -m maps.peaks_quotes --env live --output /tmp/peaks-quotes.csv
python -m maps.peaks_quotes --env live --all-eu --output /tmp/peaks-all-eu-quotes.csv
```

The audit queries catalogue dimensions, frame attributes and one-copy Standard delivery quotes in GBP/EUR. It includes UK and EU unframed prints, the three proposed frame colours and candidate panoramic frames. Review SKU/size/colour, currency, actual fulfilment origin, shipping, wholesale tax, total and quote outcome. Do not publish the CSV or API key; this repository is public. Sandbox quotes are for testing only. Blank totals or unknown origins are not verified prices.

## Launch sequence

1. Confirm exact frame SKU, print area dimensions and colour spelling for each size (including whether the A-series products exist). Do not substitute mismatched aspect ratios. Test safe edges and artwork occlusion in physical frames; order one sample after approval.
2. Confirm country/variant-specific availability and local EU fulfilment. Reject imported routes unless customs, VAT and delivery charges have been explicitly resolved. Prodigi wholesale tax is not necessarily the customer's VAT.
3. Confirm EU VAT registration/OSS or other applicable treatment, GPSR product information/responsible operator, packaging obligations, consumer information and delivery/returns wording with the appropriate adviser. Do not activate EU sales solely on the basis of a quote.
4. Set verified UK framed prices, SKU and colours and enable `frames.enabled`. Keep panoramic frames unavailable until verified.
5. Set verified EU country allowlist, EUR print and frame prices and shipping price, then enable `eu.enabled`. The EU delivery charge is a single fixed rate across allowed countries; if costs vary significantly, split the market before enabling it. EU digital sales remain unchanged (GBP).
6. Test Stripe test-mode checkout in both markets, frame metadata, actual shipping address, Prodigi sandbox order payload, confirmation email, owner approval and tracking. Verify mobile/desktop rendering and fulfilment on the same code revision before enabling.
7. Deploy, confirm live pricing and monitoring; no automatic order submission during tests.

References: [Prodigi classic frames](https://www.prodigi.com/products/wall-art/framed-prints/classic-frames/), [v4 API](https://www.prodigi.com/print-api/docs/v4/), [taxation](https://www.prodigi.com/faq/taxation/), [GPSR](https://www.prodigi.com/gpsr/).
