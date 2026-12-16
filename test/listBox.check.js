// A list in a box of its own, in a real browser (dev/listbox.html): rows
// taller and wider than the box it was placed in.
//
//   node test/listBox.check.js      (also run by npm run test:phone)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// a placed list (no `grow`) — a table list and a function-fed one — to:
//   - its rows scroll INSIDE the box: the scroll area is shorter than its
//     rows, and scrolling moves it;
//   - nothing is cut off: the scroll area, the pager and the sideways
//     scrollbar are inside the box;
//   - a list that grows (`grow`) still grows with its rows, page scrolling.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls.local[0] + 'dev/listbox.html'
const browser = await chromium.launch()

const measure = () => {
  const box = document.querySelector('.xeplr-factory-list').getBoundingClientRect()
  const s = document.querySelector('.xeplr-factory-list .xeplr-table-scroll')
  const r = s.getBoundingClientRect()
  const before = s.scrollTop
  s.scrollTop = 300
  const moved = s.scrollTop - before
  s.scrollTop = 0
  const pager = document.querySelector('.xeplr-factory-list .xeplr-table-pagination, .xeplr-factory-list [class*="pagination"], .xeplr-factory-list [class*="pager"]')
  const p = pager ? pager.getBoundingClientRect() : null
  return {
    boxH: Math.round(box.height), scrollH: s.scrollHeight, clientH: s.clientHeight, moved,
    scrollInside: r.bottom <= box.bottom + 1, pagerInside: p ? p.bottom <= box.bottom + 1 && p.top >= box.top : null,
    sideways: s.scrollWidth > s.clientWidth, pageTall: document.documentElement.scrollHeight > window.innerHeight + 1
  }
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const kind of ['table', 'fed']) {
    console.log(`\n${kind === 'fed' ? 'a function-fed list' : 'a table list'}, placed in its box`)
    await page.goto(base + '?kind=' + kind, { waitUntil: 'networkidle' })
    await page.locator('.xeplr-factory-list .xeplr-table-scroll tbody tr').first().waitFor()
    const m = await page.evaluate(measure)
    check('its rows scroll inside the box', m.scrollH > m.clientH && m.moved > 0, JSON.stringify(m))
    check('the scroll area is inside the box — nothing cut off below', m.scrollInside, JSON.stringify(m))
    if (m.pagerInside !== null) check('the pager is in view, inside the box', m.pagerInside, JSON.stringify(m))
    check('too wide: it scrolls sideways (the bar is inside the box)', m.sideways && m.scrollInside, JSON.stringify(m))
  }
  console.log('\na list that grows')
  await page.goto(base + '?grow=1', { waitUntil: 'networkidle' })
  await page.locator('.xeplr-factory-list .xeplr-table-scroll tbody tr').first().waitFor()
  const g = await page.evaluate(measure)
  check('grow: no inner scroll, the page scrolls instead', g.scrollH <= g.clientH + 1 && g.pageTall, JSON.stringify(g))
  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
