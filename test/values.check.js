// Words with {{values}} in a form, in a real browser (dev/values.html): typing
// {{ offers the call's values, Enter puts one in, "＋ Insert a value" opens
// them all, plain words stay as typed, the box sits level with its neighbour
// and fits a phone, and Save keeps what was written.
//
//   node test/values.check.js      (also run by npm run test:phone)
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const shots = process.env.SHOTS || ''
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0] + 'dev/values.html'
const browser = await chromium.launch()
try {
  for (const width of [1200, 390]) {
    console.log(`\nat ${width}px`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(url, { waitUntil: 'networkidle' })
    const box = page.locator('#xeplr-factory-value')
    await box.waitFor()
    await page.getByRole('button', { name: '＋ Insert a value' }).waitFor()
    const asked = await page.evaluate(() => window.__asked)
    check('its values asked with the action it depends on', asked.some((a) => a.field === 'value' && a.values && a.values.actionId === 'a1'), JSON.stringify(asked))

    await box.click()
    await box.pressSequentially('{{fir')
    const list = page.getByRole('listbox', { name: 'Values' })
    await list.waitFor()
    check('typing {{ offers the values that match', (await list.getByRole('option').count()) === 1 && /first_name/.test(await list.textContent()))
    await page.keyboard.press('Enter')
    await box.pressSequentially(' {{last')
    await page.keyboard.press('Enter')
    check('Enter puts each in: concatenated with the words between', (await box.inputValue()) === '{{first_name}} {{last_name}}', await box.inputValue())

    await box.fill('')
    await page.getByRole('button', { name: '＋ Insert a value' }).click()
    check('＋ Insert a value opens every value', (await list.getByRole('option').count()) === 4)
    await list.getByRole('option').filter({ hasText: 'mtId1' }).click()
    check('a click puts it in', (await box.inputValue()) === '{{mtId1}}', await box.inputValue())

    await box.fill('CheckOutDrop')
    check('plain words stay as typed', (await box.inputValue()) === 'CheckOutDrop')
    if (shots) await page.screenshot({ path: `${shots}/values-${width}.png` })

    const rect = await box.boundingBox()
    const other = await page.locator('#xeplr-factory-columnName').boundingBox()
    check('as tall as the dropdown beside it', Math.abs(rect.height - other.height) <= 2, `${rect.height} vs ${other.height}`)
    check('fits the screen', rect.x >= 0 && rect.x + rect.width <= width, JSON.stringify(rect))
    const font = await box.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    if (width < 640) check('16px or larger on a phone', font >= 16, String(font))

    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForFunction(() => window.__saved.length > 0)
    const saved = await page.evaluate(() => window.__saved[0])
    check('Save keeps what was written', saved.value === 'CheckOutDrop' && saved.columnName === 'name', JSON.stringify(saved))
    check('no errors on the page', errors.length === 0, errors.join(' | '))
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
const failed = results.filter((r) => !r[1]).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
