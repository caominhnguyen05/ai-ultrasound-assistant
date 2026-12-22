import sys,pathlib
from playwright.sync_api import sync_playwright
d=pathlib.Path(__file__).parent;out=d/'out';out.mkdir(exist_ok=True)
names={1:'phieu-giay',2:'ban-do-tim',3:'phong-doc',4:'dong-loi-noi',5:'bia-ho-so'}
ids=[int(a) for a in sys.argv[1:]] or list(names)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    pg=b.new_page(viewport={'width':1440,'height':900},device_scale_factor=1.5)
    pg.on('pageerror',lambda e:print('ERR',e))
    for i in ids:
        for v,n in(('w','1-phien-kham'),('h','2-lich-su')):
            pg.goto((d/f'{i}.html').as_uri()+f'?v={v}');pg.evaluate('document.fonts.ready');pg.wait_for_timeout(300)
            pg.screenshot(path=out/f'{i}-{names[i]}-{n}.png')
