import tempfile
import unittest
from pathlib import Path
from scripts.build_map_gallery import MAPS, build

class GalleryTest(unittest.TestCase):
    def test_live_links_and_unpublished_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            for item in MAPS:
                path=root/item["path"]/"index.html"
                path.parent.mkdir(parents=True)
                path.write_text("existing map")
            build(root)
            html=(root/"index.html").read_text()
            for item in MAPS:
                self.assertIn('href="'+item["path"]+'"',html)
                self.assertEqual((root/item["path"]/"index.html").read_text(),"existing map")
            self.assertIn("Not yet published",html)
            self.assertNotIn('href="index-of-indices/"',html)
            self.assertTrue((root/"gallery.css").is_file())
            index=root/"index-of-indices"
            (index/"data").mkdir(parents=True)
            for path in ("index.html","data/national-ranks.json","data/boundaries.geojson"):
                (index/path).write_text("test")
            build(root)
            self.assertIn('href="index-of-indices/"',(root/"index.html").read_text())
    def test_missing_interactive_map_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileNotFoundError):
                build(Path(directory))

if __name__=="__main__":
    unittest.main()
