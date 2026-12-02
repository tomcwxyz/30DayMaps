#!/usr/bin/env bash
set -euo pipefail
ranks="${1:?national rank JSON required}"
output="${2:?output GeoJSON required}"
if [[ -n "${INDEX_BOUNDARY_FILE:-}" ]]; then
  python explorations/index-of-indices/boundaries.py "$ranks" "$output" --local "$INDEX_BOUNDARY_FILE"
  printf '{"source":"User-supplied ONS 2021 LSOA boundary file"}\n' > "$(dirname "$output")/boundary-source.json"
  exit
fi
if timeout 600 python explorations/index-of-indices/boundaries.py "$ranks" "$output"; then
  printf '{"source":"ONS 2021 LSOA BSC V4 (200m)"}\n' > "$(dirname "$output")/boundary-source.json"
  exit
fi
# Fallback: ONS-derived 2021 LSOA dataset archived by humaniverse/geographr.
# Pinned upstream revision, not the floating main branch.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl --fail --location --retry 2 --max-time 90 'https://raw.githubusercontent.com/humaniverse/geographr/c026be5cc76cb576358082b53f1f13d69ab577ae/data/boundaries_lsoa21.rda' -o "$work/lsoa.rda"
if ! command -v Rscript >/dev/null || ! Rscript -e 'quit(status=if(requireNamespace("sf",quietly=TRUE)) 0 else 1)' ; then
  sudo apt-get update -qq
  sudo apt-get install --no-install-recommends -y r-base-core r-cran-sf
fi
Rscript - "$work/lsoa.rda" "$work/lsoa.geojson" <<'RS'
args <- commandArgs(trailingOnly=TRUE)
load(args[1])
stopifnot(inherits(boundaries_lsoa21, "sf"), nrow(boundaries_lsoa21)==35672)
data <- boundaries_lsoa21[startsWith(boundaries_lsoa21$lsoa21_code,"E"), c("lsoa21_code","geometry")]
stopifnot(nrow(data)==33755, !anyDuplicated(data$lsoa21_code))
data <- sf::st_transform(data, 4326)
sf::st_write(data,args[2],driver="GeoJSON",quiet=TRUE)
RS
python explorations/index-of-indices/boundaries.py "$ranks" "$output" --local "$work/lsoa.geojson"
printf '{"source":"ONS 2021 LSOA full clipped boundaries, simplified by humaniverse/geographr","revision":"c026be5cc76cb576358082b53f1f13d69ab577ae","url":"https://github.com/humaniverse/geographr"}\n' > "$(dirname "$output")/boundary-source.json"
