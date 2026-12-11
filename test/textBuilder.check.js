// The text designer, used in a real browser on the dev app (dev/, Designer →
// Text).
//
//   npm run test:phone       (runs this with the other designers' checks)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// the designer to:
//   - a sender's call picked becomes the sample;
//   - typing {{ offers the sample's values, Enter puts one in, a format works;
//   - the middle shows the words sent for the sample, at once;
//   - Save only once valid; kept; opens again; a test goes where chosen;
//   - at a phone's width nothing scrolls sideways; nothing logs an error.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errors = []
  const tests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (/^text test/.test(m.text())) tests.push(m.text()) })
  await page.addInitScript(() => { if (!sessionStorage.getItem('started')) { localStorage.removeItem('dev-text-message'); sessionStorage.setItem('started', '1') } })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const bubble = page.locator('.xeplr-factory-text-bubble')

  console.log('\nthe sample and the words')
  check('a new design cannot be saved yet', (await page.getByRole('button', { name: 'Save', exact: true }).count()) === 0)
  await page.getByLabel('Use a call a sender made').selectOption('c1')
  check('a sender\'s call becomes the sample', /SR-1042/.test(await page.getByLabel('Sample (what the sender posts)').inputValue()))
  const words = page.getByLabel('The message')
  await words.click()
  await words.pressSequentially('Order {{order')
  check('typing {{ offers the sample\'s values', await page.getByRole('option', { name: /order_id.*SR-1042/ }).isVisible())
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => { const el = document.activeElement; return el && el.selectionStart === el.value.length && /\}\}$/.test(el.value) })
  await words.pressSequentially(' is {{current_status|lower}}')
  await page.keyboard.press('Enter')
  await words.pressSequentially('Amount: {{amount|money}}')
  check('the middle shows the words sent, filled and formatted', (await bubble.textContent()) === 'Order SR-1042 is delivered\nAmount: 2,499.00', await bubble.textContent())

  console.log('\nsave, test')
  const save = page.getByRole('button', { name: 'Save', exact: true })
  check('Save is offered once it is valid', !(await save.isDisabled()) && (await page.locator('.xeplr-factory-problems').count()) === 0)
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('dev-text-message')))
  check('it is kept as a text document with its sample', kept && kept.kind === 'xeplr-text' && kept.sample.order_id === 'SR-1042' && /\{\{amount\|money\}\}/.test(kept.text))
  await page.getByLabel('Where the test goes').selectOption('k:C2')
  await page.getByRole('button', { name: 'Send a test' }).click()
  await page.getByText('Test sent to #sales · Acme Slack').waitFor()
  check('a test goes where chosen, with the words filled', tests.length === 1 && /k:C2/.test(tests[0]) && /Order SR-1042 is delivered/.test(tests[0]))
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  check('it opens again as it was saved', (await page.getByLabel('The message').inputValue()) === kept.text)

  console.log('\nat a phone\'s width')
  await page.setViewportSize({ width: 390, height: 844 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check('nothing scrolls sideways', wide <= 0, `${wide}px`)
  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
