// Fails when git tracks anything built from the licensed GRID data. Run before every push.
// Allowed: the made-up demo pack (marked "demo": true). Not allowed: raw feeds, extracts, local packs.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const FORBIDDEN = /\.(zst|jsonl|parquet|sqlite|duckdb)$|stl-hackathon-2026-grid-starter|pack\.local|moments\.local/i
const files = execFileSync('git', ['ls-files', '--cached'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const problems = files.filter((f) => FORBIDDEN.test(f))
for (const f of files.filter((f) => f.startsWith('data/') && f.endsWith('.json'))) {
  try { if (JSON.parse(readFileSync(f, 'utf8')).demo !== true) problems.push(`${f} (a pack that is not marked as demo)`) }
  catch (err) { problems.push(`${f} (unreadable: ${err.message})`) }
}
if (problems.length) { console.error('GRID data must not be committed:\n  ' + problems.join('\n  ')); process.exit(1) }
console.log(`data check passed: ${files.length} tracked files, no GRID data`)
