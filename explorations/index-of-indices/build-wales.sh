#!/usr/bin/env bash
# Build a separate Welsh national page using the shared browser modules.
set -euo pipefail
target="${1:?usage: build-wales.sh EXISTING_ENGLAND_BUILD}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
dest="$target/wales"
mkdir -p "$dest/data"
python -m pip install -q pandas xlrd odfpy
args=()
if [[ -n "${WALES_GPI_FILE:-}" ]]; then args+=(--local-gpi "$WALES_GPI_FILE"); fi
if [[ -n "${WIMD_FILE:-}" ]]; then args+=(--local-wimd "$WIMD_FILE"); fi
python explorations/index-of-indices/wales_sources.py "$work" "${args[@]}"
python explorations/index-of-indices/prepare.py "$work/gpi-wales.xls" --nation wales --sheet "GPI Data Wales" --imd "$work/wimd-ranks.csv" --imd-code code --imd-rank rank --output "$dest/data/national-ranks.json"
node explorations/index-of-indices/analyse.mjs "$dest/data/national-ranks.json" "$dest/data/analysis.json" wales
python - "$dest/data/analysis.json" <<'PY'
import json,sys
a=json.load(open(sys.argv[1]))
assert a['n']==1917 and a['baseline']['differentRanks']==0
assert [s['left'] for s in a['scenarios']]==[20,58]
assert a['imd']['n']==1917
PY
bash explorations/index-of-indices/fetch-boundaries.sh "$dest/data/national-ranks.json" "$dest/data/boundaries.geojson"
cp "$work/sources.json" "$dest/data/"
cp "$target"/{app.mjs,model.mjs,catalogue.json,catalogue.mjs,meta-model.mjs,meta.mjs,lineage-model.mjs,lineage.mjs,lineage.css} "$dest/"
cp -r "$target/vendor" "$dest/"
python - "$target/index.html" "$dest/index.html" <<'PY'
from pathlib import Path
import sys
html=Path(sys.argv[1]).read_text()
html=html.replace('data-nation="england"','data-nation="wales"')
html=html.replace('<strong>England</strong> · <a href="./wales/">Wales / Cymru</a>','<a href="../">England</a> · <strong>Wales / Cymru</strong>')
html=html.replace('2021 English LSOA boundaries','2021 Welsh LSOA boundaries').replace('e.g. E010','e.g. W010')
html=html.replace('IMD 2025','WIMD 2025').replace('vs IMD','vs WIMD').replace('IMD − GPI','WIMD − GPI')
html=html.replace('MHCLG, WIMD 2025','Welsh Government, <a href="https://www.gov.wales/welsh-index-multiple-deprivation-2025">WIMD 2025</a>. <a href="./data/sources.json">Exact input sources</a>')
html=html.replace('<title>Index of Indices</title>','<title>Index of Indices — Wales / Cymru</title>')
Path(sys.argv[2]).write_text(html,encoding='utf-8')
PY
echo "Built separate Welsh explorer with WIMD and complete Welsh geometry"
