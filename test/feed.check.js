// A record's discussion in a real browser (dev/feed.html): cards, files that
// open in the app, several files with one comment.
//
//   node test/feed.check.js      (also run by npm run test:phone)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// the feed to:
//   - a decision shows as a card: heading, final files badged, ticks, Agree / Not yet;
//   - Agree runs its function and the card turns agreed, with no buttons;
//   - a picture and a PDF open in the viewer (‹ › between them, Esc closes);
//     a file that is neither downloads;
//   - the compose form takes several files: two attached, posted together;
//   - at a phone's width nothing scrolls sideways; nothing logs an error.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0] + 'dev/feed.html'
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, acceptDownloads: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(url, { waitUntil: 'networkidle' })
  const card = page.locator('.xeplr-factory-feed-card')
  await card.waitFor()

  console.log('\na decision, as a card')
  check('its heading and what was decided', /Waiting for the client/.test(await card.textContent()) && /plan B, with the wider steps/.test(await card.textContent()))
  check('its final files badged, the older one dimmed', (await card.locator('.xeplr-factory-feed-file-badge').count()) === 2 && (await card.locator('.xeplr-factory-feed-file--quiet').count()) === 1)
  check('who has agreed: nobody yet', (await card.locator('.xeplr-factory-feed-tick--done').count()) === 0 && (await card.locator('.xeplr-factory-feed-ticks li').count()) === 2)
  check('Agree and Not yet on it', (await card.getByRole('button', { name: 'Agree' }).count()) === 1 && (await card.getByRole('button', { name: 'Not yet' }).count()) === 1)
  await card.getByRole('button', { name: 'Agree' }).click()
  await page.waitForFunction(() => /Agreed/.test(document.querySelector('.xeplr-factory-feed-card-title')?.textContent || ''), null, { timeout: 5000 }).catch(() => {})
  check('Agree runs its function; the card turns agreed and its buttons go',
    /Agreed/.test(await card.locator('.xeplr-factory-feed-card-title').textContent()) && (await card.locator('.xeplr-factory-feed-card--ok').count() + (await card.evaluate((el) => el.classList.contains('xeplr-factory-feed-card--ok') ? 1 : 0))) >= 1 && (await card.getByRole('button', { name: 'Agree' }).count()) === 0,
    await card.textContent())
  check('...and the tick shows who agreed', (await card.locator('.xeplr-factory-feed-tick--done').count()) === 1)

  console.log('\nfiles open in the app')
  const comment = page.locator('.xeplr-factory-feed-comment').filter({ hasText: 'Two options' })
  await comment.locator('.xeplr-factory-feed-thumb').first().waitFor()
  await comment.locator('.xeplr-factory-feed-thumb').first().click()
  const viewer = page.locator('.xeplr-factory-viewer')
  await viewer.locator('img').waitFor()
  check('a picture opens over the page, named, "1 of 3"', /plan-a\.png/.test(await viewer.textContent()) && /1 of 3/.test(await viewer.textContent()))
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => /2 of 3/.test(document.querySelector('.xeplr-factory-viewer')?.textContent || ''))
  await viewer.getByRole('button', { name: 'Next file' }).click()
  await viewer.locator('iframe').waitFor()
  check('› steps to the next file; the PDF opens in a frame, typed as a PDF', /layout-v2\.pdf/.test(await viewer.textContent()) && /^blob:/.test(await viewer.locator('iframe').getAttribute('src')))
  check('the PDF is handed over as application/pdf', await page.evaluate(async () => (await (await fetch(document.querySelector('.xeplr-factory-viewer iframe').src)).blob()).type === 'application/pdf'))
  await page.keyboard.press('Escape')
  check('Esc closes it', (await viewer.count()) === 0)
  const download = page.waitForEvent('download', { timeout: 3000 }).catch(() => null)
  await comment.getByRole('button', { name: /layout\.dwg/ }).click()
  const got = await download
  check('a file that is neither downloads, and opens no viewer', got && got.suggestedFilename() === 'layout.dwg' && (await viewer.count()) === 0)

  console.log('\nseveral files with one comment')
  await page.getByPlaceholder('Write a comment…').fill('Version 3, both drawings')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Attach files' }).click()
  const fc = await chooser
  check('the picker takes several', fc.isMultiple())
  await fc.setFiles([{ name: 'v3-plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.1') }, { name: 'v3-front.png', mimeType: 'image/png', buffer: Buffer.from('x') }])
  await page.getByRole('button', { name: 'Add more' }).waitFor()
  check('both are attached, each with its ×', (await page.locator('.xeplr-factory-feed-file--chosen').count()) === 2)
  await page.getByRole('button', { name: 'Remove v3-front.png' }).click()
  check('one can be taken off', (await page.locator('.xeplr-factory-feed-file--chosen').count()) === 1)
  const again = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add more' }).click()
  await (await again).setFiles([{ name: 'v3-side.png', mimeType: 'image/png', buffer: Buffer.from('y') }])
  await page.waitForFunction(() => document.querySelectorAll('.xeplr-factory-feed-file--chosen').length === 2)
  await page.getByRole('button', { name: 'Post' }).click()
  await page.waitForFunction(() => window.__saved)
  const saved = await page.evaluate(() => window.__saved)
  check('posted together: the text and both files, as a list, through the form', saved.body === 'Version 3, both drawings' && Array.isArray(saved.files) && saved.files.length === 2 && saved.taskId === 't1', JSON.stringify(saved))
  await page.locator('.xeplr-factory-feed-comment').filter({ hasText: 'Version 3' }).waitFor()
  check('the box is empty again', (await page.locator('.xeplr-factory-feed-file--chosen').count()) === 0 && (await page.getByPlaceholder('Write a comment…').inputValue()) === '')

  console.log('\non a phone')
  await page.setViewportSize({ width: 390, height: 800 })
  await page.waitForTimeout(150)
  check('nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  await comment.locator('.xeplr-factory-feed-thumb').nth(1).click()
  await viewer.locator('img').waitFor()
  const box = await viewer.locator('img').boundingBox()
  check('the viewer fits the phone', box && box.width <= 390 && box.x >= 0)
  await viewer.getByRole('button', { name: 'Close' }).click()
  check('× closes it', (await viewer.count()) === 0)

  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}
const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
