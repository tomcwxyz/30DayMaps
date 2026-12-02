# Index of Indices
Because what we really needed was another index.

Independent non-commercial research in 30DayMaps. England only. No affiliation with the index creators.

## First prototype
Open `web/index-of-indices/index.html` via `python -m http.server 8000` at repository root. No bundled data, no fabricated results. Browser-local file inputs for the national ranks and boundaries. Leaflet 1.9.4 is loaded from its CDN; replace with repository-vendored assets before release.

## Sources and preparation
- [GPI England workbook](https://www.lloydsbankfoundation.org.uk/media/hn4ffop0/good-place-index-and-domains-england.xls)
- [GPI methodology](https://www.lloydsbankfoundation.org.uk/media/0homb12i/good-place-index-technical-methodology-paper.pdf), pp. 18 and 67.
- [IMD 2025 corrected release](https://www.gov.uk/government/statistics/english-indices-of-deprivation-2025), File 7.
- ONS 2021 LSOA boundaries, England only, generalised polygons, WGS84; GeoJSON with LSOA21CD.

Download source files manually (network unavailable in build environment). Keep source files outside public tree until attribution and redistribution terms are resolved. The user's working assumption is open reuse; formal licence not yet verified.

Prepare JSON array of 33,755 objects with code (2021 LSOA), optional name, rank (published GPI), domains (array of ranks in order Opportunities, Wellbeing, Resilience, Trusted Connections, Agency), optional imd (IMD 2025 rank). All ranks must have 1 = weakest outcomes / most deprived. Verify the GPI workbook rank direction before conversion. If the published workbook uses 1 = strongest, reverse using N+1-rank. Do not substitute deciles or average ranks. Join on LSOA code; reject incomplete coverage.

The method reverses weakest-first domain ranks then computes X=-23 ln(1-R(1-exp(-100/23))) where R=reverse rank/N. The alternative score is the weighted sum of these transformed ranks. Compare reconstructed baseline with published ranks; ties and rounded values can differ. No assertion of exact reproduction until workbook tested.

Run tests: `node --test tests/index-of-indices.test.mjs`.

## Remaining work
Inspect actual workbook structure and automate import; verify national rank and score reproduction and direction; test browser rendering/performance with full boundaries; add PMTiles or generalised tiles if needed; add IMD map, domain comparisons, data genealogy and source catalogue; integrate existing Pages workflow after verification. No deployment changes in initial branch.
