// A video interview in a real browser (dev/recorder.html): Chromium's fake
// camera and microphone, the real recorder, questions on ONE clock each.
//
//   node test/recorder.check.js      (also run by npm run test:phone)
//
// Not part of `npm test`: it needs a browser and starts a dev server. Holds
// the recorder to:
//   - before Start, the rules say each question has one timer;
//   - recording: the camera is LARGE (most of the width), the question beside
//     it with a ring clock and "Next question →"; no "Time to think";
//   - Next moves on early; when a question's time is up it moves on by
//     itself; the last one finishes the interview and the video is sent;
//   - under 960px the camera and the question stack, nothing scrolls sideways.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const server = await createServer({ root, configFile: root + 'vite.config.js', server: { port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls.local[0] + 'dev/recorder.html'
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.grantPermissions(['camera', 'microphone'])
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  // Full screen needs a real window; the rest is the same without it.
  await page.goto(base + '?full=0', { waitUntil: 'networkidle' })

  console.log('\nbefore the start')
  const start = page.getByRole('button', { name: 'Start' })
  await start.waitFor({ timeout: 15000 })
  const rules = await page.locator('.xeplr-factory-recorder-rules').textContent()
  check('the rules say one timer per question', /one timer/.test(rules) && !/time to think/i.test(rules), rules)

  console.log('\nrecording')
  await start.click()
  const stage = page.locator('.xeplr-factory-recorder-qmain')
  await stage.waitFor({ timeout: 10000 })
  const sizes = await page.evaluate(() => {
    const v = document.querySelector('.xeplr-factory-recorder-preview--live').getBoundingClientRect()
    const m = document.querySelector('.xeplr-factory-recorder-qmain').getBoundingClientRect()
    const side = document.querySelector('.xeplr-factory-recorder-qside').getBoundingClientRect()
    return { video: v.width, videoH: v.height, main: m.width, sideLeft: side.left, videoRight: v.right }
  })
  check('the camera is large: most of the width, beside the question', sizes.video > sizes.main * 0.6 && sizes.videoH > 400 && sizes.sideLeft >= sizes.videoRight, JSON.stringify(sizes))
  check('no small camera in a corner any more', (await page.locator('.xeplr-factory-recorder-preview--small').count()) === 0)
  check('question 1 of 3, with its ring clock at 0:10 or just under', /Question 1 of 3/.test(await page.locator('.xeplr-factory-recorder-bar').textContent()) && /0:(10|09|08)/.test(await page.locator('.xeplr-factory-recorder-time').textContent()))
  check('no "Time to think", no Start answering', (await page.getByText('Time to think').count()) === 0 && (await page.getByRole('button', { name: 'Start answering' }).count()) === 0)

  await page.getByRole('button', { name: 'Next question →' }).click()
  await page.waitForFunction(() => /Question 2 of 3/.test(document.querySelector('.xeplr-factory-recorder-bar')?.textContent || ''), null, { timeout: 3000 }).catch(() => {})
  check('Next moves on early', /Question 2 of 3/.test(await page.locator('.xeplr-factory-recorder-bar').textContent()))

  const t0 = Date.now()
  await page.waitForFunction(() => /Question 3 of 3/.test(document.querySelector('.xeplr-factory-recorder-bar')?.textContent || ''), null, { timeout: 15000 }).catch(() => {})
  const waited = (Date.now() - t0) / 1000
  check('when the time is up it moves on by itself (about 10 s)', /Question 3 of 3/.test(await page.locator('.xeplr-factory-recorder-bar').textContent()) && waited > 7 && waited < 13, waited + ' s')
  check('the last question says Finish', (await page.getByRole('button', { name: 'Finish' }).count()) === 1)

  console.log('\nat a narrower window')
  await page.setViewportSize({ width: 900, height: 900 })
  const narrow = await page.evaluate(() => {
    const v = document.querySelector('.xeplr-factory-recorder-preview--live').getBoundingClientRect()
    const side = document.querySelector('.xeplr-factory-recorder-qside').getBoundingClientRect()
    return { stacked: side.top >= v.bottom - 1, sideways: document.documentElement.scrollWidth > window.innerWidth + 1 }
  })
  check('under 960px the question sits under the camera; nothing scrolls sideways', narrow.stacked && !narrow.sideways, JSON.stringify(narrow))

  await page.getByRole('button', { name: 'Finish' }).click()
  await page.waitForFunction(() => window.__recorded.finished, null, { timeout: 20000 }).catch(() => {})
  const rec = await page.evaluate(() => window.__recorded)
  check('finished: the video was sent, each question logged', rec.finished && rec.finished.endedBy === 'completed' && rec.chunks > 0 && rec.bytes > 0 && ['q1', 'q2', 'q3'].every((q) => rec.log.some((l) => l === 'question:' + q)), JSON.stringify({ finished: rec.finished, chunks: rec.chunks, log: rec.log }))
  check('nothing logged an error', errors.length === 0, errors.join(' | '))

  console.log('\nstraight to storage, refused: kept, then Save and send')
  for (const view of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
    const p2 = await context.newPage()
    await p2.setViewportSize({ width: view.width, height: view.height })
    let storageOk = false
    const puts = []
    await p2.route('**/storage/**', (route) => { puts.push(route.request().method()); route.fulfill({ status: storageOk ? 200 : 403, body: '' }) })
    await p2.goto(base + '?full=0&upload=1&retry=4', { waitUntil: 'networkidle' })
    await p2.getByRole('button', { name: 'Start' }).click()
    await p2.locator('.xeplr-factory-recorder-qmain').waitFor({ timeout: 10000 })
    for (const label of ['Next question →', 'Next question →', 'Finish']) await p2.getByRole('button', { name: label }).click()
    const button = p2.getByRole('button', { name: 'Save and send' })
    const t0 = Date.now()
    await button.waitFor({ timeout: 20000 }).catch(() => {})
    const waited = (Date.now() - t0) / 1000
    const shown = await button.count()
    check(view.name + ': refused — tried again by itself, then "Save and send" on the same page (after about 4 s)', shown === 1 && puts.length > 1 && waited >= 3, waited + ' s, ' + puts.length + ' tries')
    const looks = await p2.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Save and send').getBoundingClientRect()
      return { text: document.querySelector('.xeplr-factory-recorder-unsent').textContent, h: b.height, w: b.width, sideways: document.documentElement.scrollWidth > window.innerWidth + 1 }
    })
    check(view.name + ': says the video is kept and not sent yet; button 44px tall; nothing scrolls sideways', /not been sent yet/.test(looks.text) && /kept on this page/.test(looks.text) && looks.h >= 44 && !looks.sideways, JSON.stringify(looks))
    await p2.screenshot({ path: root + 'coverage/unsent-' + view.name + '.png' })
    const r0 = await p2.evaluate(() => window.__recorded.finished)
    check(view.name + ': the host not told the session ended while unsent', r0 === null)
    storageOk = true
    await button.click()
    await p2.waitForFunction(() => window.__recorded.finished, null, { timeout: 10000 }).catch(() => {})
    const done = await p2.evaluate(() => ({ finished: window.__recorded.finished, text: document.querySelector('.xeplr-factory-recorder-done')?.textContent || '' }))
    check(view.name + ': Save and send — sent, the host told where it went, the thank-you shown', done.finished && done.finished.uploaded && done.finished.uploaded.key === 'interview.webm' && /Thank you/.test(done.text), JSON.stringify(done))
    await p2.screenshot({ path: root + 'coverage/sent-' + view.name + '.png' })
    await p2.close()
  }
  check('still nothing logged an error', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
  await server.close()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
