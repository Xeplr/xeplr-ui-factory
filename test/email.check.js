// The email's HTML in a real browser, at a desktop width and two phone widths.
//
//   npm run test:phone       (runs this after the screens' phone check)
//
// Not part of `npm test`: it needs a browser (`npx playwright install
// chromium-headless-shell`, once). Holds emailHtml's output to:
//   - the page never scrolls sideways, at 320px either;
//   - two columns sit side by side on a desktop and one under the other on a phone;
//   - text is 16px, a button at least 44px tall and on screen;
//   - a picture is no wider than drawn, nor than the screen;
//   - the first column starts where the text above it starts.
import { chromium } from 'playwright'
import { createEmail, addBlock, setBlockProps, emailHtml } from '../src/model.js'

let d = createEmail({ id: 'check', name: 'Check', subject: 'Hello' })
d = addBlock(d, 'image').doc
d = setBlockProps(d, 'b1', { src: 'https://example.invalid/wide.png', alt: 'A wide picture', width: 560 })
d = addBlock(d, 'heading').doc
d = addBlock(d, 'text').doc
d = setBlockProps(d, 'b3', { text: 'A paragraph long enough to wrap on a phone, so that a line that does not wrap would push the page sideways.' })
d = addBlock(d, 'columns').doc
d = addBlock(d, 'text', { into: { id: 'b4', column: 0 } }).doc
d = setBlockProps(d, 'b5', { text: 'Left column' })
d = addBlock(d, 'button', { into: { id: 'b4', column: 1 } }).doc
d = setBlockProps(d, 'b6', { label: 'Shop now', href: 'https://example.com' })
d = addBlock(d, 'button').doc
d = setBlockProps(d, 'b7', { label: 'One button the full width', href: 'https://example.com', fullWidth: true })
// Answer buttons, three of them with long words: still on screen at 320px.
d = addBlock(d, 'answers').doc
d = setBlockProps(d, 'b8', { first: 'Approve it', second: 'Send it back', third: 'Ask me later' })
const { html } = emailHtml(d)

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }

const browser = await chromium.launch()
try {
  for (const width of [800, 375, 320]) {
    console.log(`\nat ${width}px`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    await page.route('**/*', (r) => r.abort())          // no network: pictures show their words, as when blocked
    await page.setContent(html, { waitUntil: 'load' })
    const m = await page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect()
      const left = [...document.querySelectorAll('p')].find((p) => p.textContent === 'Left column')
      const shop = [...document.querySelectorAll('a')].find((a) => a.textContent === 'Shop now')
      const full = [...document.querySelectorAll('a')].find((a) => a.textContent === 'One button the full width')
      const answers = [...document.querySelectorAll('a')].filter((a) => a.getAttribute('href').startsWith('answer:')).map(box)
      const img = document.querySelector('img')
      const para = [...document.querySelectorAll('p')].find((p) => p.textContent.startsWith('A paragraph'))
      return {
        scroll: document.documentElement.scrollWidth, inner: window.innerWidth,
        left: box(left), para: box(para), shop: box(shop), full: box(full), img: box(img), answers: answers,
        fontSize: parseFloat(getComputedStyle(left).fontSize)
      }
    })
    check('never scrolls sideways', m.scroll <= m.inner)
    if (width >= 800) check('the columns sit side by side', m.shop.left > m.left.right && Math.abs(m.shop.top - m.left.top) < 40)
    else check('the columns stack, the second under the first', m.shop.top >= m.left.bottom)
    check('the first column starts where the text above starts', Math.abs(m.left.left - m.para.left) < 1)
    check('text is 16px', m.fontSize === 16)
    check('buttons are at least 44px tall and on screen', m.shop.height >= 44 && m.full.height >= 44 && m.shop.right <= width && m.full.right <= width)
    check('answer buttons: all three, at least 44px tall, on screen', m.answers.length === 3 && m.answers.every((a) => a.height >= 44 && a.right <= width && a.left >= 0))
    check('the picture is no wider than drawn, nor than the screen', m.img.width <= 560 && m.img.right <= width)
    await page.close()
  }
} finally {
  await browser.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
