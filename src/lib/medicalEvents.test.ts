import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  calculateMilestones,
  calculateMomMilestones,
  getMilestoneStatus,
  getMedicalEventsForAnimal,
  getMedicalEventsForAnimals,
  markMilestoneComplete,
  getMarketingMaterialsDueDate,
  isMarketingMaterialsSubmitted,
  markMarketingMaterialsSubmitted,
} from './medicalEvents'
import type { MedicalEvent } from '../types/database'

vi.mock('./supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}))

import { supabase } from './supabase'

beforeEach(() => vi.clearAllMocks())

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const BIRTH_DATE = '2025-05-01'
const TODAY = '2025-05-07'   // 6 days after birth

function makeEvent(overrides: Partial<MedicalEvent> = {}): MedicalEvent {
  return {
    id: 'evt-1',
    animal_id: 'kitten-1',
    animal_type: 'kitten',
    event_type: 'fvrcp',
    due_date: BIRTH_DATE,
    completed_date: null,
    notes: null,
    ...overrides,
  }
}

// ─── calculateMilestones ──────────────────────────────────────────────────────

describe('calculateMilestones', () => {
  it('returns 6 milestones', () => {
    expect(calculateMilestones(BIRTH_DATE)).toHaveLength(6)
  })

  it('first milestone is FVRCP at birth date (week 0)', () => {
    const [first] = calculateMilestones(BIRTH_DATE)
    expect(first.eventType).toBe('fvrcp')
    expect(first.dueDate).toBe(BIRTH_DATE)
    expect(first.weekNumber).toBe(0)
    expect(first.key).toBe('fvrcp-0')
  })

  it('dewormer milestone is 14 days after birth', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    const dewormer = milestones.find((m) => m.key === 'dewormer-2')!
    expect(dewormer.dueDate).toBe('2025-05-15')
    expect(dewormer.weekNumber).toBe(2)
  })

  it('4-week wellness check is 28 days after birth', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    const wellness4 = milestones.find((m) => m.key === 'wellness-4')!
    expect(wellness4.dueDate).toBe('2025-05-29')
    expect(wellness4.eventType).toBe('wellness_exam')
  })

  it('6-week exam is 42 days after birth', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    const wellness6 = milestones.find((m) => m.key === 'wellness-6')!
    expect(wellness6.dueDate).toBe('2025-06-12')
    expect(wellness6.eventType).toBe('wellness_exam')
  })

  it('graduation milestone is 56 days after birth', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    const graduation = milestones.find((m) => m.key === 'other-8')!
    expect(graduation.dueDate).toBe('2025-06-26')
    expect(graduation.weekNumber).toBe(8)
  })

  it('rabies milestone is 84 days after birth', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    const rabies = milestones.find((m) => m.key === 'rabies-12')!
    expect(rabies.dueDate).toBe('2025-07-24')
    expect(rabies.weekNumber).toBe(12)
  })

  it('all milestones have non-empty labels and descriptions', () => {
    calculateMilestones(BIRTH_DATE).forEach((m) => {
      expect(m.label.length).toBeGreaterThan(0)
      expect(m.description.length).toBeGreaterThan(0)
    })
  })

  it('milestones are ordered by dueDate ascending', () => {
    const milestones = calculateMilestones(BIRTH_DATE)
    for (let i = 1; i < milestones.length; i++) {
      expect(milestones[i].dueDate >= milestones[i - 1].dueDate).toBe(true)
    }
  })
})

// ─── getMilestoneStatus ───────────────────────────────────────────────────────

describe('getMilestoneStatus', () => {
  const [fvrcpMilestone] = calculateMilestones(BIRTH_DATE)   // dueDate = '2025-05-01'
  const [, dewormerMilestone] = calculateMilestones(BIRTH_DATE) // dueDate = '2025-05-15'

  it('returns "complete" when a matching completed event exists', () => {
    const events = [makeEvent({ event_type: 'fvrcp', due_date: BIRTH_DATE, completed_date: '2025-05-01' })]
    expect(getMilestoneStatus(fvrcpMilestone, events, TODAY)).toBe('complete')
  })

  it('returns "overdue" when past due and no completed event', () => {
    // fvrcp was due 2025-05-01, today is 2025-05-07 → 6 days overdue
    expect(getMilestoneStatus(fvrcpMilestone, [], TODAY)).toBe('overdue')
  })

  it('returns "due-soon" when due within 7 days and not complete', () => {
    // dewormer due 2025-05-15, today is 2025-05-10 → 5 days away
    expect(getMilestoneStatus(dewormerMilestone, [], '2025-05-10')).toBe('due-soon')
  })

  it('returns "due-soon" when due exactly today', () => {
    expect(getMilestoneStatus(fvrcpMilestone, [], BIRTH_DATE)).toBe('due-soon')
  })

  it('returns "upcoming" when more than 7 days away', () => {
    // dewormer due 2025-05-15, today is 2025-05-01 → 14 days away
    expect(getMilestoneStatus(dewormerMilestone, [], BIRTH_DATE)).toBe('upcoming')
  })

  it('ignores events with null completed_date when checking completion', () => {
    const events = [makeEvent({ event_type: 'fvrcp', due_date: BIRTH_DATE, completed_date: null })]
    expect(getMilestoneStatus(fvrcpMilestone, events, TODAY)).toBe('overdue')
  })

  it('ignores events that match type but have a different due_date', () => {
    const events = [makeEvent({ event_type: 'fvrcp', due_date: '2099-01-01', completed_date: '2099-01-01' })]
    expect(getMilestoneStatus(fvrcpMilestone, events, TODAY)).toBe('overdue')
  })
})

// ─── getMedicalEventsForAnimal ────────────────────────────────────────────────

describe('getMedicalEventsForAnimal', () => {
  const mockEvent = makeEvent({ completed_date: '2025-05-01' })

  it('queries the medical_events table and returns events', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [mockEvent], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getMedicalEventsForAnimal('kitten-1', 'kitten')

    expect(supabase.from).toHaveBeenCalledWith('medical_events')
    expect(mockChain.eq).toHaveBeenCalledWith('animal_id', 'kitten-1')
    expect(mockChain.eq).toHaveBeenCalledWith('animal_type', 'kitten')
    expect(mockChain.order).toHaveBeenCalledWith('due_date', { ascending: true })
    expect(result).toEqual([mockEvent])
  })

  it('returns empty array when no events exist', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getMedicalEventsForAnimal('kitten-1', 'kitten')
    expect(result).toEqual([])
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(getMedicalEventsForAnimal('kitten-1', 'kitten')).rejects.toThrow('DB error')
  })
})

// ─── getMedicalEventsForAnimals ───────────────────────────────────────────────

describe('getMedicalEventsForAnimals', () => {
  it('returns an empty map immediately when given an empty array', async () => {
    const result = await getMedicalEventsForAnimals([], 'kitten')
    expect(result).toEqual(new Map())
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it('queries the correct table with .in() and animal_type filter', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await getMedicalEventsForAnimals(['k1', 'k2'], 'kitten')

    expect(supabase.from).toHaveBeenCalledWith('medical_events')
    expect(mockChain.in).toHaveBeenCalledWith('animal_id', ['k1', 'k2'])
    expect(mockChain.eq).toHaveBeenCalledWith('animal_type', 'kitten')
    expect(mockChain.order).toHaveBeenCalledWith('due_date', { ascending: true })
  })

  it('groups events by animal_id', async () => {
    const evt1 = makeEvent({ animal_id: 'k1', event_type: 'fvrcp' })
    const evt2 = makeEvent({ id: 'evt-2', animal_id: 'k2', event_type: 'dewormer' })
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [evt1, evt2], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getMedicalEventsForAnimals(['k1', 'k2'], 'kitten')

    expect(result.get('k1')).toEqual([evt1])
    expect(result.get('k2')).toEqual([evt2])
  })

  it('returns an empty array for animals with no events', async () => {
    const evt1 = makeEvent({ animal_id: 'k1', event_type: 'fvrcp' })
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [evt1], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getMedicalEventsForAnimals(['k1', 'k2'], 'kitten')

    expect(result.get('k1')).toEqual([evt1])
    expect(result.get('k2')).toEqual([])
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(getMedicalEventsForAnimals(['k1'], 'kitten')).rejects.toThrow('DB error')
  })
})

// ─── markMilestoneComplete ────────────────────────────────────────────────────

describe('markMilestoneComplete', () => {
  const mockResult = makeEvent({ completed_date: '2025-05-07' })

  it('inserts into the medical_events table and returns the new row', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockResult, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await markMilestoneComplete('kitten-1', 'kitten', 'fvrcp', BIRTH_DATE)

    expect(supabase.from).toHaveBeenCalledWith('medical_events')
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        animal_id: 'kitten-1',
        animal_type: 'kitten',
        event_type: 'fvrcp',
        due_date: BIRTH_DATE,
        completed_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    )
    expect(result).toEqual(mockResult)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: { message: 'Insert failed' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(
      markMilestoneComplete('kitten-1', 'kitten', 'fvrcp', BIRTH_DATE),
    ).rejects.toThrow('Insert failed')
  })
})

// ─── getMarketingMaterialsDueDate ─────────────────────────────────────────────

describe('getMarketingMaterialsDueDate', () => {
  it('returns a date 42 days (6 weeks) after the birth date', () => {
    expect(getMarketingMaterialsDueDate('2025-05-01')).toBe('2025-06-12')
  })

  it('returns the birth date + 42 days for a known anchor', () => {
    expect(getMarketingMaterialsDueDate('2025-01-01')).toBe('2025-02-12')
  })
})

// ─── isMarketingMaterialsSubmitted ───────────────────────────────────────────

describe('isMarketingMaterialsSubmitted', () => {
  it('returns false when no completed marketing_materials event exists', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await isMarketingMaterialsSubmitted('foster-1')
    expect(result).toBe(false)
  })

  it('returns true when a completed marketing_materials event exists', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [{ id: 'evt-1' }], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await isMarketingMaterialsSubmitted('foster-1')
    expect(result).toBe(true)
  })

  it('queries with correct filters', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await isMarketingMaterialsSubmitted('foster-1')

    expect(supabase.from).toHaveBeenCalledWith('medical_events')
    expect(mockChain.eq).toHaveBeenCalledWith('animal_id', 'foster-1')
    expect(mockChain.eq).toHaveBeenCalledWith('animal_type', 'foster')
    expect(mockChain.eq).toHaveBeenCalledWith('event_type', 'marketing_materials')
    expect(mockChain.not).toHaveBeenCalledWith('completed_date', 'is', null)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(isMarketingMaterialsSubmitted('foster-1')).rejects.toThrow('DB error')
  })
})

// ─── calculateMomMilestones ───────────────────────────────────────────────────

describe('calculateMomMilestones', () => {
  it('returns one milestone: spay/neuter at 8 weeks (56 days)', () => {
    const milestones = calculateMomMilestones('2025-05-01')
    expect(milestones).toHaveLength(1)
    expect(milestones[0].key).toBe('spay-neuter-8')
    expect(milestones[0].eventType).toBe('spay_neuter')
  })

  it('computes due date as birth date + 56 days', () => {
    const milestones = calculateMomMilestones('2025-05-01')
    expect(milestones[0].dueDate).toBe('2025-06-26')
  })

  it('due date is correct for a different birth date', () => {
    const milestones = calculateMomMilestones('2025-01-01')
    expect(milestones[0].dueDate).toBe('2025-02-26')
  })
})

// ─── markMarketingMaterialsSubmitted ─────────────────────────────────────────

describe('markMarketingMaterialsSubmitted', () => {
  const mockResult = makeEvent({
    animal_id: 'foster-1',
    animal_type: 'foster',
    event_type: 'marketing_materials' as any,
    due_date: '2025-06-12',
    completed_date: '2025-05-07',
  })

  it('inserts into medical_events with correct fields and returns the new row', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockResult, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await markMarketingMaterialsSubmitted('foster-1', '2025-06-12')

    expect(supabase.from).toHaveBeenCalledWith('medical_events')
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        animal_id: 'foster-1',
        animal_type: 'foster',
        event_type: 'marketing_materials',
        due_date: '2025-06-12',
        completed_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      }),
    )
    expect(result).toEqual(mockResult)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: { message: 'Insert failed' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(
      markMarketingMaterialsSubmitted('foster-1', '2025-06-12'),
    ).rejects.toThrow('Insert failed')
  })
})
