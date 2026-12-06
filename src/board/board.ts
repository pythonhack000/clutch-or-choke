import '@fontsource/big-shoulders-display/500'
import '@fontsource/big-shoulders-display/700'
import '@fontsource/big-shoulders-text/500'
import '@fontsource/big-shoulders-text/700'
import './board.css'

import { getDayKey, type DayScores } from './scores'
import { loadDayScores, subscribeToScores } from './storage'
import { registerServiceWorker } from '../sw-register'

export interface BoardElements {
  leftScore: HTMLElement
  rightScore: HTMLElement
  bestStreak: HTMLElement
  dayLabel: HTMLElement
}

export function queryBoardElements(): BoardElements | null {
  const leftScore = document.querySelector<HTMLElement>('#left-score')
  const rightScore = document.querySelector<HTMLElement>('#right-score')
  const bestStreak = document.querySelector<HTMLElement>('#best-streak')
  const dayLabel = document.querySelector<HTMLElement>('#day-label')

  if (!leftScore || !rightScore || !bestStreak || !dayLabel) {
    return null
  }

  return { leftScore, rightScore, bestStreak, dayLabel }
}

export function renderBoard(scores: DayScores, elements: BoardElements): void {
  elements.leftScore.textContent = String(scores.leftWins)
  elements.rightScore.textContent = String(scores.rightWins)
  elements.bestStreak.textContent = String(scores.bestStreak)
  elements.dayLabel.textContent = scores.dayKey
}

export async function initBoard(): Promise<{ destroy: () => void }> {
  const elements = queryBoardElements()
  if (!elements) {
    throw new Error('Board DOM elements not found')
  }

  let currentDayKey = getDayKey(new Date())
  let currentScores = await loadDayScores(currentDayKey)
  renderBoard(currentScores, elements)

  const unsubscribe = subscribeToScores((updatedScores) => {
    if (updatedScores.dayKey === currentDayKey) {
      currentScores = updatedScores
      renderBoard(currentScores, elements)
    }
  })

  // Periodically check for midnight day rollover (every 30 seconds)
  const intervalId = window.setInterval(async () => {
    const nowDayKey = getDayKey(new Date())
    if (nowDayKey !== currentDayKey) {
      currentDayKey = nowDayKey
      currentScores = await loadDayScores(currentDayKey)
      renderBoard(currentScores, elements)
    }
  }, 30000)

  return {
    destroy: () => {
      unsubscribe()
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
