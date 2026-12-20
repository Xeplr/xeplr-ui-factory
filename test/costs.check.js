// An order's costs in a real browser (dev/costs.html): a choice drawn as every
// option at once (one press), a fed choice starting on its only entry, and a
// details row's own button (Remove) pressed with the row's values.
//
//   node test/costs.check.js      (also run by npm run test:phone)
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const shots = process.env.SHOTS || ''
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0] + 'dev/costs.html'
const browser = await chromium.launch()
try {
  for (const width of [1200, 390]) {
    console.log(`\nat ${width}px`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.locator('.xeplr-factory-details-row').first().waitFor()
    if (shots) await page.screenshot({ path: `${shots}/costs-page-${width}.png`, fullPage: true })
    const tabs = page.locator('.xeplr-factory-details-tab')
    check('a tab per trip, the one said shown first', (await tabs.count()) === 3 && (await page.locator('.xeplr-factory-details-tab--on').textContent()).includes('Trip 3'))
    check('its own steps', (await page.locator('.xeplr-factory-journey-label').allTextContents()).includes('Ready to pack'))
    await tabs.nth(1).click()
    check('one press on Trip 2: its steps instead', (await page.locator('.xeplr-factory-journey-label').allTextContents()).includes('Received at the warehouse') && (await page.locator('.xeplr-factory-details-tab--on').textContent()).includes('Trip 2'))
    if (shots) await page.screenshot({ path: `${shots}/journey-tabs-${width}.png` })
    check('an item with a link: the whole line opens it', (await page.locator('a.xeplr-factory-details-item-link[href="https://gharart.com/products/geo-twist"]').count()) === 1)
    check('its detail keeps its lines', /\n|1 delivered/.test(await page.locator('.xeplr-factory-details-item-detail').textContent()))
    check('each cost line has its Remove', (await page.getByRole('button', { name: /^Remove: Trip 1/ }).count()) === 2)

    await page.getByRole('button', { name: 'Costs' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.waitForTimeout(150)
    check('the kind: every option at once, none chosen', (await dialog.getByRole('radio').count()) >= 6 && !(await dialog.locator('.xeplr-factory-ask-radio--on').filter({ hasText: 'Shipping' }).count()))
    check('the only trip: chosen already', (await dialog.locator('.xeplr-factory-ask-radio--on').filter({ hasText: 'Trip 1' }).count()) === 1)
    await dialog.getByText('Box', { exact: true }).click()
    check('one press chooses Box', (await dialog.locator('.xeplr-factory-ask-radio--on').filter({ hasText: 'Box' }).count()) === 1)
    await dialog.getByText('Shipping', { exact: true }).click()
    check('another press moves it to Shipping', (await dialog.locator('.xeplr-factory-ask-radio--on').filter({ hasText: 'Shipping' }).count()) === 1 && !(await dialog.locator('.xeplr-factory-ask-radio--on').filter({ hasText: 'Box' }).count()))
    await dialog.getByLabel(/Amount/).fill('90')
    if (shots) await page.screenshot({ path: `${shots}/costs-dialog-${width}.png` })
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    check('nothing scrolls sideways', !scroll)
    check('the popup\'s own button says what it does', (await dialog.getByRole('button', { name: 'Add cost' }).count()) === 1)
    await dialog.getByRole('button', { name: 'Add cost' }).click()
    await page.waitForTimeout(200)
    const sent = await page.evaluate(() => window.__pressed.at(-1))
    check('pressed with the kind, the trip and the amount; what it was for left out', sent && sent.values.kind === 'shipping' && sent.values.tripNo === '1' && sent.values.amount === 90 && !('forWhat' in sent.values), JSON.stringify(sent))

    await page.getByRole('button', { name: /^Remove: Trip 1 — Shipping/ }).click()
    const ask = page.getByRole('dialog')
    await ask.waitFor()
    check('Remove asks with the row\'s own title, and only the note', (await ask.textContent()).includes('Remove Shipping ₹80?') && (await ask.locator('select').count()) === 0)
    if (shots) await page.screenshot({ path: `${shots}/costs-remove-${width}.png` })
    await ask.getByRole('button', { name: 'Remove' }).click()
    await page.waitForTimeout(250)
    const removed = await page.evaluate(() => window.__pressed.at(-1))
    check('pressed with the row\'s line', removed && removed.button === 'remove-cost' && removed.values.lineId === 'c1', JSON.stringify(removed))
    check('the line is gone from the section', (await page.getByRole('button', { name: /^Remove: Trip 1/ }).count()) === 1)
    check('nothing logged an error', errors.length === 0, errors.join(' | '))
    await page.close()
    await page.context().close().catch(() => {})
    await (async () => { const r = await fetch(url); return r.ok })()
    // fresh state for the next width
    await server.restart()
  }
} finally {
  await browser.close()
  await server.close()
}
const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
