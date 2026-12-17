# Headless smoke test: loads the game, waits for the menu, starts on the Lawn, takes screenshots, prints console errors.
#   python3 tools/smoke.py [url] [outdir]      (needs: pip install playwright && playwright install chromium)
# three.js is served from node_modules so this runs offline.
import sys, os, asyncio, pathlib
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'shots'
ROOT = pathlib.Path(__file__).resolve().parent.parent
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 720})
        errs = []
        pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        async def three(route):
            u = route.request.url; rel = u.split('three@0.160.0/')[1]
            await route.fulfill(path=str(ROOT / 'node_modules/three' / rel), content_type='text/javascript')
        await pg.route('**/cdn.jsdelivr.net/npm/three@0.160.0/**', three)
        await pg.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        await pg.add_init_script("localStorage.setItem('uvasim.guided','true')")
        await pg.goto(URL)
        RAW = os.environ.get('RAW')  # optional: path to uva-map-data.json when the site ships without data/
        if RAW:
            await pg.wait_for_selector('#boot input[type=file]', state='attached', timeout=60000)
            await pg.set_input_files('#boot input[type=file]', RAW)
        await pg.wait_for_selector('#menu:not(.hide)', timeout=240000)
        await pg.wait_for_timeout(4000)
        await pg.screenshot(path=f'{OUT}/1-menu.png')
        await pg.evaluate("document.querySelector('#mlist button[data-i=\"2\"]').click()")
        await pg.wait_for_timeout(5000)
        await pg.screenshot(path=f'{OUT}/2-lawn.png')
        await pg.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))"); await pg.wait_for_timeout(4000); await pg.evaluate("window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))")
        await pg.screenshot(path=f'{OUT}/3-walk.png')
        await pg.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}/4-map.png')
        print('\n'.join(errs[:40]) or 'no console errors')
        await b.close()
asyncio.run(main())
