// End-to-end run of the built game in a real browser: a pro run with initials, a crowd match against it,
// the final with its QR code, the second-screen board and the phone card. Fails on any page error.
// Usage: npm run build && npm run test:e2e   (screenshots go to tests/e2e/out/)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const FILE = pathToFileURL(resolve(root, 'dist/index.html')).href
const OUT = resolve(root, 'tests/e2e/out')
const MOMENTS = 5, STEP_TIMEOUT_MS = 300000
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const page = await ctx.newPage()
const errors = [], log = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const snap = (p, name) => p.screenshot({ path: resolve(OUT, `${name}.png`) })
const visible = (id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id)
async function waitFor(id, ms = STEP_TIMEOUT_MS) {
  const t = Date.now()
  while (Date.now() - t < ms) { if (await visible(id)) return; await page.waitForTimeout(150) }
  throw new Error(`#${id} never showed`)
}
const text = (id) => page.evaluate((i) => document.getElementById(i).textContent, id)

try {
  await page.goto(FILE); await page.waitForTimeout(3000); await snap(page, '00_attract')
  log.push(`attract: ${await text('attractSub')}`)
  await page.keyboard.press('Control+Shift+O')
  const asked = []
  for (let i = 0; i < MOMENTS; i++) {
    await waitFor('stop'); await page.waitForTimeout(400)
    asked.push((await text('stopAsk')).split(' ').slice(0, 3).join(' '))
    await page.keyboard.press('asdfh'[i]); await waitFor('result')
  }
  log.push(`pro questions: ${asked.join(' | ')}`)
  if (new Set(asked.map((a) => a.replace(/ [A-Z0-9-]+\?$/, ''))).size < 3) throw new Error('questions barely vary across the match')
  await waitFor('initials', 60000); for (const k of 'ACE') await page.keyboard.press(k); await page.keyboard.press('Enter')
  await page.waitForTimeout(2500); log.push(`pro: ${await text('proLine')}`)
  await page.keyboard.press('Space'); await waitFor('pcard', 20000); await page.waitForTimeout(1200); await snap(page, '01_player_card')
  for (let i = 0; i < MOMENTS; i++) {
    await waitFor('stop'); await page.waitForTimeout(300)
    for (let j = 0; j < 20; j++) { await page.keyboard.press('asdfhjkl'[j % 8]); await page.waitForTimeout(30) }
    if (i === 0) await snap(page, '02_stop')
    await waitFor('result'); await page.waitForTimeout(600); if (i === 0) await snap(page, '03_result')
    log.push(`result ${i + 1}: ${await text('resWho')} | ${await text('resCall')}`)
  }
  await waitFor('final', 120000); await page.waitForTimeout(1500); await snap(page, '04_final')
  const hasQr = await page.evaluate(() => Boolean(document.querySelector('#qr svg')))
  if (!hasQr) throw new Error('final screen has no QR code')
  log.push(`final: ${await text('finPts')} | ${await text('finSub')} | ${await text('finPro')}`)
  const board = await ctx.newPage(); await board.goto(`${FILE}?board`); await board.waitForTimeout(1200); await snap(board, '05_board')
  log.push(`board: ${(await board.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 120)}`)
} catch (err) {
  errors.push(`flow: ${err.message}`)
}
await browser.close()
console.log(log.join('\n'))
if (errors.length) { console.error('FAILED\n' + errors.join('\n')); process.exit(1) }
console.log('e2e passed')
