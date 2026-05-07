import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createEmailLog, getEmailLogsForFoster } from './emailLogs'
import type { EmailLog } from '../types/database'

vi.mock('./supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}))

import { supabase } from './supabase'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockLog: EmailLog = {
  id: 'log-1',
  foster_id: 'foster-1',
  type: 'birth_alert',
  sent_at: '2025-05-07T12:00:00Z',
  subject: 'Luna gave birth!',
  body: '<p>Your foster Luna has given birth.</p>',
}

beforeEach(() => vi.clearAllMocks())

// ─── createEmailLog ───────────────────────────────────────────────────────────

describe('createEmailLog', () => {
  it('calls the correct table and returns the inserted log', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockLog, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await createEmailLog({
      foster_id: 'foster-1',
      type: 'birth_alert',
      subject: 'Luna gave birth!',
      body: '<p>Your foster Luna has given birth.</p>',
    })

    expect(supabase.from).toHaveBeenCalledWith('email_logs')
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        foster_id: 'foster-1',
        type: 'birth_alert',
        subject: 'Luna gave birth!',
        sent_at: expect.any(String),
      }),
    )
    expect(result).toEqual(mockLog)
  })

  it('includes sent_at timestamp in the insert payload', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockLog, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await createEmailLog({
      foster_id: 'foster-1',
      type: 'birth_alert',
      subject: 'Test',
      body: '<p>Test</p>',
    })

    const insertArg = mockChain.insert.mock.calls[0][0]
    expect(insertArg.sent_at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB write error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(
      createEmailLog({
        foster_id: 'foster-1',
        type: 'birth_alert',
        subject: 'Test',
        body: '<p>Test</p>',
      }),
    ).rejects.toThrow('DB write error')
  })
})

// ─── getEmailLogsForFoster ────────────────────────────────────────────────────

describe('getEmailLogsForFoster', () => {
  it('returns email logs for a foster, ordered newest first', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [mockLog], error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getEmailLogsForFoster('foster-1')

    expect(supabase.from).toHaveBeenCalledWith('email_logs')
    expect(mockChain.eq).toHaveBeenCalledWith('foster_id', 'foster-1')
    expect(mockChain.order).toHaveBeenCalledWith('sent_at', { ascending: false })
    expect(result).toEqual([mockLog])
  })

  it('returns an empty array when no logs exist', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: null }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    const result = await getEmailLogsForFoster('foster-1')
    expect(result).toEqual([])
  })

  it('throws when Supabase returns an error', async () => {
    const mockChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB read error' } }),
    }
    vi.mocked(supabase.from).mockReturnValue(mockChain as any)

    await expect(getEmailLogsForFoster('foster-1')).rejects.toThrow('DB read error')
  })
})
