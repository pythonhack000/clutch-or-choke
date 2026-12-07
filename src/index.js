// One page, three screens: the game, the second-screen board (?board), the phone card (?card=...).
import { startGame } from './game.js'
import { setMusic } from './audio.js'
import { startBoard, startCard } from './screens.js'

const q = new URLSearchParams(location.search)
if (q.has('board')) startBoard()
else if (q.has('card')) startCard(q.get('card'))
else {
  const pack = JSON.parse(document.getElementById('data').textContent)
  setMusic(JSON.parse(document.getElementById('music').textContent))
  startGame(pack, document.getElementById('robot').textContent).catch((err) => {
    console.error(err)
    document.body.insertAdjacentHTML('beforeend', '<div class="fatal">THE GAME COULD NOT START. RELOAD THE PAGE.</div>')
  })
}
