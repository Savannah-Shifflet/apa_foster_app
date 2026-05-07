import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateFosterNotes } from './fosters'

vi.mock('./supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from './supabase'

beforeEach(() => vi.clearAllMocks())

describe('updateFosterNotes', () => {
  it('updates notes for the given foster and returns the updated row', async () => {
    const updatedFoster = { id: 'f1', notes: 'Doing well' }
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: updatedFoster, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await updateFosterNotes('f1', 'Doing well')

    expect(supabase.from).toHaveBeenCalledWith('fosters')
    expect(mockChain.update).toHaveBeenCalledWith({ notes: 'Doing well' })
    expect(mockChain.eq).toHaveBeenCalledWith('id', 'f1')
    expect(result).toEqual(updatedFoster)
  })

  it('trims whitespace-only notes to null', async () => {
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'f1', notes: null }, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await updateFosterNotes('f1', '   ')
    expect(mockChain.update).toHaveBeenCalledWith({ notes: null })
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(updateFosterNotes('f1', 'test')).rejects.toThrow('DB error')
  })
})
