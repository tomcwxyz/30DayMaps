#!/usr/bin/env bash
# Assemble a standalone release into the chosen directory. No deployment occurs here.
set -euo pipefail
target="${1:?usage: build-preview.sh OUTPUT_DIRECTORY}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$target/data"
cp web/index-of-indices/{index.html,app.mjs,model.mjs,catalogue.json,catalogue.mjs,meta-model.mjs,meta.mjs,lineage-model.mjs,lineage.mjs,lineage.css,editorial.css,motion.mjs} "$target/"
python -m pip install -q pandas xlrd
curl --fail --location --retry 2 --max-time 90 'https://www.lloydsbankfoundation.org.uk/media/hn4ffop0/good-place-index-and-domains-england.xls' -o "$work/gpi.xls"
curl --fail --location --retry 2 --max-time 90 'https://assets.publishing.service.gov.uk/media/691ded56d140bbbaa59a2a7d/File_7_IoD2025_All_Ranks_Scores_Deciles_Population_Denominators.csv' -o "$work/imd.csv"
sha256sum "$work/gpi.xls" "$work/imd.csv"
python explorations/index-of-indices/prepare.py "$work/gpi.xls" --imd "$work/imd.csv" --output "$target/data/national-ranks.json"
node --test tests/index-of-indices.test.mjs tests/index-of-indices-meta.test.mjs tests/index-of-indices-lineage.test.mjs
node explorations/index-of-indices/analyse.mjs "$target/data/national-ranks.json" "$target/data/analysis.json"
bash explorations/index-of-indices/fetch-boundaries.sh "$target/data/national-ranks.json" "$target/data/boundaries.geojson"
npm install --no-save --package-lock=false --prefix "$work/vendor" leaflet@1.9.4
mkdir -p "$target/vendor"
cp -r "$work/vendor/node_modules/leaflet/dist/"* "$target/vendor/"
sed -i 's|https://unpkg.com/leaflet@1.9.4/dist/|./vendor/|g' "$target/index.html"
test -s "$target/data/boundaries.geojson"
test -s "$target/data/national-ranks.json"
bash explorations/index-of-indices/build-wales.sh "$target"
python explorations/index-of-indices/render-editorial.py "$target"
echo "Built verified national index explorers in $target"
