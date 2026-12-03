"""Pictures of the user guide, from the demo copy with fake data only (no real people, offices or cases).
usage: python3 scripts/guide-shots.py http://localhost:3201 public/guide <fonts-dir> [task-id ...]
Reads the tasks from src/lib/guide.ts: opens each task's page, fills the form with an example,
puts numbered circles on the fields named in `marks` (prefix < = left of the field, ^ = on its top corner), and crops the part the task explains."""
import sys, io, json, subprocess, os, shutil
from playwright.sync_api import sync_playwright
from PIL import Image

BASE, OUT, FONTS = sys.argv[1], sys.argv[2], sys.argv[3]
ONLY = set(sys.argv[4:])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TASKS = json.loads(subprocess.check_output(["node", "--experimental-strip-types", "--no-warnings", "scripts/guide-json.mjs"], cwd=ROOT))
CSS = "nextjs-portal{display:none!important} header.sticky{position:static!important}"
FONT_CSS = "".join(
    f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:block;src:url(https://fonts.gstatic.com/{f})}}"
    for fam, w, f in [("IBM Plex Sans Arabic", "400 500", "Plex.ttf"), ("IBM Plex Sans Arabic", "600 700", "PlexSB.ttf"), ("Readex Pro", "400 700", "Readex.ttf"),
                      ("Aref Ruqaa", "400 700", "Ruqaa.ttf"), ("Amiri", "400 700", "Amiri.ttf"), ("El Messiri", "400 700", "Messiri.ttf")])

MARK = """([x, y, n]) => { const d = document.createElement('div'); d.textContent = n; d.className = 'guide-mark';
  Object.assign(d.style, {position:'absolute', left: x + 'px', top: y + 'px', width:'28px', height:'28px', borderRadius:'50%',
    background:'#141414', color:'#fff', font:'700 15px "IBM Plex Sans Arabic"', display:'grid', placeItems:'center',
    boxShadow:'0 0 0 3px #fff, 0 2px 6px rgba(0,0,0,.3)', zIndex: 9999}); document.body.appendChild(d); }"""

def route(r):
    u = r.request.url
    if "fonts.googleapis.com" in u: return r.fulfill(status=200, content_type="text/css", body=FONT_CSS)
    if "fonts.gstatic.com" in u:
        f = os.path.join(FONTS, u.rsplit("/", 1)[1])
        return r.fulfill(status=200, path=f) if os.path.exists(f) else r.abort()
    if "flagcdn.com" in u or "circle-flags" in u:  # the demo office is in Qatar
        return r.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 11"><rect width="28" height="11" fill="#8A1538"/><path d="M0 0H8L10 .61 8 1.22 10 1.83 8 2.44 10 3.06 8 3.67 10 4.28 8 4.89 10 5.5 8 6.11 10 6.72 8 7.33 10 7.94 8 8.56 10 9.17 8 9.78 10 10.39 8 11H0Z" fill="#fff"/></svg>')
    return r.continue_()

def shoot(pg, t):
    s = t["shot"]
    # the arbitration side of an office that practises both
    pg.context.clear_cookies()
    if s.get("mode"): pg.context.add_cookies([{"name": "co-mode", "value": s["mode"], "url": BASE}])
    pg.goto(BASE + s["path"], wait_until="networkidle")
    pg.add_style_tag(content=CSS)
    pg.evaluate("document.fonts.ready")
    pg.evaluate("try{localStorage.setItem('mc-start-hidden','1')}catch(e){}")
    for sel in s.get("open", []): pg.locator(sel).first.evaluate("e => e.open = true")
    for sel in s.get("click", []): pg.locator(sel).first.click()
    pg.wait_for_timeout(400)
    for sel, v in s.get("select", []):
        if isinstance(v, int): pg.locator(sel).first.select_option(index=v)
        else: pg.locator(sel).first.select_option(v)
    for sel, v in s.get("fill", []): pg.locator(sel).first.fill(v)
    pg.wait_for_timeout(600)
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    for i, sel in enumerate(s["marks"]):
        left, top = sel.startswith("<"), sel.startswith("^")
        sel = sel.lstrip("<^")
        el = pg.locator(sel).first
        el.scroll_into_view_if_needed()
        bb = el.bounding_box()
        if not bb: raise SystemExit(f"{t['id']}: mark {i+1} not found: {sel}")
        sx, sy = pg.evaluate("[scrollX, scrollY]")
        bx, by = bb["x"] + sx, bb["y"] + sy
        # fields and buttons: the circle just outside their right edge (where an Arabic line starts); big blocks: inside their top-left corner
        if top: x, y = bx + bb["width"] - 16, by - 18  # on the top corner, for fields packed side by side
        elif bb["height"] > 70: x, y = bx - 14, by + 6
        else:
            x, y = bx + bb["width"] + 5, by + bb["height"] / 2 - 14
            hit = pg.evaluate("([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('input,select,textarea,button,label,a') }", [x + 14 - sx, y + 14 - sy])
            if left or hit: x = bx - 33
        pg.evaluate(MARK, [x, y, i + 1])
    loc = pg.locator(s["clip"]).first
    loc.scroll_into_view_if_needed()
    c = loc.bounding_box()
    if not c: raise SystemExit(f"{t['id']}: clip not found: {s['clip']}")
    sx, sy = pg.evaluate("[scrollX, scrollY]")
    pad = 14 if s["clip"] == "[role=dialog]" else 40
    W = pg.viewport_size["width"]
    x0 = max(0, c["x"] + sx - pad); w = min(W - x0, c["width"] + 2 * pad)
    clip = {"x": x0, "y": max(0, c["y"] + sy - pad), "width": w, "height": min(c["height"] + 2 * pad, s.get("maxH", 900))}
    png = pg.screenshot(clip=clip, full_page=True)
    pg.evaluate("document.querySelectorAll('.guide-mark').forEach(e => e.remove())")
    im = Image.open(io.BytesIO(png)).convert("RGB")
    if im.width > 1800: im = im.resize((1800, round(im.height * 1800 / im.width)))
    im.save(f"{OUT}/{t['id']}.webp", "WEBP", quality=82)
    print(t["id"], im.size, len(s["marks"]), "marks")

ch = shutil.which("google-chrome") or shutil.which("chromium")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=ch)
    ctx = b.new_context(viewport={"width": 1280, "height": 1000}, device_scale_factor=2, locale="en-GB")
    ctx.route("**/*", route)
    pg = ctx.new_page()
    pg.set_default_timeout(8000)
    for t in TASKS:
        if ONLY and t["id"] not in ONLY: continue
        try: shoot(pg, t)
        except Exception as e: print("FAILED", t["id"], str(e).splitlines()[0][:200]); pg.set_default_timeout(30000)
    b.close()
