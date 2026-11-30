# PrintShrimp framing (Peaks and Footprints)

One shared UK catalogue: `web/shop/frames.json`. It is disabled by default. Both Vercel sites load this file; changing `enabled` and deploying both sites opens/closes framed checkout together. Existing paid orders keep their recorded supplier even if the switch is turned off.

| Size | Retail incl. UK delivery |
|---|---:|
| A4 | £39 |
| A3 | £49 |
| A2 | £65 |

Black, white and oak. Prices are provisional until the authenticated pricing check passes. No A1, panoramic or EU framed checkout yet.

## Before enabling

1. Create the PrintShrimp account and key in Tools → Developer (https://app.printshrimp.com/).
2. Add `PRINTSHRIMP_API_KEY` as a repository Actions secret, not a public variable, on https://github.com/tomcwxyz/30DayMaps/settings/secrets/actions. Never commit the key.
3. With this code on main, run **PrintShrimp UK readiness** in Actions. It uses only GET pricing, with VAT included, and checks that each retail price leaves at least 10% after card fees, the £1 donation and a 5% replacement reserve.
4. Keep wallet auto-pay OFF initially. PrintShrimp has no sandbox, and creating an order is a real write; check a physical sample using your own address and confirm the signed artwork download and frame quality. Do not use customer addresses for testing. Check the existing `print-orders` environment has a required reviewer, and `PRINT_ORDERS=on`.
5. Edit `web/shop/frames.json` to set `"enabled": true`; commit to main and ensure both Vercel projects deploy the same revision. Check config and checkout on both sites. Leave EU disabled.

## Runtime

Checkout chooses price and supplier on the server and stores the frame and fulfilment provider in Stripe. The existing render/approval workflow sends only approved live framed orders to PrintShrimp using a time-limited HTTPS artwork URL and Stripe payment ID as external order reference. Test Stripe payments cannot create a supplier order. The actual supplier quote is checked again before order creation; insufficient margin stops the order for review. Unframed orders go to Prodigi; downloads are unchanged. No automatic fallback between suppliers.

PrintShrimp orders begin pending and must be paid manually in its dashboard unless wallet auto-pay is enabled by the owner. The API cannot change payment settings or pay an order. Do not enable auto-pay until first order and artwork validation are confirmed. Hourly status checks read both suppliers and send customer tracking on shipment. PrintShrimp provides courier and number; the email includes those details. Source files remain private, with signed access for the supplier.

Turning the switch off stops new framed purchases after deployment, not already paid orders. If an order needs attention, inspect its Stripe metadata and PrintShrimp dashboard; never retry under a different external order reference.

Reference: https://printshrimp.com/blogs/ai-agents/api-reference and https://printshrimp.com/blogs/ai-agents/quickstart.
