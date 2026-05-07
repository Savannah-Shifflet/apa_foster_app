import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateKittenNotes } from './kittens'

vi.mock('./supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from './supabase'

beforeEach(() => vi.clearAllMocks())

describe('updateKittenNotes', () => {
  it('updates notes for the given kitten and returns the updated row', async () => {
    const updatedKitten = { id: 'k1', notes: 'Very hungry' }
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: updatedKitten, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await updateKittenNotes('k1', 'Very hungry')

    expect(supabase.from).toHaveBeenCalledWith('kittens')
    expect(mockChain.update).toHaveBeenCalledWith({ notes: 'Very hungry' })
    expect(mockChain.eq).toHaveBeenCalledWith('id', 'k1')
    expect(result).toEqual(updatedKitten)
  })

  it('trims whitespace-only notes to null', async () => {
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'k1', notes: null }, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await updateKittenNotes('k1', '   ')
    expect(mockChain.update).toHaveBeenCalledWith({ notes: null })
  })

  it('passes null through when notes is null', async () => {
    const mockChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'k1', notes: null }, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await updateKittenNotes('k1', null)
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

    await expect(updateKittenNotes('k1', 'test')).rejects.toThrow('DB error')
  })
})
