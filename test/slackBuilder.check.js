// The Slack message designer, used in a real browser on the dev app (dev/,
// Designer → Slack).
//
//   npm run test:phone       (runs this with the email designer's check)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Clicks
// through what a person does and holds the designer to:
//   - a sample pasted (or a sender's call picked) fills the message at once;
//   - typing {{ offers the sample's values, and Enter puts one in;
//   - a block from the left lands in the message and its settings open;
//     an unfinished one is named under the message, never drawn half-made;
//   - Fields, Buttons and "Each item" (its list a dropdown from the sample);
//   - a click on a block in the message selects it;
//   - Save only once it is valid, kept, and opens again; nothing logs an error.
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
  await page.addInitScript(() => { if (!sessionStorage.getItem('started')) { localStorage.removeItem('dev-slack-message'); sessionStorage.setItem('started', '1') } })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Slack', exact: true }).click()

  const palette = page.getByRole('navigation', { name: 'Blocks' })
  const message = page.locator('.xeplr-factory-slack')
  const panelType = () => page.locator('.xeplr-factory-panel-type').textContent()

  console.log('\nthe sample')
  await page.getByLabel('Use a call a sender made').selectOption('c1')
  check('a sender\'s call becomes the sample', /SR-1042/.test(await page.getByLabel('Sample (what the sender posts)').inputValue()))
  const line = page.getByLabel('Notification line')
  await line.click()
  await line.pressSequentially('Order {{order')
  check('typing {{ offers the sample\'s values, with what each holds', await page.getByRole('option', { name: /order_id.*SR-1042/ }).isVisible())
  await page.keyboard.press('Enter')
  // The box puts the cursor after the value on the next frame; type from there.
  await page.waitForFunction(() => { const el = document.activeElement; return el && el.selectionStart === el.value.length && /\}\}$/.test(el.value) })
  await line.pressSequentially(' is {{current_status|lower}}')
  check('Enter puts it in', (await line.inputValue()) === 'Order {{order_id}} is {{current_status|lower}}', await line.inputValue())

  console.log('\nblocks')
  await palette.getByRole('button', { name: 'Heading' }).click()
  check('a heading lands in the message, filled with the sample', (await message.locator('.xeplr-factory-slack-header').textContent()) === 'New order SR-1042')
  check('...and its settings open', (await panelType()) === 'Heading')
  await page.getByLabel('Words').fill('{{customer.name}} got it')
  check('what is typed shows at once', (await message.locator('.xeplr-factory-slack-header').textContent()) === 'Asha Rao got it')

  await palette.getByRole('button', { name: 'Fields' }).click()
  check('fields: two to a row, money grouped', (await message.locator('.xeplr-factory-slack-fields > div').count()) === 2 && /2,499\.00/.test(await message.locator('.xeplr-factory-slack-fields').textContent()))
  await page.getByRole('button', { name: '+ Field' }).click()
  await page.getByLabel('Field 3 name').fill('City')
  await page.getByLabel('Field 3 value').fill('{{customer.city}}')
  check('a field added in the panel shows', /CityPune/.test((await message.locator('.xeplr-factory-slack-fields').textContent()).replace(/\s/g, '')))

  await palette.getByRole('button', { name: 'Each item' }).click()
  check('"Each item" with no list yet is named, not drawn', await page.locator('.xeplr-factory-slack-notes', { hasText: 'Each item' }).isVisible())
  await page.getByLabel('The list').selectOption('items')
  check('its list comes from the sample, as a dropdown; a line per item', (await message.locator('.xeplr-factory-slack-text').last().textContent()).includes('• Wall art × 2'))

  await palette.getByRole('button', { name: 'Buttons' }).click()
  await page.getByLabel('Button 1 words').fill('Track shipment')
  await page.getByLabel('Button 1 link').fill('{{tracking_url}}')
  await page.getByLabel('Button 1 look').selectOption('primary')
  const btn = message.locator('.xeplr-factory-slack-btn')
  check('a button opens the sample\'s link, green', (await btn.getAttribute('href')) === 'https://track.example.com/1042' && /is-primary/.test(await btn.getAttribute('class')))

  await message.locator('.xeplr-factory-slack-header').click()
  check('a click on a block in the message selects it', (await panelType()) === 'Heading')

  console.log('\nanother call, save')
  await page.getByLabel('Use a call a sender made').selectOption('c2')
  check('another call fills the same design', (await message.locator('.xeplr-factory-slack-header').textContent()) === 'Vikram got it')
  const save = page.getByRole('button', { name: 'Save', exact: true })
  check('Save is offered once it is valid', !(await save.isDisabled()) && (await page.locator('.xeplr-factory-problems').count()) === 0)
  await save.click()
  await page.getByText('Saved', { exact: true }).waitFor()
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('dev-slack-message')))
  check('it is kept as a Slack document with its sample', kept && kept.kind === 'xeplr-slack' && kept.sample.order_id === 'SR-1043' && kept.blocks.map((b) => b.type).join() === 'header,fields,list,buttons')
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Slack', exact: true }).click()
  check('it opens again as it was saved', (await message.locator('.xeplr-factory-slack-header').textContent()) === 'Vikram got it')
  check('nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
