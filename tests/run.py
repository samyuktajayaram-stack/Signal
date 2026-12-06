# End-to-end test: Signal's extension in Chromium on X- and Instagram-shaped pages with fictional posts
# (fixtures/), talking to the helper on this computer. Screenshots go to tests/shots/.
#   npm start            (in another terminal; or SIGNAL_TEST_IMAGES=... for the fixture pictures)
#   pip install playwright && playwright install chromium
#   xvfb-run -a python3 tests/run.py
import asyncio, os, sys, json
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); EXT = os.path.join(HERE, '..', 'extension'); FIX = os.path.join(HERE, 'fixtures')
SHOTS = os.path.join(HERE, 'shots'); os.makedirs(SHOTS, exist_ok=True)
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context('/tmp/signal-test-profile', headless=False, viewport={'width': 1300, 'height': 860},
            args=[f'--disable-extensions-except={EXT}', f'--load-extension={EXT}'])
        errors = []
        async def route(r):
            u = r.request.url
            if u.startswith('chrome-extension://') or u.startswith('http://localhost:5190') or u.startswith('http://127.0.0.1'): return await r.continue_()
            if '/media/' in u and ('twimg.com' in u or 'cdninstagram' in u):
                return await r.fulfill(path=os.path.join(FIX, 'media', u.split('/media/')[1].split('?')[0]), content_type='image/png')
            if '/i/api/graphql/' in u: return await r.fulfill(path=os.path.join(FIX, 'home.json'), content_type='application/json')
            if u.startswith('https://x.com/'): return await r.fulfill(path=os.path.join(FIX, 'home.html'), content_type='text/html')
            if u.startswith('https://www.instagram.com/'): return await r.fulfill(path=os.path.join(FIX, 'instagram.html'), content_type='text/html')
            return await r.abort()
        await ctx.route('**/*', route)
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
        ext_id = sw.url.split('/')[2]
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errors.append('PAGE ' + str(e)))
        page.on('console', lambda m: errors.append('CONSOLE ' + m.text) if m.type == 'error' else None)
        # ---- X
        await page.goto('https://x.com/home'); await page.wait_for_timeout(5000)
        for _ in range(3): await page.mouse.wheel(0, 900); await page.wait_for_timeout(1500)
        await page.evaluate('scrollTo(0,0)'); await page.wait_for_timeout(2500)
        n = await page.locator('.sg-mark').count(); solid = await page.locator('.sg-mark.solid').count()
        print(f'X: {n} posts with the logo, {solid} where something stood out')
        await page.screenshot(path=f'{SHOTS}/x-1-feed.png')
        m = page.locator('.sg-mark.solid').first
        await m.scroll_into_view_if_needed(); await page.wait_for_timeout(600); await m.click(); await page.wait_for_timeout(1500)
        await page.screenshot(path=f'{SHOTS}/x-2-sentence.png')
        await page.locator('.sg-pod .pd-go').click(); await page.wait_for_timeout(1400)
        await page.screenshot(path=f'{SHOTS}/x-3-questions.png')
        await page.locator('.sg-pod .pd-row:not(.none)').first.click(); await page.wait_for_timeout(2000)
        await page.screenshot(path=f'{SHOTS}/x-4-card.png')
        cues = page.locator('.sg-pod .pc-cue')
        if await cues.count(): await cues.first.click(); await page.wait_for_timeout(1200); await page.screenshot(path=f'{SHOTS}/x-5-cue.png')
        sp = page.locator('.sg-pod .pc-next'); 
        for _ in range(4):
            if not await sp.count(): break
            if 'Spread' in (await sp.inner_text()): await sp.click(); await page.wait_for_timeout(1800); await page.screenshot(path=f'{SHOTS}/x-6-spread.png'); break
            await sp.click(); await page.wait_for_timeout(1500)
        # the narrative scroll and the Atlas, full-screen over the page
        th = page.locator('.sg-pod .pc-th [data-post]')
        if await th.count():
            await th.first.click(); await page.wait_for_timeout(3500); await page.screenshot(path=f'{SHOTS}/x-7-scroll.png')
            fr = page.frame_locator('iframe.sg-frame'); await fr.locator('.ov-back').click(); await page.wait_for_timeout(1500)
            print('scroll closed:', await page.locator('iframe.sg-frame').count() == 0)
        await page.locator('.sg-mark.solid').first.click(); await page.wait_for_timeout(1200)
        await page.locator('.sg-pod .pd-go').click(); await page.wait_for_timeout(1000)
        rows = page.locator('.sg-pod .pd-row:not(.none)')
        for i in range(await rows.count()):
            if 'Spread' in await rows.nth(i).inner_text(): await rows.nth(i).click(); break
        await page.wait_for_timeout(1800)
        if await page.locator('.sg-pod .pc-map').count():
            await page.screenshot(path=f'{SHOTS}/x-8-spread.png')
            await page.locator('.sg-pod .pc-map').click(); await page.wait_for_timeout(4000); await page.screenshot(path=f'{SHOTS}/x-9-atlas.png')
            await page.keyboard.press('Escape'); await page.wait_for_timeout(600)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(400); await page.keyboard.press('Escape'); await page.wait_for_timeout(800)
        # ---- Instagram
        await page.goto('https://www.instagram.com/'); await page.wait_for_timeout(5000)
        n = await page.locator('.sg-mark').count(); solid = await page.locator('.sg-mark.solid').count()
        print(f'Instagram: {n} posts with the logo, {solid} where something stood out')
        await page.screenshot(path=f'{SHOTS}/ig-1-feed.png')
        if solid:
            await page.locator('.sg-mark.solid').first.click(); await page.wait_for_timeout(1500); await page.screenshot(path=f'{SHOTS}/ig-2-sentence.png')
            await page.locator('.sg-pod .pd-go').click(); await page.wait_for_timeout(1200)
            await page.locator('.sg-pod .pd-row:not(.none)').first.click(); await page.wait_for_timeout(2000); await page.screenshot(path=f'{SHOTS}/ig-3-card.png')
        # ---- popup, Atlas
        pop = await ctx.new_page(); await pop.set_viewport_size({'width': 340, 'height': 520})
        await pop.goto(f'chrome-extension://{ext_id}/popup.html'); await pop.wait_for_timeout(1500); await pop.screenshot(path=f'{SHOTS}/popup.png')
        at = await ctx.new_page(); at.on('pageerror', lambda e: errors.append('ATLAS ' + str(e)))
        key = await page.evaluate("document.querySelector('.sg-mark.solid') ? 'x' : ''")
        await at.goto('http://localhost:5190/atlas?atlas=' + 'instagram:ABCdam001'); await at.wait_for_timeout(4000); await at.screenshot(path=f'{SHOTS}/atlas.png')
        print('errors:', errors[:10] or 'none')
        await ctx.close()
asyncio.run(main())
