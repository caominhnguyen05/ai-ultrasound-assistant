"""Screenshots of the three landing page mockups: python shot.py [a b c]"""
import pathlib, sys
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
d = pathlib.Path(__file__).parent; out = d.parent
P = {"a": [0, .3, .52, .72, .95], "b": [0], "c": [0]}
def run(m):
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome"); errs = []
        for auth in ("out", "in"):
            pg = b.new_page(viewport={"width": 1536, "height": 760}); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto((d / f"{m}.html").as_uri() + f"?shot&auth={auth}"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(3500)
            pg.screenshot(path=out / f"{m}-0-{auth}.png")
            if auth == "out":
                h = pg.evaluate("document.body.scrollHeight"); y, i = 0, 1
                while y < h - 760:
                    y += 760 if m != "a" or y > 760*6.2 else 720
                    if m == "b" and 1700 < y < 1700 + 760*4.6: y += 260
                    pg.mouse.move(700, 400); pg.evaluate(f"scrollTo(0,{y})"); pg.wait_for_timeout(750)
                    pg.screenshot(path=d / "out" / f"{m}-{i:02}.png"); i += 1
            pg.close()
        pg = b.new_page(viewport={"width": 390, "height": 800}); pg.goto((d / f"{m}.html").as_uri() + "?shot"); pg.wait_for_timeout(3500)
        pg.screenshot(path=d / "out" / f"{m}-mobile.png"); w = pg.evaluate("document.documentElement.scrollWidth")
        b.close(); return m, errs, "mobile width", w
if __name__ == "__main__":
    (d / "out").mkdir(exist_ok=True)
    with ThreadPoolExecutor(3) as ex: print(*ex.map(run, sys.argv[1:] or "abc"), sep="\n")
