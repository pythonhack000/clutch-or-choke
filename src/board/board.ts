import '@fontsource/big-shoulders-display/500'
import '@fontsource/big-shoulders-display/700'
import '@fontsource/big-shoulders-text/500'
import '@fontsource/big-shoulders-text/700'
import './board.css'

import { getDayKey, type DayScores } from './scores'
import { loadDayScores, loadProRun, subscribeToProRun, subscribeToScores } from './storage'
import { registerServiceWorker } from '../sw-register'
import type { ProRun } from '../game/pro'

export interface BoardElements {
  leftScore: HTMLElement
  rightScore: HTMLElement
  bestStreak: HTMLElement
  dayLabel: HTMLElement
  proBanner?: HTMLElement | null
  proTitle?: HTMLElement | null
  proCount?: HTMLElement | null
}

export function queryBoardElements(): BoardElements | null {
  const leftScore = document.querySelector<HTMLElement>('#left-score')
  const rightScore = document.querySelector<HTMLElement>('#right-score')
  const bestStreak = document.querySelector<HTMLElement>('#best-streak')
  const dayLabel = document.querySelector<HTMLElement>('#day-label')
  const proBanner = document.querySelector<HTMLElement>('#pro-banner')
  const proTitle = document.querySelector<HTMLElement>('#pro-title')
  const proCount = document.querySelector<HTMLElement>('#pro-count')

  if (!leftScore || !rightScore || !bestStreak || !dayLabel) {
    return null
  }

  return { leftScore, rightScore, bestStreak, dayLabel, proBanner, proTitle, proCount }
}

export function renderBoard(
  scores: DayScores,
  elements: BoardElements,
  proRun: ProRun | null = null
): void {
  elements.leftScore.textContent = String(scores.leftWins)
  elements.rightScore.textContent = String(scores.rightWins)
  elements.bestStreak.textContent = String(scores.bestStreak)
  elements.dayLabel.textContent = scores.dayKey

  if (elements.proBanner && elements.proTitle && elements.proCount) {
    if (proRun) {
      elements.proBanner.style.display = 'flex'
      elements.proTitle.textContent = `Play the pro: ${proRun.name}`
      elements.proCount.textContent = `Sides that beat the pro: ${scores.sidesBeatPro ?? 0} of ${scores.totalProSides ?? 0}`
    } else {
      elements.proBanner.style.display = 'none'
    }
  }
}

export async function initBoard(): Promise<{ destroy: () => void }> {
  const elements = queryBoardElements()
  if (!elements) {
    throw new Error('Board DOM elements not found')
  }

  let currentDayKey = getDayKey(new Date())
  let currentScores = await loadDayScores(currentDayKey)
  let currentProRun = await loadProRun()
  renderBoard(currentScores, elements, currentProRun)

  const unsubscribeScores = subscribeToScores((updatedScores) => {
    if (updatedScores.dayKey === currentDayKey) {
      currentScores = updatedScores
      renderBoard(currentScores, elements, currentProRun)
    }
  })

  const unsubscribePro = subscribeToProRun((proRun) => {
    currentProRun = proRun
    renderBoard(currentScores, elements, currentProRun)
  })

  // Periodically check for midnight day rollover (every 30 seconds)
  const intervalId = window.setInterval(async () => {
    const nowDayKey = getDayKey(new Date())
    if (nowDayKey !== currentDayKey) {
      currentDayKey = nowDayKey
      currentScores = await loadDayScores(currentDayKey)
      renderBoard(currentScores, elements, currentProRun)
    }
  }, 30000)

  return {
    destroy: () => {
      unsubscribeScores()
      unsubscribePro()
      window.clearInterval(intervalId)
    },
  }
}

if (typeof document !== 'undefined') {
  registerServiceWorker()
  document.addEventListener('DOMContentLoaded', () => {
    initBoard().catch((err) => {
      console.error('Failed to initialize leaderboard:', err)
    })
  })
}
