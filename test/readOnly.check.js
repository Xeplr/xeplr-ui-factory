// A READ-ONLY screen in a real browser (dev/read.html): a studio's project as
// its client sees it.
//
//   node test/readOnly.check.js      (also run by npm run test:phone)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// a read-only screen to:
//   - every value as words under its label: a dropdown's name, a date as
//     "1 Dec 2026", Yes for a ticked box, a textarea's lines; a field with
//     nothing in it left out;
//   - no box to type in, no Save, no panel of buttons, no + New, no Remove on
//     a file — but the file is there to open;
//   - a row opened beside the list is read-only too, yet its discussion takes
//     a comment and its card's Approve presses;
//   - ?read=0: the same screen editable — boxes, Save, buttons, + New;
//   - at 390px the words wrap and nothing scrolls sideways;
//   - nothing logs an error.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls.local[0] + 'dev/read.html'
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(base, { waitUntil: 'networkidle' })
  const main = page.locator('.xeplr-factory-split-main')
  await main.getByText('Kitchen layout').first().waitFor()

  console.log('\nthe project, read-only')
  const read = async (label) => {
    const field = main.locator('.xeplr-factory-field--read').filter({ has: page.locator('.xeplr-factory-label', { hasText: label }) }).first()
    return (await field.count()) ? (await field.locator('.xeplr-factory-read').innerText()).trim() : null
  }
  check('a text value is words', (await read('Name')) === 'Mehta house', await read('Name'))
  check('a dropdown shows its name, not its id', (await read('Stage')) === 'Active', await read('Stage'))
  check('a date reads as a date', (await read('Started on')) === '1 Dec 2026', await read('Started on'))
  check('a ticked box reads Yes', (await read('Urgent')) === 'Yes', await read('Urgent'))
  check('a field with nothing in it is left out', (await read('Notes')) === null && (await main.getByText('Notes').count()) === 0, await read('Notes'))
  check('a textarea keeps its lines', (await read('Site address')) === '12 Lake Road\nUdaipur', JSON.stringify(await read('Site address')))
  check('no box to type in', (await main.locator('input.xeplr-factory-input, textarea.xeplr-factory-input, select').count()) === 0)
  check('no Save', (await main.getByRole('button', { name: 'Save' }).count()) === 0)
  check('no panel of buttons', (await main.getByRole('button', { name: 'Add phases' }).count()) === 0)
  check('no + New on the list', (await main.getByText('+ New').count()) === 0)
  check('the file is there, with nothing to remove or add', (await main.getByText('brief.pdf').count()) === 1 && (await main.getByRole('button', { name: /Remove/ }).count()) === 0 && (await main.locator('input[type=file]').count()) === 0)

  console.log('\na task opened beside it')
  await main.getByText('Kitchen layout').first().click()
  const side = page.locator('.xeplr-factory-side')
  await side.getByText('Discussion').first().waitFor()
  await side.locator('.xeplr-factory-feed-post').waitFor()
  check('the task reads as words too', (await side.locator('.xeplr-factory-read', { hasText: 'Waiting for OK' }).count()) === 1)
  check('no Send for OK, no Save in it', (await side.getByRole('button', { name: 'Send for OK' }).count()) === 0 && (await side.getByRole('button', { name: 'Save' }).count()) === 0)
  await side.locator('textarea.xeplr-factory-feed-input').fill('Looks good to us')
  await side.locator('.xeplr-factory-feed-post').click()
  await page.waitForFunction(() => window.__saves.length > 0, null, { timeout: 5000 }).catch(() => {})
  await side.locator('.xeplr-factory-feed').getByText('Looks good to us').first().waitFor()
  const saves = await page.evaluate(() => window.__saves)
  check('a comment can still be posted', saves.length === 1 && saves[0].screen === 'task_comment_edit', JSON.stringify(saves))
  await side.getByRole('button', { name: 'Approve' }).click()
  await side.getByText('Version 1 · Approved').waitFor()
  check('the card\'s Approve still presses', (await page.evaluate(() => window.__presses)).includes('approve'))

  console.log('\nthe same screen, editable (?read=0)')
  await page.goto(base + '?read=0', { waitUntil: 'networkidle' })
  await main.getByText('Kitchen layout').first().waitFor()
  check('boxes to type in', (await main.locator('input.xeplr-factory-input').count()) >= 2)
  check('Save, the buttons and + New are back', (await main.getByRole('button', { name: 'Save' }).count()) === 1 && (await main.getByRole('button', { name: 'Add phases' }).count()) === 1 && (await main.getByText('+ New').count()) === 1)

  console.log('\non a phone')
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } })
  phone.on('pageerror', (e) => errors.push(e.message))
  await phone.goto(base, { waitUntil: 'networkidle' })
  await phone.getByText('Kitchen layout').first().waitFor()
  const wide = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('nothing scrolls sideways at 390px', wide <= 1, 'by ' + wide + 'px')
  const size = await phone.locator('.xeplr-factory-read').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  check('the words are 16px or more', size >= 16, size + 'px')
  await phone.screenshot({ path: join(tmpdir(), 'xeplr-factory-read-390.png'), fullPage: true }).catch(() => {})
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.screenshot({ path: join(tmpdir(), 'xeplr-factory-read-1400.png') }).catch(() => {})

  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
