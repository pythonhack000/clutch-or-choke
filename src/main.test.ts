import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMomentsPack } from './main'
import sampleMomentsJson from '../public/moments.sample.json'

describe('loadMomentsPack', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads /moments.local.json when available', async () => {
    const localData = {
      moments: sampleMomentsJson.moments.slice(0, 5),
      reads: sampleMomentsJson.reads.slice(0, 2),
    }

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(localData),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(false)
    expect(result.moments).toHaveLength(5)
    expect(result.reads).toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledWith('/moments.local.json')
  })

  it('falls back to /moments.sample.json when /moments.local.json fails or does not exist', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.resolve({
          ok: false,
          statusText: 'Not Found',
        })
      }
      if (url === '/moments.sample.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(sampleMomentsJson),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(true)
    expect(result.moments.length).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledWith('/moments.local.json')
    expect(fetchMock).toHaveBeenCalledWith('/moments.sample.json')
  })

  it('falls back to /moments.sample.json when /moments.local.json throws network error', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.reject(new Error('Network error'))
      }
      if (url === '/moments.sample.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(sampleMomentsJson),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(true)
    expect(result.moments.length).toBeGreaterThan(0)
  })
})
