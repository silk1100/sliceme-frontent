import asyncio, json, sys, pathlib
HERE = pathlib.Path(__file__).resolve().parent
from playwright.async_api import async_playwright
async def main(names):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 600, 'height': 900}, device_scale_factor=2)
        for n in names:
            await pg.goto((HERE / f'{n}.html').as_uri()); await pg.wait_for_timeout(500)
            await pg.evaluate('document.fonts.ready')
            el = await pg.query_selector('.email')
            await el.screenshot(path=str(HERE / 'out' / f'{n}.png'))
            boxes = await pg.evaluate("""() => [...document.querySelectorAll('[data-cls]')].flatMap(s => s.dataset.cls === 'Product' ? [...s.querySelectorAll('.card')] .map(c => (c.dataset.cls = 'Product', c)) : [s]).map(e => { const r = e.getBoundingClientRect();
              return { class_name: e.dataset.cls, confidence: 0.9, bounding_box: { x1: r.left*2, y1: r.top*2, x2: r.right*2, y2: r.bottom*2 } }; })""")
            json.dump(boxes, open(HERE / 'out' / f'{n}.json', 'w'))
            print(n, len(boxes), 'sections')
        await b.close()
(HERE / 'out').mkdir(exist_ok=True)
asyncio.run(main(sys.argv[1:]))
