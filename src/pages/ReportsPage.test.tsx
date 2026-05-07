import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ReportsPage from './ReportsPage'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
}))

vi.mock('../lib/weightLogs', () => ({
  getLatestWeightsForKittens: vi.fn(),
}))

vi.mock('../lib/sendEmail', () => ({
  sendEmail: vi.fn(),
}))

vi.mock('../lib/settings', () => ({
  getMentorEmail: vi.fn().mockReturnValue('mentor@example.com'),
}))

import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import { getLatestWeightsForKittens } from '../lib/weightLogs'
import { sendEmail } from '../lib/sendEmail'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockFoster = {
  id: 'foster-1',
  type: 'nursing_mom' as const,
  name: 'Luna',
  breed: null,
  apa_number: null,
  age_estimate: null,
  gender: 'female' as const,
  intake_date: '2025-01-01',
  birth_date: '2025-04-01',
  litter_letter: 'B',
  litter_number: 'B-24',
  status: 'active' as const,
  notes: null,
  created_at: '2025-01-01T00:00:00Z',
}

const mockKittenA = {
  id: 'k-a',
  foster_id: 'foster-1',
  name: 'Biscuit',
  placeholder_name: null,
  birth_date: '2025-04-01',
  gender: 'male' as const,
  color_markings: 'orange tabby',
  apa_number: null,
  status: 'active' as const,
  notes: null,
  created_at: '2025-04-01T00:00:00Z',
}

const mockKittenB = {
  ...mockKittenA,
  id: 'k-b',
  name: 'Mochi',
  gender: 'female' as const,
}

const RECENT_AT = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString() // 1 day ago
const STALE_AT = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() // 10 days ago

function renderReports() {
  return render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  )
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('ReportsPage — empty states', () => {
  it('shows no-foster empty state when there is no active foster', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(new Map())
    renderReports()
    await waitFor(() =>
      expect(screen.getByTestId('reports-no-foster')).toBeInTheDocument(),
    )
  })

  it('shows no-kittens empty state when foster has no active kittens', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(new Map())
    renderReports()
    await waitFor(() =>
      expect(screen.getByTestId('reports-no-kittens')).toBeInTheDocument(),
    )
  })
})

describe('ReportsPage — compose step', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenA, mockKittenB])
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(
      new Map([
        ['k-a', { weight: 450, loggedAt: RECENT_AT }],
        ['k-b', { weight: 380, loggedAt: RECENT_AT }],
      ]),
    )
  })

  it('shows the compose section with kitten rows', async () => {
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('kitten-row-k-a')).toBeInTheDocument()
    expect(screen.getByTestId('kitten-row-k-b')).toBeInTheDocument()
  })

  it('shows the kitten name in each row', async () => {
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByText('Biscuit')).toBeInTheDocument()
    expect(screen.getByText('Mochi')).toBeInTheDocument()
  })

  it('shows the latest weight for each kitten', async () => {
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('kitten-row-k-a')).toHaveTextContent('450g')
    expect(screen.getByTestId('kitten-row-k-b')).toHaveTextContent('380g')
  })

  it('shows a stale warning for a kitten with no weight log', async () => {
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(new Map())
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('stale-warning-k-a')).toBeInTheDocument()
  })

  it('shows a stale warning for a kitten with a weight older than 7 days', async () => {
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(
      new Map([['k-a', { weight: 200, loggedAt: STALE_AT }]]),
    )
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('stale-warning-k-a')).toBeInTheDocument()
  })

  it('does not show a stale warning for a kitten with a recent weight', async () => {
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.queryByTestId('stale-warning-k-a')).not.toBeInTheDocument()
  })

  it('shows a note input for each kitten', async () => {
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('note-input-k-a')).toBeInTheDocument()
    expect(screen.getByTestId('note-input-k-b')).toBeInTheDocument()
  })

  it('pre-fills the note input from kitten.notes', async () => {
    const kittenWithNote = { ...mockKittenA, notes: 'Doing well' }
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenWithNote])
    renderReports()
    await waitFor(() => screen.getByTestId('compose-section'))
    expect(screen.getByTestId('note-input-k-a')).toHaveValue('Doing well')
  })

  it('shows the "Preview Email" button', async () => {
    renderReports()
    await waitFor(() =>
      expect(screen.getByTestId('generate-preview-button')).toBeInTheDocument(),
    )
  })
})

describe('ReportsPage — preview step', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenA])
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(
      new Map([['k-a', { weight: 450, loggedAt: RECENT_AT }]]),
    )
    vi.mocked(sendEmail).mockResolvedValue(undefined)
  })

  async function navigateToPreview() {
    const user = userEvent.setup()
    renderReports()
    await waitFor(() => screen.getByTestId('generate-preview-button'))
    await user.click(screen.getByTestId('generate-preview-button'))
    await waitFor(() => screen.getByTestId('preview-section'))
    return user
  }

  it('shows the preview section after tapping "Preview Email"', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('preview-section')).toBeInTheDocument()
  })

  it('shows the mentor email in the "To" field', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('preview-to')).toHaveTextContent('mentor@example.com')
  })

  it('shows the generated subject', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('preview-subject')).toHaveTextContent('Friday Weight Report')
    expect(screen.getByTestId('preview-subject')).toHaveTextContent('Luna')
  })

  it('pre-fills the body textarea with the generated text', async () => {
    await navigateToPreview()
    const textarea = screen.getByTestId('preview-body-textarea') as HTMLTextAreaElement
    expect(textarea.value).toContain('Biscuit')
    expect(textarea.value).toContain('450g')
  })

  it('shows the stale warning banner when kittens have no recent weight', async () => {
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(new Map())
    const user = userEvent.setup()
    renderReports()
    await waitFor(() => screen.getByTestId('generate-preview-button'))
    await user.click(screen.getByTestId('generate-preview-button'))
    await waitFor(() => screen.getByTestId('preview-section'))
    expect(screen.getByTestId('stale-warning-banner')).toBeInTheDocument()
  })

  it('does not show the stale warning banner when all weights are fresh', async () => {
    await navigateToPreview()
    expect(screen.queryByTestId('stale-warning-banner')).not.toBeInTheDocument()
  })

  it('"Back" button returns to compose step', async () => {
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('back-to-compose-button'))
    await waitFor(() => screen.getByTestId('compose-section'))
  })

  it('"Edit" button returns to compose step', async () => {
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('edit-button'))
    await waitFor(() => screen.getByTestId('compose-section'))
  })

  it('calls sendEmail with correct args when "Send" is tapped', async () => {
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-button'))
    await waitFor(() => screen.getByTestId('sent-section'))
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'mentor@example.com',
        type: 'weekly_weight',
        fosterId: 'foster-1',
      }),
    )
  })

  it('shows the sent section after a successful send', async () => {
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-button'))
    await waitFor(() =>
      expect(screen.getByTestId('sent-section')).toBeInTheDocument(),
    )
    expect(screen.getByTestId('sent-status')).toHaveTextContent('Report sent')
  })

  it('shows a send error message when sendEmail throws', async () => {
    vi.mocked(sendEmail).mockRejectedValue(new Error('Network failure'))
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-button'))
    await waitFor(() =>
      expect(screen.getByTestId('send-error')).toBeInTheDocument(),
    )
    expect(screen.getByTestId('send-error')).toHaveTextContent('Network failure')
  })
})

describe('ReportsPage — sent step', () => {
  it('"Done" button reloads and returns to compose', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenA])
    vi.mocked(getLatestWeightsForKittens).mockResolvedValue(
      new Map([['k-a', { weight: 450, loggedAt: RECENT_AT }]]),
    )
    vi.mocked(sendEmail).mockResolvedValue(undefined)

    const user = userEvent.setup()
    renderReports()
    await waitFor(() => screen.getByTestId('generate-preview-button'))
    await user.click(screen.getByTestId('generate-preview-button'))
    await waitFor(() => screen.getByTestId('send-button'))
    await user.click(screen.getByTestId('send-button'))
    await waitFor(() => screen.getByTestId('done-button'))
    await user.click(screen.getByTestId('done-button'))
    await waitFor(() =>
      expect(screen.getByTestId('compose-section')).toBeInTheDocument(),
    )
  })
})
