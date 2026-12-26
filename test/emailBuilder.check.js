// The email designer, used in a real browser on the dev app (dev/, Designer → Email).
//
//   npm run test:phone       (runs this after the screens' and the email's checks)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Clicks
// through what a person does and holds the designer to:
//   - a block from the left lands in the email (after the selected one, in its
//     column if it is in one) and its settings open;
//   - what is typed in a setting is in the email at once, without a reload;
//   - a column takes blocks; an unfinished block shows what it needs, in place;
//   - typing {{ offers the values, and Enter puts one in;
//   - a click on a block in the email selects it;
//   - Phone draws it 375px wide; Save only once it is valid, and it is kept
//     in the template store (EmailDesignerPage over createEmailApi) and opens again;
//   - the shared bar (DesignBar) and sample box: sample values fill the email in
//     the middle at once; "Send a test" gets the finished HTML, filled with
//     them; nothing logs an error.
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
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => { if (!sessionStorage.getItem('started')) { localStorage.removeItem('dev-email-templates'); sessionStorage.setItem('started', '1') } })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Email', exact: true }).click()

  const palette = page.getByRole('navigation', { name: 'Blocks' })
  const frame = page.frameLocator('iframe[title="The email"]')
  const words = () => page.getByLabel('Words')

  console.log('\nadding and changing blocks')
  await palette.getByRole('button', { name: 'Heading' }).click()
  check('a heading lands in the email', (await frame.locator('h1').textContent()) === 'Heading')
  check('...and its settings open', (await page.locator('.xeplr-factory-panel-type').textContent()) === 'Heading')
  await words().fill('Hello {{firstName}}')
  check('what is typed is in the email at once', (await frame.locator('h1').textContent()) === 'Hello {{firstName}}')

  await palette.getByRole('button', { name: 'Text' }).click()
  await words().fill('It has been a while.\n\nHere is **10% off**.')
  check('text: two paragraphs, bold', (await frame.locator('p').count()) === 2 && (await frame.locator('strong').textContent()) === '10% off')

  await palette.getByRole('button', { name: 'Columns' }).click()
  check('empty columns say so', (await frame.getByText('Empty — add blocks here').count()) === 2)
  await page.locator('select', { hasText: 'Add to this column…' }).first().selectOption('text')
  await words().fill('Left column')
  check('a column takes a block', (await frame.getByText('Left column').count()) === 1 && (await frame.getByText('Empty — add blocks here').count()) === 1)
  check('a block in a column says where it is', await page.getByText('In column 1 of the columns').isVisible())

  await palette.getByRole('button', { name: 'Button', exact: true }).click()
  check('a button with nowhere to go shows what it needs, in place', (await frame.getByText(/^Button: needs where the button goes/).count()) === 1)
  check('...and the problem is counted', /problem/.test(await page.locator('.xeplr-factory-problems').textContent()))
  await page.getByLabel('Opens').fill('{{shopLink}}')
  check('a {{value}} link is a finished button', (await frame.locator('a', { hasText: 'Open' }).getAttribute('href')) === '{{shopLink}}')

  console.log('\nvalues, selecting, phone')
  const subject = page.getByLabel('Subject')
  await subject.click()
  await subject.pressSequentially('We miss you, {{fi')
  check('typing {{ offers the values', await page.getByRole('option', { name: /firstName/ }).isVisible())
  await page.keyboard.press('Enter')
  check('Enter puts it in', (await subject.inputValue()) === 'We miss you, {{firstName}}')

  await frame.locator('h1').click()
  check('a click in the email selects that block', (await page.locator('.xeplr-factory-panel-type').textContent()) === 'Heading')
  // Read from the page: the frame runs no scripts, not even a test's.
  check('the selected block is outlined', await page.evaluate(() => {
    const f = document.querySelector('iframe[title="The email"]')
    const cell = f.contentDocument.querySelector('h1').closest('[data-block]')
    return f.contentWindow.getComputedStyle(cell).outlineStyle === 'solid'
  }))

  await page.getByRole('button', { name: 'Phone' }).click()
  const box = await page.locator('iframe[title="The email"]').boundingBox()
  check('Phone draws it 375px wide', Math.round(box.width) === 375)

  console.log('\nsave and test')
  const save = page.getByRole('button', { name: 'Save', exact: true })
  check('Save waits for a valid email', !(await save.isDisabled()) && (await page.locator('.xeplr-factory-problems').count()) === 0)
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  const kept = await page.evaluate(() => (JSON.parse(localStorage.getItem('dev-email-templates')) || {})['Win-back, first mail'].document)
  // The button went in after the selected text — inside its column.
  check('Save stores the design under the page\'s name (EmailDesignerPage → createEmailApi)', kept && kept.kind === 'xeplr-email' && kept.name === 'Win-back, first mail' && kept.subject === 'We miss you, {{firstName}}' && kept.blocks.length === 3 && kept.blocks[2].props.columns[0].blocks.map((b) => b.type).join() === 'text,button')
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Email', exact: true }).click()
  check('it opens again as it was saved', (await frame.locator('h1').textContent()) === 'Hello {{firstName}}')

  console.log('\nsample values')
  await page.evaluate(() => {   // a click on the email's background: nothing selected → the email's own settings
    const d = document.querySelector('iframe[title="The email"]').contentDocument
    d.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  const sampleBox = page.getByLabel('Sample values (to design with — never sent)')
  check('nothing selected: the email\'s settings offer a sample box', await sampleBox.isVisible())
  await sampleBox.fill('{ "firstName": "Asha" }')
  await frame.getByText('Hello Asha').waitFor({ timeout: 3000 }).catch(() => {})
  check('the email in the middle is filled with the sample at once', (await frame.locator('h1').textContent()) === 'Hello Asha')

  const track = page.getByLabel('Track opens and clicks')
  check('a new email is tracked: the switch is on', await track.isChecked())
  await track.uncheck()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('Saved', { exact: true }).waitFor()
  const untracked = await page.evaluate(() => (JSON.parse(localStorage.getItem('dev-email-templates')) || {})['Win-back, first mail'].document)
  check('switched off, it is saved off', untracked.track === false)
  await track.check()

  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Send a test' }).click()])
  await popup.waitForLoadState()
  const sent = await popup.content()
  check('"Send a test" gets the finished HTML, filled with the sample — no designer marks in it', /Hello Asha/.test(sent) && !/data-block/.test(sent))
  check('...and the bar says it went', await page.getByText('Test sent', { exact: true }).isVisible())
  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
