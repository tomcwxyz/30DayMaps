"""Live terrain, real Peaks renderer and synthetic Stripe/Prodigi order, no payments."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from PIL import Image

from maps import fulfil

sys.path.insert(0, str(Path("tests").resolve()))
from test_fulfil import FakeHTTP, peaks_session

def main(slug, dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    # Use actual customer-side fitting, checkout validation and Stripe metadata packing.
    js = r'''
const fs = require("fs");
const P = require("./web/peaks/lib/polyline");
const {validateRecipe, routeMetadata} = require("./web/peaks/api/_recipe");
const slug = process.argv[1];
const preset = JSON.parse(fs.readFileSync("web/peaks/places.json")).routes.find(x => x.slug === slug);
const points = Array.from(fs.readFileSync("web/peaks/routes/"+slug+".gpx","utf8").matchAll(/<trkpt\s+lat="([^"]+)"\s+lon="([^"]+)"/g), m=>[+m[1],+m[2]]);
const f = P.fit(points,19200), p=P.decode(f.encoded);
const mid = i => (Math.min(...p.map(x=>x[i]))+Math.max(...p.map(x=>x[i])))/2;
const recipe = validateRecipe({place:"",lat:mid(0),lon:mid(1),name:preset.name,region:"",style:"poster",theme:"paper",labels:true,details:true,title:"Tour du Mont Blanc",subtitle:preset.subtitle,paper:"A3",orient:"portrait",width:8,detail:90,rows:64,seen:"S",dist:10,facing:0,fov:160,reach:35,route:p.length,round:slug,stops:true});
console.log(JSON.stringify({recipe:JSON.stringify(recipe), shop:"peaks",product:"print",...routeMetadata(f.encoded,recipe)}));
'''
    meta = json.loads(subprocess.check_output(["node", "-e", js, slug], text=True))
    # Reconstruct a paid order via the real fulfilment path. All commercial services mocked.
    session = peaks_session(meta={"email_received":"yes","email_owner":"yes"})
    session["metadata"] = meta
    http = FakeHTTP([("GET","/checkout/sessions/",200,session),("POST","/payment_intents/",200,{})])
    os.environ.pop("PRODIGI_ENV",None)
    os.environ.pop("RESEND_API_KEY",None)
    def storage(cmd,*args):
        if cmd=="put":
            target = dest / Path(args[1]).name
            shutil.copyfile(args[0],target)
            return {"pathname":args[1]}
        if cmd=="sign":
            assert (dest / Path(args[0]).name).is_file()
            return {"url":"https://blob.example/"+args[0]+"?sig=test"}
        raise AssertionError(cmd)
    order=fulfil.order_from_session(session)
    assert order.shop=="peaks" and order.route
    print("Order route points:",json.loads(order.recipe)["route"],flush=True)
    assert fulfil.prepare(session["id"],http=http,key="fake",uploader=storage)=="submit"
    data=http.calls[-1][2]["data"]
    assert data["metadata[print_status]"]=="awaiting approval"
    path=data["metadata[print_file]"]
    with Image.open(dest/Path(path).name) as im:
        im.load()
        assert abs(im.width-3508)<=2 and abs(im.height-4961)<=2, im.size
        assert any(a!=b for a,b in im.convert("RGB").getextrema()), "blank print"
        print("Print PNG:",im.size, "300 dpi equivalent",flush=True)
    assert list(dest.glob("*-preview.png"))
    assert list(dest.glob("*-check-title.png"))
    session["payment_intent"]["metadata"]["print_file"]=path
    sent={}
    def created(kw):
        sent.update(kw["json"])
        return {"outcome":"Created","order":{"id":"ord_fake"}}
    http=FakeHTTP([("GET","/checkout/sessions/",200,session),("POST","api.sandbox.prodigi.com/v4.0/orders",200,created),("POST","/payment_intents/",200,{})])
    assert fulfil.submit(session["id"],http=http,key="fake",prodigi_key="fake",uploader=storage)=="ord_fake"
    assert sent["items"][0]["sku"]=="GLOBAL-FAP-A3"
    assert sent["items"][0]["assets"][0]["url"].startswith("https://blob.example/"+path)
    assert http.calls[-1][2]["data"]["metadata[print_status]"]=="sent to print"
    print("Verified print approval and simulated Prodigi handoff, no order sent.",flush=True)

if __name__=="__main__":
    main(*sys.argv[1:])
