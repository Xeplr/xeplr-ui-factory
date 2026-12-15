// A list and a reader in a real browser (dev/side.html): a project's tasks,
// a row opening the task's own screen BESIDE the list (openIn "side"), and a
// progress column.
//
//   node test/sideList.check.js      (also run by npm run test:phone)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// the list and reader to:
//   - a row opens its screen in a panel at the right, about 38% wide, the
//     list still visible and usable to its left; the row is marked;
//   - the open row is in the URL (<urlKey>Open), and a reload opens it again;
//   - another row switches the panel; the panel scrolls on its own;
//   - Esc closes it, and so does ×;
//   - "3 of 5 steps" with a thin bar in the progress column;
//   - at 390px the row opens full screen, nothing scrolls sideways;
//   - nothing logs an error.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0] + 'dev/side.html'
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(url, { waitUntil: 'networkidle' })
  const side = page.locator('.xeplr-factory-side')
  const list = page.locator('.xeplr-factory-list--fed')
  await list.getByText('Concept plans', { exact: true }).first().waitFor()

  console.log('\nthe progress column')
  const firstBar = list.locator('.xeplr-factory-progress').nth(3)
  check('"3 of 5 steps" in the cell', (await firstBar.locator('.xeplr-factory-progress-words').textContent()) === '3 of 5 steps')
  const fill = await firstBar.locator('.xeplr-factory-progress-fill').evaluate((el) => el.getBoundingClientRect().width / el.parentElement.getBoundingClientRect().width)
  const barH = await firstBar.locator('.xeplr-factory-progress-bar').evaluate((el) => el.getBoundingClientRect().height)
  check('a thin bar, 60% full', Math.abs(fill - 0.6) < 0.02 && barH > 0 && barH <= 6, `${fill} ${barH}px`)
  check('a finished one is drawn as done', (await list.locator('.xeplr-factory-progress--success').count()) > 0)

  console.log('\na row opens beside the list')
  check('nothing open at first', (await side.count()) === 0)
  await list.getByText('Concept plans', { exact: true }).first().click()
  await side.getByText('Concept plans: line 1', { exact: true }).waitFor()
  const box = await side.boundingBox()
  const listBox = await list.boundingBox()
  check('the panel is at the right', Math.abs((box.x + box.width) - 1400) < 40, JSON.stringify(box))
  check('about 38% of the width', Math.abs(box.width - 1400 * 0.38) < 24, `${box.width}px`)
  check('the list is still visible, to its left', listBox.width > 500 && listBox.x + listBox.width <= box.x + 1, JSON.stringify(listBox))
  check('the panel names the row', /Task/.test(await side.locator('.xeplr-factory-side-title').textContent()))
  check('the open row is marked in the list', (await list.locator('.xeplr-factory-row-open').count()) === 1 && /Concept plans/.test(await list.locator('.xeplr-factory-row-open').textContent()))
  check('the open row is in the URL', /tasksOpen=task_view%3At2|tasksOpen=task_view:t2/.test(page.url()), page.url())
  const scroll = await side.evaluate((el) => { const before = window.scrollY; el.scrollTop = 400; return { own: el.scrollHeight > el.clientHeight, top: el.scrollTop, page: window.scrollY - before } })
  check('the panel scrolls on its own', scroll.own && scroll.top > 0 && scroll.page === 0, JSON.stringify(scroll))

  await list.getByText('Client brief', { exact: true }).first().click()
  await side.getByText('Client brief: line 1', { exact: true }).waitFor()
  check('another row: the panel switches, the mark moves', /Client brief/.test(await list.locator('.xeplr-factory-row-open').textContent()) && (await side.count()) === 1)

  await page.reload({ waitUntil: 'networkidle' })
  await side.getByText('Client brief: line 1', { exact: true }).waitFor({ timeout: 5000 }).catch(() => {})
  check('a reload opens the same row again', (await side.getByText('Client brief: line 1', { exact: true }).count()) === 1)

  await page.keyboard.press('Escape')
  await side.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {})
  check('Esc closes it', (await side.count()) === 0 && !/tasksOpen=/.test(page.url()), page.url())
  await list.getByText('Site survey', { exact: true }).first().click()
  await side.waitFor()
  await side.getByRole('button', { name: 'Close' }).click()
  check('× closes it', (await side.count()) === 0)

  console.log('\nat a phone\'s width')
  await page.setViewportSize({ width: 390, height: 844 })
  const wideList = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('the list: nothing scrolls sideways', wideList <= 0, `${wideList}px`)
  await list.getByText('Lighting plan', { exact: true }).first().click()
  await side.getByText('Lighting plan: line 1', { exact: true }).waitFor()
  const full = await side.boundingBox()
  check('the row opens full screen', full.x === 0 && full.y === 0 && full.width === 390 && full.height === 844, JSON.stringify(full))
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('nothing scrolls sideways', wide <= 0, `${wide}px`)
  const close = await side.getByRole('button', { name: 'Close' }).boundingBox()
  check('its × is a thumb-sized way back', close.width >= 44 && close.height >= 44, JSON.stringify(close))
  await side.getByRole('button', { name: 'Close' }).click()
  check('× goes back to the list', (await side.count()) === 0 && await list.isVisible())

  console.log('\ncards')
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(url + '?list=cards', { waitUntil: 'networkidle' })
  await page.locator('.xeplr-factory-card').first().waitFor()
  await page.locator('.xeplr-factory-card').nth(1).click()
  await side.waitFor()
  check('a card opens beside the list too, marked', (await page.locator('.xeplr-factory-card.is-open').count()) === 1 && (await page.locator('.xeplr-factory-card .xeplr-factory-progress-bar').count()) > 0)

  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
