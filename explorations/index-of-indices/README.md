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

## Validation against the original workbook (2 December 2026)
The original England workbook contains 33,755 rows on sheet "GPI Data England", with all five transformed domain scores. The published GPI ranks run from strongest (1) to weakest (33,755), unlike IMD. The importer now reverses these ranks automatically, preserves the transformed scores for experiments, and uses the exact corrected IMD File 7 column name.

Install `pandas xlrd`, then run:
```bash
python explorations/index-of-indices/prepare.py /path/to/gpi.xls --imd /path/to/imd.csv --output national-ranks.json
node explorations/index-of-indices/analyse.mjs national-ranks.json analysis.json
```
The first experiment used a local copy of the actual workbook (not synthetic data). Reconstructing scores from ranks matches 33,724 of 33,755 published ranks, with the remaining 31 differing by one rank. Using the supplied transformed scores reduces discrepancies to 19 of 33,755 (max one rank); weighted scores agree within 0.000004. Ties and stored score rounding explain potential tiny differences; we do not claim exact reproduction.

| Scenario | Median absolute rank shift | Maximum | Leaves weakest 3,376 |
|---|---:|---:|---:|
| Equal weights | 517 | 5,149 | 179 |
| Agency 40%, remaining domains 15% each | 1,856 | 14,350 | 700 |

The comparison group uses ceil(N/10), not the published decile field (which contains 3,375 in decile 10); the difference is intentional and disclosed. These are descriptive sensitivity experiments, not changes in residents' circumstances.

The branch-specific GitHub Actions workflow runs unit tests, downloads the two official inputs, records their hashes, joins national data and produces an analysis artifact. It does not deploy or publish raw files. Earlier instructions about manually identifying column names and reconstructing scores apply only to non-standard inputs. IMD comparison awaits a successful national data join.

## IMD comparison and domain explorer
The successful [national analysis run](https://github.com/tomcwxyz/30DayMaps/actions/runs/46922809592) joined all 33,755 areas. It reported overall rank correlation 0.8952969493 and overlap of 2,509 out of 3,376 areas in the weakest group (74.32%). Each index identifies 867 areas not in the other group. Rank 1 means weakest outcomes after reversing the published GPI orientation; IMD rank 1 means most deprived. The two constructs are not identical.

The new domain comparison uses Spearman correlation with average ranks for ties, plus counts and proportions of each domain's weakest group also in the lowest IMD group. Ties at the cut-off may make the groups unequal, so denominators are reported separately. Low correlation is not proof of additional valid knowledge; high correlation is not proof of duplication. The report and browser use the same calculation module.

The map now supports IMD versus each of the five GPI domains, alongside the reweighting, overall disagreement and weakest-group overlap views. The preview workflow builds data from official sources, requires complete England boundary coverage, and uploads a downloadable static site artifact separately from the numerical analysis. The boundary fallback includes the ONS 2021 BSC V4 dataset joined with rural-urban classification; only the LSOA code and geometry are retained. Source: https://www.data.gov.uk/dataset/6785cb41-914a-444f-9a54-7981171132a3/lower-layer-super-output-areas-december-2021-boundaries-ew-bsc-v4-and-rural-urban-classificatio (OGL v3; contains OS data © Crown copyright 2025). The newest domain and boundary changes still require a successful CI run and browser testing before public release.

## Release assembly
Run `bash explorations/index-of-indices/build-preview.sh /tmp/index-site` from the repository root, then `python -m http.server 8000 --directory /tmp/index-site`. The build requires network access and downloads the original inputs, validates the national join and baseline, runs unit tests, and bundles Leaflet. If the official geography download is unavailable, set INDEX_BOUNDARY_FILE to a locally downloaded official 2021 ONS boundary file (for formats other than GeoJSON install geopandas first). Full English LSOA coverage is required. The existing Pages workflow builds into _site/index-of-indices, runs the real-data browser smoke test, and verifies published assets after deployment. Deployment remains main-only; a failed build leaves the previous live site untouched. The new branch has six passing local calculation tests (file hashes matched to GitHub). Full boundary and browser verification remains outstanding; do not merge until verified.

## Domain analysis and initial index catalogue
[Validated national run 46932781319](https://github.com/tomcwxyz/30DayMaps/actions/runs/46932781319) found:

| Domain | Spearman correlation with IMD | Overlap of lowest 3,376 |
|---|---:|---:|
| Opportunities | 0.469 | 41.0% |
| Wellbeing | 0.842 | 69.7% |
| Resilience | 0.718 | 40.6% |
| Trusted connections | 0.788 | 59.1% |
| Agency | 0.439 | 35.3% |

The preview failed at Playwright's unsupported Ubuntu 26.04 runtime, before geography was tested; the workflow now pins Ubuntu 24.04 and Playwright 1.58.2. The catalogue is maintained as sourced JSON with five version-specific index records, searchable by keyword and geography, with a factual evidence audit and documented relationships. Unknown evidence remains unknown. The audit deliberately does not generate a composite quality score yet; this needs explicit criteria and a defensible treatment of missing evidence. The CNI 2023 release was announced as open data in July 2026; verify UK Data Service terms and geography before ingesting it. Onward social trust estimates feed the CNI; common methodology partners are recorded separately from actual source reuse. No full indicator-level genealogy yet.

The gallery PR has been incorporated; the index-specific CI remains separate. The current Pages workflow does not publish the index until its full browser and geography checks pass and release integration is restored.

## Meta-index creator
Catalogue expanded to six editions including the English Thriving Places Index 2024, with its local authority geography, z-score averaging, public dashboard and conditional access to the full dataset. The meta-index provides eight adjustable evidence criteria, editable ordinal ratings (0, 1, 2 or unknown) and rationale notes. A small set of starter assessments is explicitly provisional and linked via the catalogue to sources. No assumption of poor practice is made from missing evidence. The overall possible score range is the weighted sum with unknown values set to their minimum and maximum respectively; it is not a confidence interval. Evidence coverage is the share of total criterion weight with a known rating. The known-only score is descriptive and not comparable across unequal coverage. Results remain in catalogue order rather than implying a definitive ranking. Export includes criteria, weights, ratings, notes, sources, coverage and bounds. Ratings and weights are browser-tab state, not stored remotely. New model and browser tests added; latest complete map and meta-index browser test not yet confirmed.

## Wales / Cymru

Wales is a separate national explorer at `/index-of-indices/wales/` using the same shared browser modules. It is not combined with England for rankings, deciles or correlations. Wales has 1,917 LSOAs; England has 33,755. The supplied Welsh GPI workbook (`GPI Data Wales`, SHA256 a755137c2dffd08bb6a4b7b77ba02c23c017fa0186da40e9c0028d814175099b) contains five transformed domain scores and published ranks. Numeric inspection of all 1,917 rows confirms the same headline weights as England (25.5%, 22.5%, 22.5%, 16.25%, 13.25%), and exact reconstruction of the original rankings. Equal weighting removes 20 from the original weakest 192, median absolute change 48, maximum 321. Agency first (40%, other domains 15%) removes 58, median 156, maximum 850. These are independently calculated against the supplied workbook; the CI release repeats the checks. Rank orientation is reversed from publisher's 1 strongest to 1 weakest. WIMD 2025 is separate from English IMD, and rank 1 denotes most deprived. The comparison uses the project's existing ceil(N/10) rule (192 in Wales, not necessarily the publisher's decile cut-off). No cross-border rank or score comparability is implied. The official Welsh source discovery, WIMD ODS header recognition and geography/browser build must pass before merge. For reproducibility a local copy of the exact GPI source can be provided via WALES_GPI_FILE; a local official WIMD ODS via WIMD_FILE.

## Family tree of place indices

The catalogue contains typed and sourced lineage relationships. The network groups organisations on the left, reviewed index editions in the centre, and source families or themes on the right. Organisation, input and index-family connections are visible by default; thematic resemblance is opt-in and is not data reuse. Click or keyboard-select a node to highlight its direct links, inspect evidence notes and follow related indices sharing those nodes. Connections are unweighted and the register is not exhaustive. TPI 2024 uses the English IMD series, not the later 2025 edition; the exact indicator-level lineage remains to be checked. Onward social trust estimates are named CNI inputs, not proof of use of the overall Social Fabric Index. A common data family does not prove identical datasets. England and Wales use identical catalogue/lineage modules; rankings remain separate. A scrollable diagram and evidence table support smaller screens and keyboard navigation.

## Editorial chapters

The published root is a lightweight four-question landing page. The shared workbench source remains the development fixture; render-editorial.py generates the directly linkable weights/, compare/, connections/ and meta/ pages, retaining the existing wales/ URL and adding wales/compare/. Only the geographical chapters load maps and national data. The homepage carries no national data payload. Evidence and technical tables are progressively disclosed; the comparison uses a proportional union bar. Score range bars retain DOM nodes so their widths transition rather than flicker. Short entry motion and graph reveal respect OS reduced-motion and a persistent explicit toggle. Existing regression tests run against the original shared fixture and new end-to-end tests exercise the assembled pages. No change to weighting or rank calculation methods.

## Plain-language pass, motion and a wider family tree

Copy across the editorial pages has been rewritten in plain English. The decile palette is now purple (weakest) to teal (strongest), which avoids the conventional red/green judgement palette; accessibility still requires visual testing. Motion stays decorative: a static data-derived home figure, visible scroll entry movement, short marching lines on selected relationships and finite hover motion. All of it is off under reduced motion.

The catalogue grows from seven to eleven editions, each with sources:

- **Left Behind Neighbourhoods** (Local Trust / OCSI): wards in the worst 10% of both the IMD and the Community Needs Index. It is built from two catalogued indices, so it is not independent evidence. Editions used IMD 2015 and 2019.
- **Priority Places for Food Index** v2.1 (CDRC with Which?): for England, its socio-economic barriers domain uses the IMD 2019 income domain. It builds on the CDRC e-Food Desert Index.
- **Access to Healthy Assets and Hazards** (CDRC / University of Liverpool): combined with an adapted IMD method. It shares a maker (CDRC) with the PPFI.
- **Composite UK IMD** 2020 (mySociety): combines the four national deprivation indices, using earlier editions than 2025.

New source nodes: *Community Needs Index series*, *Welsh Index of Multiple Deprivation series* and *CDRC e-Food Desert Index*. A new relationship kind, **Shared or adapted method**, links the IMD, the GPI and AHAH through the IMD's exponential rank transformation. It is shown by default because the method use is documented. Shared method is not shared data. Columns in the network are now ordered by the barycentre heuristic to reduce line crossings. Test expectations are updated to 11 indices, 42 default and 47 total relationships.

The homepage figures are generated from the national analysis artefacts. The PPFI and UK composite additionally reference the Scottish and Northern Irish source series; PPFI uses Welsh 2019 income data. AHAH is pinned to version 5.1 (May 2026), with GeoDS's published OGL status and code linked. Starter ratings only cover documented evidence; no new index has been independently reconstructed. The connection story introduces LBN's dependence on earlier IMD/CNI before showing the graph.
