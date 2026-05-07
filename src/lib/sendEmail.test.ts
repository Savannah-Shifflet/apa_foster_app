import { describe, it, expect, vi, beforeEach } from 'vitest'
import { sendEmail } from './sendEmail'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('./emailLogs', () => ({
  createEmailLog: vi.fn(),
}))

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

import { createEmailLog } from './emailLogs'

beforeEach(() => vi.clearAllMocks())

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const input = {
  to: 'mentor@apa.org',
  subject: 'Luna gave birth!',
  html: '<p>Your foster Luna has given birth.</p>',
  type: 'birth_alert' as const,
  fosterId: 'foster-1',
}

function okResponse(body: unknown = { success: true, id: 'msg-abc' }) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  }
}

function errorResponse(status: number, body: unknown = { error: 'Something went wrong' }) {
  return {
    ok: false,
    status,
    json: async () => body,
  }
}

// ─── sendEmail ────────────────────────────────────────────────────────────────

describe('sendEmail', () => {
  it('POSTs to /api/send-email with correct headers and body', async () => {
    mockFetch.mockResolvedValueOnce(okResponse())
    vi.mocked(createEmailLog).mockResolvedValueOnce({} as any)

    await sendEmail(input)

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/send-email',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: input.to, subject: input.subject, html: input.html }),
      }),
    )
  })

  it('calls createEmailLog with correct args after a successful send', async () => {
    mockFetch.mockResolvedValueOnce(okResponse())
    vi.mocked(createEmailLog).mockResolvedValueOnce({} as any)

    await sendEmail(input)

    expect(createEmailLog).toHaveBeenCalledWith({
      foster_id: 'foster-1',
      type: 'birth_alert',
      subject: 'Luna gave birth!',
      body: '<p>Your foster Luna has given birth.</p>',
    })
  })

  it('throws with the API error message when response is not ok', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(500, { error: 'Resend quota exceeded' }))

    await expect(sendEmail(input)).rejects.toThrow('Resend quota exceeded')
  })

  it('throws a fallback message when the error body cannot be parsed', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => { throw new Error('bad JSON') },
    })

    await expect(sendEmail(input)).rejects.toThrow('Email send failed (503)')
  })

  it('does NOT call createEmailLog when the send fails', async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(400, { error: 'Bad request' }))

    await expect(sendEmail(input)).rejects.toThrow()
    expect(createEmailLog).not.toHaveBeenCalled()
  })

  it('does NOT call createEmailLog when fetch itself throws (network error)', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network error'))

    await expect(sendEmail(input)).rejects.toThrow('Network error')
    expect(createEmailLog).not.toHaveBeenCalled()
  })

  it('throws if createEmailLog fails after a successful send', async () => {
    mockFetch.mockResolvedValueOnce(okResponse())
    vi.mocked(createEmailLog).mockRejectedValueOnce(new Error('Supabase write failed'))

    await expect(sendEmail(input)).rejects.toThrow('Supabase write failed')
  })
})
