import '@fontsource/big-shoulders-display/500'
import '@fontsource/big-shoulders-display/700'
import '@fontsource/big-shoulders-text/500'
import '@fontsource/big-shoulders-text/700'
import './style.css'
import { isGameKey } from './game/keys'

import {
  cancelProRecordingFlow,
  createFlow,
  isOperatorConfirmActive,
  keyPressFlow,
  setOperatorConfirm,
  setProRun,
  startProRecordingFlow,
  tickFlow,
  type FlowState,
} from './game/flow'
import { parseMomentsFile, type Moment } from './game/moment'
import { proScore } from './game/pro'
import type { Read } from './game/read'
import { MUTE_KEY, OPERATOR_CONFIRM_KEY, PRO_RECORD_SHORTCUT_KEY } from './game/tuning'
import { totalVotes } from './game/vote'
import { prefersReducedMotion, resizeCanvas } from './render/canvas'
import { renderer } from './render/renderer'
import { sfx } from './audio/sfx'
import {
  clearProRun,
  clearTodayScores,
  loadProRun,
  recordMatchResult,
  saveCrewEntry,
  saveProRun,
  subscribeToProRun,
} from './board/storage'
import type { CrewEntry } from './board/crews'
import { registerServiceWorker } from './sw-register'

export interface LoadedMoments {
  readonly moments: Moment[]
  readonly reads: Read[]
  readonly isSamplePack: boolean
}

/**
 * Loads moments from /moments.local.json if available and valid;
 * otherwise falls back to /moments.sample.json.
 */
export async function loadMomentsPack(): Promise<LoadedMoments> {
  try {
    const localRes = await fetch('/moments.local.json')
    if (localRes.ok) {
      const json = await localRes.json()
      const parsed = parseMomentsFile(json)
      if (parsed.moments.length > 0) {
        return {
          moments: parsed.moments,
          reads: parsed.reads,
          isSamplePack: false,
        }
      }
    }
  } catch {
    // Ignore and fallback to sample moments
  }

  const sampleRes = await fetch('/moments.sample.json')
  if (!sampleRes.ok) {
    throw new Error(`Failed to load sample moments: ${sampleRes.statusText}`)
  }
  const json = await sampleRes.json()
  const parsed = parseMomentsFile(json)
  return {
    moments: parsed.moments,
    reads: parsed.reads,
    isSamplePack: true,
  }
}

export function initGame(
  canvas: HTMLCanvasElement,
  loaded: LoadedMoments
): { destroy: () => void } {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Failed to acquire 2D context from canvas')
  }

  let flow: FlowState = createFlow(performance.now())
  let running = true
  let animationFrameId: number | null = null
  let matchRecorded = false
  let lastSavedProRun = flow.proRun
  let lastSavedCrew: CrewEntry | null = null

  // Load existing pro run from storage
  loadProRun()
    .then((savedPro) => {
      if (savedPro) {
        flow = setProRun(flow, savedPro)
        lastSavedProRun = savedPro
      }
    })
    .catch((err) => {
      console.error('Failed to load initial pro run:', err)
    })

  const unsubscribePro = subscribeToProRun((proRun) => {
    flow = setProRun(flow, proRun)
    lastSavedProRun = proRun
  })

  function onKeyDown(event: KeyboardEvent): void {
    // Create AudioContext only after the first key press
    sfx.ensureAudioContext()

    // 1. Operator key shortcut: Ctrl+Shift+R (or Cmd+Shift+R)
    const isOperatorShortcut =
      (event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'r'
    if (isOperatorShortcut) {
      event.preventDefault()
      flow = setOperatorConfirm(flow, true)
      return
    }

    // 2. Pro recording shortcut: Ctrl+Shift+O (or Cmd+Shift+O)
    const isProShortcut =
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      event.key.toLowerCase() === PRO_RECORD_SHORTCUT_KEY
    if (isProShortcut) {
      event.preventDefault()
      const nowMs = performance.now()
      const seed = Math.floor(Math.random() * 0xffffffff)

      if (flow.screen === 'attract') {
        const hadProRun = flow.proRun !== null
        const wasArmed = flow.proClearArmed === true
        flow = startProRecordingFlow(flow, loaded.moments, seed, nowMs)
        if (hadProRun && wasArmed && flow.proRun === null) {
          clearProRun().catch((err) => console.error('Failed to clear pro run:', err))
        }
        return
      }

      if (flow.screen === 'pro_recording') {
        flow = cancelProRecordingFlow(flow, nowMs)
        return
      }
    }

    // 3. If operator confirmation dialog is active, wait for Y or any other key to cancel
    if (isOperatorConfirmActive(flow)) {
      event.preventDefault()
      if (!event.repeat && event.key.toLowerCase() === OPERATOR_CONFIRM_KEY) {
        clearTodayScores().catch((err) => {
          console.error('Failed to clear today scores:', err)
        })
      }
      flow = setOperatorConfirm(flow, false)
      return
    }

    if (!isGameKey(event)) {
      return
    }

    if (event.key.toLowerCase() === MUTE_KEY && flow.screen !== 'pro_recording') {
      sfx.toggleMute()
      return
    }

    if (
      event.key === ' ' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'Tab' ||
      event.key === 'Enter'
    ) {
      event.preventDefault()
    }

    const nowMs = performance.now()
    const seed = Math.floor(Math.random() * 0xffffffff)
    const prevTally = flow.match?.tally
    const prevProRun = flow.proRun

    flow = keyPressFlow(
      flow,
      event.key,
      event.repeat,
      loaded.moments,
      seed,
      nowMs
    )

    // If pro run was just created during recording
    if (flow.proRun && flow.proRun !== prevProRun && flow.proRun !== lastSavedProRun) {
      lastSavedProRun = flow.proRun
      saveProRun(flow.proRun).catch((err) => {
        console.error('Failed to save pro run:', err)
      })
    }

    // If crew name was saved
    if (flow.pendingCrewSave && flow.pendingCrewSave !== lastSavedCrew) {
      lastSavedCrew = flow.pendingCrewSave
      saveCrewEntry(flow.pendingCrewSave, Date.now()).catch((err) => {
        console.error('Failed to save crew entry:', err)
      })
    }

    const nextTally = flow.match?.tally
    if (prevTally && nextTally && totalVotes(nextTally) > totalVotes(prevTally)) {
      sfx.playVote(nowMs)
    }
  }

  window.addEventListener('keydown', onKeyDown)

  function loop(frameTimeMs: DOMHighResTimeStamp): void {
    if (!running) return

    const prevProRun = flow.proRun
    flow = tickFlow(flow, frameTimeMs)

    if (flow.proRun && flow.proRun !== prevProRun && flow.proRun !== lastSavedProRun) {
      lastSavedProRun = flow.proRun
      saveProRun(flow.proRun).catch((err) => {
        console.error('Failed to save pro run:', err)
      })
    }

    if (flow.pendingCrewSave && flow.pendingCrewSave !== lastSavedCrew) {
      lastSavedCrew = flow.pendingCrewSave
      saveCrewEntry(flow.pendingCrewSave, Date.now()).catch((err) => {
        console.error('Failed to save crew entry:', err)
      })
    }

    sfx.update(flow.match, frameTimeMs)

    if (flow.screen === 'attract') {
      matchRecorded = false
    } else if (flow.match && flow.match.phase === 'final' && !matchRecorded) {
      matchRecorded = true
      const proScoreVal = flow.proRun ? proScore(flow.proRun, flow.match) : undefined
      recordMatchResult({
        winner: flow.match.winner ?? 'draw',
        score: flow.match.score,
        bestStreak: flow.match.bestStreak,
        proScore: proScoreVal,
      }).catch((err) => {
        console.error('Failed to record match result:', err)
      })
    }

    const viewport = resizeCanvas(canvas, ctx!)
    const reducedMotion = prefersReducedMotion()

    renderer.render(ctx!, viewport.width, viewport.height, viewport.u, {
      state: flow.match,
      proRecording: flow.proRecording,
      proRun: flow.proRun,
      crewEntry: flow.crewEntry,
      reads: loaded.reads,
      isAttract: flow.screen === 'attract',
      isSamplePack: loaded.isSamplePack,
      reducedMotion,
      operatorConfirm: isOperatorConfirmActive(flow),
    })

    animationFrameId = requestAnimationFrame(loop)
  }

  animationFrameId = requestAnimationFrame(loop)

  return {
    destroy: () => {
      running = false
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }
      window.removeEventListener('keydown', onKeyDown)
      unsubscribePro()
      sfx.reset()
    },
  }
}

async function bootstrap(): Promise<void> {
  registerServiceWorker()

  const canvas = document.querySelector<HTMLCanvasElement>('#game')
  if (!canvas) {
    throw new Error('Missing #game canvas')
  }

  const loaded = await loadMomentsPack()
  initGame(canvas, loaded)
}

if (typeof document !== 'undefined') {
  bootstrap().catch((err) => {
    console.error('Failed to initialize Clutch or Choke:', err)
  })
}
