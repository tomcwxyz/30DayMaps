"""Print maker: pure layout, grid and parsing tests, plus a synthetic render."""
import geopandas as gpd
import pytest
from shapely.geometry import box

from maps import prints


@pytest.mark.parametrize("e,n,tile", [(425000, 564000, "NZ"), (530000, 180000, "TQ"),
                                      (325000, 673000, "NT"), (358000, 172000, "ST")])
def test_grid_tiles(e, n, tile):
    assert prints.grid_tile(e, n) == tile


def test_window_spanning_tiles_lists_each():
    assert prints.tiles_for((399000, 560000, 401000, 562000)) == ["NY", "NZ"]


@pytest.mark.parametrize("lat,lon,gb", [(54.97, -1.61, True), (53.35, -6.26, False),
                                        (54.6, -5.93, False), (48.86, 2.35, False), (57.48, -4.22, True)])
def test_source_follows_great_britain(lat, lon, gb):
    assert prints.in_great_britain(lat, lon) is gb


def test_os_refused_outside_gb():
    spec = prints.Spec(name="Paris", lat=48.86, lon=2.35, title="Paris", source="os")
    with pytest.raises(ValueError, match="Great Britain"):
        prints.pick_source(spec)


def test_ground_window_matches_map_box_shape():
    pw, ph = prints.paper_mm("A3")
    lay = prints.layout(pw, ph, False)
    minx, miny, maxx, maxy = prints.ground_window((0, 0), 9000, lay["map"], pw, ph)
    box_ratio = (lay["map"][3] * ph) / (lay["map"][2] * pw)
    assert maxx - minx == pytest.approx(9000)
    assert (maxy - miny) / (maxx - minx) == pytest.approx(box_ratio)


def test_landscape_swaps_paper():
    assert prints.paper_mm("A3", landscape=True) == (420, 297)


def _tile(features, extent=4096):
    import mapbox_vector_tile
    return mapbox_vector_tile.encode([{"name": "building", "features": features}],
                                     default_options={"extents": extent, "y_coord_down": True, "quantize_bounds": None})


def test_tile_buildings_keep_holes_and_land_in_the_right_place():
    from maps import osm_tiles
    from shapely.geometry import Polygon
    courtyard = Polygon([(100, 100), (500, 100), (500, 500), (100, 500)], [[(200, 200), (400, 200), (400, 400), (200, 400)]])
    data = _tile([{"geometry": courtyard.wkt, "properties": {}}, {"geometry": "POINT (5 5)", "properties": {}}])
    polys = osm_tiles.decode_buildings(data, 8100, 5100)
    assert len(polys) == 1 and len(polys[0].interiors) == 1
    unit = osm_tiles.EARTH / (4096 * 2 ** 14)
    assert polys[0].area == pytest.approx((400 ** 2 - 200 ** 2) * unit ** 2, rel=0.01)
    minx, miny, maxx, maxy = polys[0].bounds
    assert minx == pytest.approx(8100 * 4096 * unit - osm_tiles.EARTH / 2 + 100 * unit, abs=unit)
    assert maxy == pytest.approx(osm_tiles.EARTH / 2 - (5100 * 4096 + 100) * unit, abs=unit)  # y flipped to north-up


def test_tile_margins_are_trimmed_so_neighbours_only_just_overlap():
    from maps import osm_tiles
    from shapely.geometry import box
    # a building straddling the tile edge appears in both tiles' margins
    left = osm_tiles.decode_buildings(_tile([{"geometry": box(4000, 10, 4150, 60).wkt, "properties": {}}]), 10, 10)[0]
    right = osm_tiles.decode_buildings(_tile([{"geometry": box(-96, 10, 54, 60).wkt, "properties": {}}]), 11, 10)[0]
    unit = osm_tiles.EARTH / (4096 * 2 ** 14)
    overlap = left.intersection(right).area / (50 * unit * unit)
    assert 0 < overlap <= 2 * osm_tiles.OVERLAP + 0.01                 # a sliver, not the whole margin
    assert left.union(right).area == pytest.approx(150 * 50 * unit ** 2, rel=0.02)


def test_tile_range_covers_newcastle_at_zoom_14():
    from maps import osm_tiles
    xs, ys = osm_tiles.tile_range(-1.692, 54.921, -1.534, 55.026)
    assert (len(xs), len(ys)) == (9, 9)
    assert xs.start == 8114 and ys.start == 5180  # standard slippy-map tile numbers


def test_spec_from_preset_and_overrides():
    import argparse
    ns = argparse.Namespace(place="York", lat=None, lon=None, name=None, title="Ebor", subtitle=None,
                            kicker=None, note=None, paper="A2", landscape=True, width_km=None,
                            theme="night", ink=None, background=None, source="auto", dpi=200,
                            formats="web")
    spec = prints.spec_from_args(ns)
    assert (spec.name, spec.title, spec.paper, spec.formats) == ("York", "Ebor", "A2", ["web"])
    assert spec.slug == "york"


def test_render_writes_png_and_pdf(tmp_path):
    spec = prints.Spec(name="Testville", lat=54.97, lon=-1.61, title="Testville",
                       subtitle="A long subtitle that should wrap onto more than one line on a small sheet",
                       kicker="30 Day Map Challenge", paper="A4", theme="night")
    b = gpd.GeoDataFrame(geometry=[box(i * 30, j * 30, i * 30 + 20, j * 30 + 12)
                                   for i in range(30) for j in range(40)], crs=27700)
    pw, ph = prints.paper_mm("A4")
    bounds = prints.ground_window((450, 600), 900, prints.layout(pw, ph, True)["map"], pw, ph)
    png = prints.draw(spec, b, bounds, "os", tmp_path / "t.png", dpi=100)
    pdf = prints.draw(spec, b, bounds, "osm", tmp_path / "t.pdf", dpi=100, vector=True)
    assert png.stat().st_size > 5000 and pdf.stat().st_size > 5000


def test_shop_recipe_rebuilds_the_design():
    recipe = ('{"v":1,"lat":54.97383,"lon":-1.6132,"name":"Newcastle","title":"Home",'
              '"subtitle":"Where we met","kicker":"","paper":"A3","orient":"landscape",'
              '"width_km":4.5,"theme":"night","source":"osm"}')
    spec = prints.spec_from_recipe(recipe)
    assert (spec.title, spec.subtitle, spec.paper, spec.landscape, spec.width_km, spec.theme, spec.source) == \
        ("Home", "Where we met", "A3", True, 4.5, "night", "osm")


@pytest.mark.parametrize("change", [{"paper": "A0"}, {"width_km": 50}, {"title": ""},
                                    {"title": "x" * 61}, {"v": 2}, {"theme": "neon"}])
def test_bad_recipes_are_refused(change):
    base = {"v": 1, "lat": 54.97, "lon": -1.61, "name": "N", "title": "T", "subtitle": "",
            "kicker": "", "paper": "A3", "orient": "portrait", "width_km": 4, "theme": "paper"}
    with pytest.raises(ValueError):
        prints.spec_from_recipe({**base, **change})

def test_district_recipe_preserves_boundary_and_extended_width():
    recipe = {"v": 1, "lat": 53.85, "lon": -1.88, "name": "Bradford District",
              "title": "Bradford District", "paper": "A1", "orient": "landscape",
              "width_km": 35, "theme": "blue", "boundary": "E08000032", "outline": True}
    spec = prints.spec_from_recipe(recipe)
    assert spec.boundary == "E08000032" and spec.outline
    assert spec.width_km == 35 and spec.source == "osm"
    with pytest.raises(ValueError):
        prints.spec_from_recipe({**recipe, "boundary": "bad"})
    with pytest.raises(ValueError):
        prints.spec_from_recipe({**recipe, "boundary": None})
    with pytest.raises(ValueError):
        prints.spec_from_recipe({**recipe, "width_km": 46})


def test_district_make_clips_buildings_before_render(tmp_path, monkeypatch):
    from pyproj import Transformer
    cx, cy = Transformer.from_crs(4326, 3857, always_xy=True).transform(-1.88, 53.85)
    boundary = gpd.GeoSeries([box(cx-1000, cy-1000, cx+1000, cy+1000)], crs=3857)
    buildings = gpd.GeoDataFrame(geometry=[
        box(cx-20,cy-20,cx+20,cy+20),
        box(cx+990,cy,cx+1010,cy+20),
        box(cx+2000,cy,cx+2020,cy+20),
    ], crs=3857)
    monkeypatch.setattr(prints.admin_boundaries, "fetch", lambda code, crs: boundary)
    monkeypatch.setattr(prints, "osm_buildings", lambda bounds, crs, **kwargs: buildings)
    def check_draw(spec, visible, bounds, source, filename, **kwargs):
        assert len(visible) == 2
        assert visible.geometry.area.sum() == pytest.approx(1800)
        assert kwargs["boundary"].equals(boundary)
        filename.parent.mkdir(parents=True, exist_ok=True)
        return filename
    monkeypatch.setattr(prints, "draw", check_draw)
    spec = prints.Spec(name="District", title="District", lat=53.85, lon=-1.88,
                       source="osm", boundary="E08000032", width_km=9, formats=["web"])
    assert prints.make(spec, tmp_path)["buildings"] == 2

def test_district_tiles_skip_large_empty_rectangle():
    from maps import osm_tiles
    from shapely.geometry import Polygon
    from pyproj import Transformer
    cx, cy = Transformer.from_crs(4326, 3857, always_xy=True).transform(-1.88, 53.85)
    ring = Polygon([(cx-30000, cy-30000), (cx+30000,cy+30000),
                    (cx+30000,cy+32000), (cx-30000,cy-28000)])
    boundary = gpd.GeoSeries([ring], crs=3857)
    xs, ys = osm_tiles.tile_range(*boundary.to_crs(4326).total_bounds)
    assert len(xs)*len(ys) > osm_tiles.MAX_TILES
    tiles = osm_tiles.district_tiles(boundary)
    assert 0 < len(tiles) < 200
    assert len(tiles) == len(set(tiles))

def test_palette_parity_and_context_recipe():
    import json
    from pathlib import Path
    from maps.footprint_themes import PALETTES, band
    js = (Path(__file__).resolve().parents[1] / "web/footprints/lib/themes.js").read_text()
    browser = json.loads(js.split("const themes = ", 1)[1].split(";\n", 1)[0])
    assert browser == PALETTES
    assert len(PALETTES) == 26
    assert [band(i) for i in (74,75,249,250)] == [0,1,1,2]
    spec = prints.spec_from_recipe({"v":1,"lat":53.85,"lon":-1.88,
        "name":"Bradford","title":"Bradford District","paper":"A1","width_km":32,
        "theme":"dusk","boundary":"E08000032","context":True})
    assert spec.context and spec.theme == "dusk"
    assert PALETTES["gingerbread"]["bands"] == ["#C99157", "#B77943", "#8D512D"]
    assert PALETTES["icing"]["ink"] == "#FFFCF5"
    for theme in ("gingerbread", "icing"):
        seasonal = prints.spec_from_recipe({"v":1,"lat":53.85,"lon":-1.88,
            "name":"Bradford","title":"Bradford","paper":"A3","width_km":4,
            "theme":theme})
        assert seasonal.theme == theme
        assert PALETTES[theme]["group"] == "Seasonal"


def test_context_multicolour_render(tmp_path, monkeypatch):
    from pyproj import Transformer
    cx, cy = Transformer.from_crs(4326,3857,always_xy=True).transform(-1.88,53.85)
    boundary = gpd.GeoSeries([box(cx-1000,cy-1000,cx+1000,cy+1000)],crs=3857)
    all_buildings = gpd.GeoDataFrame(geometry=[
        box(cx-10,cy-10,cx,cy),
        box(cx+20,cy+20,cx+80,cy+80),
        box(cx+2000,cy,cx+2020,cy+20)],crs=3857)
    monkeypatch.setattr(prints.admin_boundaries,"fetch",lambda code,crs: boundary)
    def load(bounds,crs,**kwargs):
        assert kwargs["context"] is True
        return all_buildings
    monkeypatch.setattr(prints,"osm_buildings",load)
    original_draw=prints.draw
    def check_draw(spec, visible, bounds, source, filename, **kwargs):
        assert len(visible)==2
        assert set(visible.colour_band)=={0,2}
        assert len(kwargs["context_buildings"])==3
        return original_draw(spec,visible,bounds,source,filename,**kwargs)
    monkeypatch.setattr(prints,"draw",check_draw)
    spec=prints.Spec(name="Context",title="Context",lat=53.85,lon=-1.88,source="osm",
        boundary="E08000032",context=True,outline=True,theme="dusk",paper="A4",
        width_km=9,formats=["web","pdf"],dpi=80)
    result=prints.make(spec,tmp_path)
    assert result["buildings"]==2
    assert all(__import__("pathlib").Path(p).stat().st_size>0 for p in result["files"])

def test_gingerbread_landmark_render_and_missing_details(tmp_path):
    from pyproj import Transformer
    from maps import annotations
    import matplotlib.pyplot as plt

    base = dict(v=1, lat=53.793, lon=-1.751, name="Bradford", title="Bradford",
                paper="A1", width_km=3, theme="gingerbread", source="osm")
    a = dict(lat=base["lat"], lon=base["lon"], label="City Hall", style="building", position="auto")
    spec = prints.spec_from_recipe(dict(base, annotation_count=1, annotations=[a]))
    assert spec.annotations == [a]
    with pytest.raises(ValueError, match="Missing landmark"):
        prints.spec_from_recipe(dict(base, annotation_count=1))
    x, y = Transformer.from_crs(4326, 3857, always_xy=True).transform(a["lon"], a["lat"])
    buildings = gpd.GeoDataFrame(geometry=[box(x-20,y-20,x+20,y+20)], crs=3857)
    bounds = (x-1000,y-1000,x+1000,y+1000)
    fig, ax = plt.subplots()
    annotations.draw(ax, spec.annotations, buildings, bounds, 500, 700, 70, "#8D512D", "#FFFCF5")
    assert any(t.get_text()=="City Hall" for t in ax.texts)
    assert len(ax.collections)==1
    plt.close(fig)
    for extension in ("png","pdf"):
        path = prints.draw(spec, buildings, bounds, "osm", tmp_path/f"bradford.{extension}", dpi=30, vector=extension=="pdf")
        assert path.stat().st_size > 1000
    with pytest.raises(ValueError, match="outside print"):
        annotations.draw(ax,[dict(a,lat=55)],buildings,bounds,500,700,70,"#8D512D","#FFFCF5")

def test_christmas_palettes_and_independent_landmark_ink():
    from maps import annotations
    import matplotlib.pyplot as plt
    from pyproj import Transformer

    for theme in ("christmas", "holly", "winter", "candycane"):
        assert prints.PALETTES[theme]["group"] == "Seasonal"
        assert len(prints.PALETTES[theme]["bands"]) == 3
    a = dict(lat=53.793, lon=-1.751, label="City Hall", style="heart", position="auto",
             text_colour="#a52736", icon_colour="#234b37")
    a = annotations.validate([a])[0]
    assert a["text_colour"] == "#A52736"
    with pytest.raises(ValueError, match="colour"):
        annotations.validate([dict(a, icon_colour="red")])
    x, y = Transformer.from_crs(4326, 3857, always_xy=True).transform(a["lon"], a["lat"])
    buildings = gpd.GeoDataFrame(geometry=[box(x-20,y-20,x+20,y+20)], crs=3857)
    fig, ax = plt.subplots()
    annotations.draw(ax,[a],buildings,(x-1000,y-1000,x+1000,y+1000),500,700,70,"#8D512D","#FFF6E7")
    assert next(t for t in ax.texts if t.get_text()=="City Hall").get_color()=="#A52736"
    assert next(t for t in ax.texts if t.get_text()=="♥").get_color()=="#234B37"
    plt.close(fig)
