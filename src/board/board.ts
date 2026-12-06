import '@fontsource/big-shoulders-display/500'
import '@fontsource/big-shoulders-display/700'
import '@fontsource/big-shoulders-text/500'
import '@fontsource/big-shoulders-text/700'
import './board.css'

import { getDayKey, type DayScores } from './scores'
import {
  loadDayScores,
  loadProRun,
  loadTopCrews,
  subscribeToCrews,
  subscribeToProRun,
  subscribeToScores,
} from './storage'
import { topCrewsToday, type CrewEntry } from './crews'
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
  crewsSection?: HTMLElement | null
  crewsList?: HTMLElement | null
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function queryBoardElements(): BoardElements | null {
  const leftScore = document.querySelector<HTMLElement>('#left-score')
  const rightScore = document.querySelector<HTMLElement>('#right-score')
  const bestStreak = document.querySelector<HTMLElement>('#best-streak')
  const dayLabel = document.querySelector<HTMLElement>('#day-label')
  const proBanner = document.querySelector<HTMLElement>('#pro-banner')
  const proTitle = document.querySelector<HTMLElement>('#pro-title')
  const proCount = document.querySelector<HTMLElement>('#pro-count')
  const crewsSection = document.querySelector<HTMLElement>('#crews-section')
  const crewsList = document.querySelector<HTMLElement>('#crews-list')

  if (!leftScore || !rightScore || !bestStreak || !dayLabel) {
    return null
  }

  return {
    leftScore,
    rightScore,
    bestStreak,
    dayLabel,
    proBanner,
    proTitle,
    proCount,
    crewsSection,
    crewsList,
  }
}

export function renderBoard(
  scores: DayScores,
  elements: BoardElements,
  proRun: ProRun | null = null,
  crews: readonly CrewEntry[] = []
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

  if (elements.crewsSection && elements.crewsList) {
    if (crews && crews.length > 0) {
      elements.crewsSection.style.display = 'block'
      elements.crewsList.innerHTML = crews
        .slice(0, 5)
        .map((crew, index) => {
          const sideClass = crew.side === 'left' ? 'crew-name-left' : 'crew-name-right'
          const beatProHtml = crew.beatPro
            ? '<span class="crew-beat-pro">beat the pro</span>'
            : ''
          return `<li class="crew-item"><span class="crew-rank">${index + 1}.</span><span class="crew-name ${sideClass}">${escapeHtml(crew.name)}</span><span class="crew-score">${crew.correct} of 5</span>${beatProHtml}</li>`
        })
        .join('')
    } else {
      elements.crewsSection.style.display = 'none'
      elements.crewsList.innerHTML = ''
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
  let currentCrews = await loadTopCrews(currentDayKey)
  renderBoard(currentScores, elements, currentProRun, currentCrews)

  const unsubscribeScores = subscribeToScores((updatedScores) => {
    if (updatedScores.dayKey === currentDayKey) {
      currentScores = updatedScores
      renderBoard(currentScores, elements, currentProRun, currentCrews)
    }
  })

  const unsubscribePro = subscribeToProRun((proRun) => {
    currentProRun = proRun
    renderBoard(currentScores, elements, currentProRun, currentCrews)
  })

  const unsubscribeCrews = subscribeToCrews((updatedCrews) => {
    currentCrews = topCrewsToday(updatedCrews, currentDayKey)
    renderBoard(currentScores, elements, currentProRun, currentCrews)
  })

  // Periodically check for midnight day rollover (every 30 seconds)
  const intervalId = window.setInterval(async () => {
    const nowDayKey = getDayKey(new Date())
    if (nowDayKey !== currentDayKey) {
      currentDayKey = nowDayKey
      currentScores = await loadDayScores(currentDayKey)
      currentCrews = await loadTopCrews(currentDayKey)
      renderBoard(currentScores, elements, currentProRun, currentCrews)
    }
  }, 30000)

  return {
    destroy: () => {
      unsubscribeScores()
      unsubscribePro()
      unsubscribeCrews()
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
