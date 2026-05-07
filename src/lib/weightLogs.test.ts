import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getWeightDelta, isWeightFlagged, getWeightStagnationHours, getForceFeedingTarget4Pct, getEarliestWeightsForKittens, getLatestWeightsForKittens, purgeOldWeightLogs } from './weightLogs'
import type { WeightFeedingLog } from '../types/database'

vi.mock('./supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}))

import { supabase } from './supabase'

beforeEach(() => vi.clearAllMocks())

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeLog(overrides: Partial<WeightFeedingLog> & { logged_at: string; pre_weight_g: number }): WeightFeedingLog {
  return {
    id: 'log-x',
    kitten_id: 'kitten-1',
    post_weight_g: null,
    feeding_type: 'bottle',
    notes: null,
    ...overrides,
  }
}

const T0 = '2025-05-07T12:00:00Z'  // "now"
const T2h = '2025-05-07T10:00:00Z' // 2 hours before T0
const T26h = '2025-05-06T10:00:00Z' // 26 hours before T0
const T40h = '2025-05-05T20:00:00Z' // 40 hours before T0

const log0 = makeLog({ id: 'log-0', logged_at: T0, pre_weight_g: 100 })
const log2h = makeLog({ id: 'log-2h', logged_at: T2h, pre_weight_g: 85 })
const log26h = makeLog({ id: 'log-26h', logged_at: T26h, pre_weight_g: 90 })
const log40h = makeLog({ id: 'log-40h', logged_at: T40h, pre_weight_g: 80 })

// ─── getWeightDelta ───────────────────────────────────────────────────────────

describe('getWeightDelta', () => {
  it('returns null when there is no prior entry', () => {
    // Single entry — nothing to compare to
    expect(getWeightDelta(log0, [log0])).toBeNull()
  })

  it('returns positive delta when weight increased', () => {
    // log0 (100g) vs log2h (85g) → +15
    expect(getWeightDelta(log0, [log0, log2h])).toBe(15)
  })

  it('returns negative delta when weight decreased', () => {
    // log2h (85g) vs log26h (90g) → -5
    expect(getWeightDelta(log2h, [log0, log2h, log26h])).toBe(-5)
  })

  it('returns 0 when weight is unchanged', () => {
    const logSame = makeLog({ id: 'log-same', logged_at: T2h, pre_weight_g: 100 })
    expect(getWeightDelta(log0, [log0, logSame])).toBe(0)
  })

  it('compares to the immediately preceding entry, not the oldest', () => {
    // log0 should compare to log2h (nearest prior), not log26h
    expect(getWeightDelta(log0, [log0, log2h, log26h])).toBe(100 - 85)
  })

  it('handles entries in any order in allLogs', () => {
    // allLogs deliberately out of order
    expect(getWeightDelta(log0, [log26h, log0, log2h])).toBe(100 - 85)
  })
})

// ─── isWeightFlagged ──────────────────────────────────────────────────────────

describe('isWeightFlagged', () => {
  it('returns false when there is no prior entry in 36h window', () => {
    // log0 is the only entry
    expect(isWeightFlagged(log0, [log0])).toBe(false)
  })

  it('returns false when prior entry is older than 36h', () => {
    // log0 (T0) vs log40h (T-40h) — outside the 36h window
    expect(isWeightFlagged(log0, [log0, log40h])).toBe(false)
  })

  it('returns false when weight increased vs nearest prior within 36h', () => {
    // log0 (100g) vs log2h (85g, 2h prior) → 100 > 85 → not flagged
    expect(isWeightFlagged(log0, [log0, log2h])).toBe(false)
  })

  it('returns true when weight decreased vs nearest prior within 36h', () => {
    // log2h (85g) vs log26h (90g, 24h prior) → 85 < 90 → flagged
    expect(isWeightFlagged(log2h, [log0, log2h, log26h])).toBe(true)
  })

  it('returns true when weight is unchanged vs nearest prior within 36h', () => {
    const logSame = makeLog({ id: 'log-same', logged_at: T2h, pre_weight_g: 100 })
    // log0 (100g) vs logSame (100g, 2h prior) → 100 <= 100 → flagged (no gain)
    expect(isWeightFlagged(log0, [log0, logSame])).toBe(true)
  })

  it('uses nearest prior entry within 36h, not the oldest within window', () => {
    // Two entries within 36h of log0: log2h (85g) and log26h (90g)
    // Nearest is log2h (85g). log0 (100g) > 85 → not flagged
    expect(isWeightFlagged(log0, [log0, log2h, log26h])).toBe(false)
  })

  it('includes entries exactly at 36h boundary', () => {
    const logExact36h = makeLog({
      id: 'log-36h',
      logged_at: new Date(new Date(T0).getTime() - 36 * 60 * 60 * 1000).toISOString(),
      pre_weight_g: 110,
    })
    // log0 (100g) vs log36h (110g) → 100 <= 110 → flagged
    expect(isWeightFlagged(log0, [log0, logExact36h])).toBe(true)
  })
})

// ─── getEarliestWeightsForKittens ─────────────────────────────────────────────

describe('getEarliestWeightsForKittens', () => {
  it('returns an empty map immediately when given an empty array', async () => {
    const result = await getEarliestWeightsForKittens([])
    expect(result).toEqual(new Map())
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it('returns the earliest pre_weight_g for each kitten', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          { kitten_id: 'k1', pre_weight_g: 90, logged_at: T2h },  // earlier
          { kitten_id: 'k1', pre_weight_g: 100, logged_at: T0 },  // later — should be ignored
          { kitten_id: 'k2', pre_weight_g: 75, logged_at: T26h },
        ],
        error: null,
      }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getEarliestWeightsForKittens(['k1', 'k2'])

    expect(result.get('k1')).toBe(90)
    expect(result.get('k2')).toBe(75)
  })

  it('queries the correct table with ascending order', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await getEarliestWeightsForKittens(['k1'])

    expect(supabase.from).toHaveBeenCalledWith('weight_feeding_logs')
    expect(mockChain.in).toHaveBeenCalledWith('kitten_id', ['k1'])
    expect(mockChain.order).toHaveBeenCalledWith('logged_at', { ascending: true })
  })

  it('omits kittens that have no logs', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [{ kitten_id: 'k1', pre_weight_g: 90, logged_at: T2h }],
        error: null,
      }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getEarliestWeightsForKittens(['k1', 'k2'])

    expect(result.has('k1')).toBe(true)
    expect(result.has('k2')).toBe(false)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(getEarliestWeightsForKittens(['k1'])).rejects.toThrow('DB error')
  })
})

// ─── getLatestWeightsForKittens ───────────────────────────────────────────────

describe('getLatestWeightsForKittens', () => {
  it('returns an empty map immediately when given an empty array', async () => {
    const result = await getLatestWeightsForKittens([])
    expect(result).toEqual(new Map())
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it('returns the most recent pre_weight_g and logged_at for each kitten', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          { kitten_id: 'k1', pre_weight_g: 100, logged_at: T0 },   // most recent first
          { kitten_id: 'k1', pre_weight_g: 90, logged_at: T2h },   // earlier — should be ignored
          { kitten_id: 'k2', pre_weight_g: 75, logged_at: T26h },
        ],
        error: null,
      }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getLatestWeightsForKittens(['k1', 'k2'])

    expect(result.get('k1')).toEqual({ weight: 100, loggedAt: T0 })
    expect(result.get('k2')).toEqual({ weight: 75, loggedAt: T26h })
  })

  it('queries the correct table with descending order', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await getLatestWeightsForKittens(['k1'])

    expect(supabase.from).toHaveBeenCalledWith('weight_feeding_logs')
    expect(mockChain.in).toHaveBeenCalledWith('kitten_id', ['k1'])
    expect(mockChain.order).toHaveBeenCalledWith('logged_at', { ascending: false })
  })

  it('omits kittens that have no logs', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [{ kitten_id: 'k1', pre_weight_g: 100, logged_at: T0 }],
        error: null,
      }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getLatestWeightsForKittens(['k1', 'k2'])

    expect(result.has('k1')).toBe(true)
    expect(result.has('k2')).toBe(false)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(getLatestWeightsForKittens(['k1'])).rejects.toThrow('DB error')
  })
})

// ─── purgeOldWeightLogs ───────────────────────────────────────────────────────

describe('purgeOldWeightLogs', () => {
  it('is a no-op and does not query Supabase when kittenIds is empty', async () => {
    await purgeOldWeightLogs([], 90)
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it('deletes rows older than the given number of days for the specified kittens', async () => {
    const mockChain = {
      delete: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      lt: vi.fn().mockResolvedValue({ error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await purgeOldWeightLogs(['k1', 'k2'], 90)

    expect(supabase.from).toHaveBeenCalledWith('weight_feeding_logs')
    expect(mockChain.in).toHaveBeenCalledWith('kitten_id', ['k1', 'k2'])
    // cutoff should be approximately 90 days ago — we just verify lt was called
    expect(mockChain.lt).toHaveBeenCalledWith('logged_at', expect.any(String))
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      delete: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      lt: vi.fn().mockResolvedValue({ error: { message: 'Delete failed' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(purgeOldWeightLogs(['k1'], 90)).rejects.toThrow('Delete failed')
  })
})

// ─── getWeightStagnationHours ─────────────────────────────────────────────────

describe('getWeightStagnationHours', () => {
  it('returns null when there is no prior entry', () => {
    expect(getWeightStagnationHours(log0, [log0])).toBeNull()
  })

  it('returns 0 when the latest entry shows a weight gain', () => {
    // log0 (100g) vs log2h (85g) — gain, so stagnation = 0
    expect(getWeightStagnationHours(log0, [log0, log2h])).toBe(0)
  })

  it('returns hours of stagnation when there is no gain', () => {
    // log2h (85g) vs log26h (90g) — no gain
    // stagnation started at log2h itself (1 entry of no-gain)
    // measured from log2h → result should be 0 hours (same log)
    const result = getWeightStagnationHours(log2h, [log0, log2h, log26h])
    expect(typeof result).toBe('number')
    expect(result).toBeGreaterThanOrEqual(0)
  })

  it('returns a positive number of hours when stagnating for > 24h', () => {
    // Create a scenario: log at T0 (100g), prior log at T-26h (110g) — stagnating
    const logStagnant = makeLog({ id: 'stag', logged_at: T0, pre_weight_g: 100 })
    const logOld = makeLog({ id: 'old', logged_at: T26h, pre_weight_g: 110 })
    const result = getWeightStagnationHours(logStagnant, [logStagnant, logOld])
    expect(result).toBeGreaterThanOrEqual(24)
  })
})

// ─── getForceFeedingTarget4Pct ────────────────────────────────────────────────

describe('getForceFeedingTarget4Pct', () => {
  it('returns 4% of weight rounded to nearest gram', () => {
    expect(getForceFeedingTarget4Pct(100)).toBe(4)
    expect(getForceFeedingTarget4Pct(250)).toBe(10)
    expect(getForceFeedingTarget4Pct(125)).toBe(5) // 5.0 exactly
  })

  it('rounds correctly for non-integer results', () => {
    expect(getForceFeedingTarget4Pct(113)).toBe(5) // 4.52 → 5
    expect(getForceFeedingTarget4Pct(87)).toBe(3)  // 3.48 → 3
  })
})
