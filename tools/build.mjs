// Builds the game into dist/: one self-contained index.html (code, font, model, music and pack inlined,
// so it runs offline from a USB stick) plus the booth launcher hub.html.
// Usage: node tools/build.mjs [--pack data/demo-pack.json]
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const at = (p) => resolve(root, p)
const arg = process.argv.indexOf('--pack')
const packPath = at(arg > 0 ? process.argv[arg + 1] : 'data/demo-pack.json')
const FONT_WEIGHTS = [500, 700, 800, 900]
const MUSIC = { drive: 'assets/music/electro-tinyworlds.ogg' }

function fail(message) { console.error(`build failed: ${message}`); process.exit(1) }
if (!existsSync(packPath)) fail(`no pack at ${packPath}. Run "npm run pack:demo" or "npm run pack:local" first.`)

const pack = readFileSync(packPath, 'utf8')
try { const p = JSON.parse(pack); if (!p.moments?.length || !p.maps) throw new Error('pack has no moments or maps') } catch (err) { fail(`${packPath}: ${err.message}`) }

const b64 = (p) => readFileSync(at(p)).toString('base64')
const fontFaces = FONT_WEIGHTS.map((w) => `@font-face{font-family:'Rubik';font-weight:${w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/rubik/files/rubik-latin-${w}-normal.woff2`)}) format('woff2')}`).join('')
const music = JSON.stringify(Object.fromEntries(Object.entries(MUSIC).map(([k, p]) => [k, b64(p)])))

const out = await build({ entryPoints: [at('src/index.js')], bundle: true, minify: true, format: 'iife', write: false, logLevel: 'warning' })
const bundle = out.outputFiles[0].text
if (bundle.toLowerCase().includes('</script')) fail('bundle contains a closing script tag')

// split/join keeps "$" sequences in the inlined data literal
const fill = (html, key, value) => { if (!html.includes(key)) fail(`template has no ${key}`); return html.split(key).join(value) }
let html = readFileSync(at('index.html'), 'utf8')
html = fill(html, '<!--FONTS-->', `<style>${fontFaces}</style>`)
html = fill(html, '__DATA__', pack.replace(/<\//g, '<\\/'))
html = fill(html, '__ROBOT__', b64('assets/soldier.glb'))
html = fill(html, '__MUSIC__', music)
html = fill(html, '__BUNDLE__', bundle)

mkdirSync(at('dist'), { recursive: true })
writeFileSync(at('dist/index.html'), html)
writeFileSync(at('dist/hub.html'), fill(readFileSync(at('hub.html'), 'utf8'), '<!--FONTS-->', `<style>${fontFaces}</style>`))
// Version 1 installed a caching service worker at ./sw.js. This one replaces it, clears its caches and
// unregisters, so anyone who opened the old page gets the new game instead of a cached old one.
writeFileSync(at('dist/sw.js'), `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) await caches.delete(key)
  await self.registration.unregister()
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
})()))
`)
console.log(`dist/index.html ${Math.round(html.length / 1024)} KB, pack ${packPath.replace(root + '/', '')}`)
