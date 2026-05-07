import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import LogFeedingModal from './LogFeedingModal'
import type { Kitten, WeightFeedingLog } from '../types/database'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/weightLogs', () => ({
  createWeightLog: vi.fn(),
}))

import { createWeightLog } from '../lib/weightLogs'

afterEach(() => vi.clearAllMocks())

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const baseKitten: Kitten = {
  id: 'kitten-1',
  foster_id: 'foster-1',
  placeholder_name: 'Kitten 1',
  name: null,
  apa_number: null,
  gender: 'female',
  color_markings: null,
  birth_date: null,
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

const mockLog: WeightFeedingLog = {
  id: 'log-1',
  kitten_id: 'kitten-1',
  logged_at: '2025-05-07T14:30:00Z',
  pre_weight_g: 85,
  post_weight_g: null,
  feeding_type: 'bottle',
  notes: null,
}

const mockOnSaved = vi.fn()
const mockOnClose = vi.fn()

function renderModal(overrides?: Partial<Kitten>) {
  return render(
    <LogFeedingModal
      kitten={overrides ? { ...baseKitten, ...overrides } : baseKitten}
      onSaved={mockOnSaved}
      onClose={mockOnClose}
    />,
  )
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('LogFeedingModal — rendering', () => {
  it('shows kitten display name in subtitle', () => {
    renderModal()
    expect(screen.getByText('Kitten 1')).toBeInTheDocument()
  })

  it('uses assigned name when kitten has one', () => {
    renderModal({ name: 'Biscuit' })
    expect(screen.getByText('Biscuit')).toBeInTheDocument()
  })

  it('timestamp input defaults to today', () => {
    renderModal()
    const input = screen.getByTestId('log-feeding-time') as HTMLInputElement
    const today = new Date().toISOString().slice(0, 10) // "YYYY-MM-DD"
    expect(input.value).toContain(today)
  })

  it('shows all standard fields by default (bottle type)', () => {
    renderModal()
    expect(screen.getByTestId('log-feeding-time')).toBeInTheDocument()
    expect(screen.getByTestId('log-feeding-type')).toBeInTheDocument()
    expect(screen.getByTestId('log-pre-weight')).toBeInTheDocument()
    expect(screen.getByTestId('log-post-weight')).toBeInTheDocument()
    expect(screen.getByTestId('log-notes')).toBeInTheDocument()
  })

  it('feeding type select defaults to bottle', () => {
    renderModal()
    const select = screen.getByTestId('log-feeding-type') as HTMLSelectElement
    expect(select.value).toBe('bottle')
  })
})

describe('LogFeedingModal — weight_only mode', () => {
  it('hides post-weight when feeding type is weight_only', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.selectOptions(screen.getByTestId('log-feeding-type'), 'weight_only')

    expect(screen.queryByTestId('log-post-weight')).not.toBeInTheDocument()
  })

  it('still shows pre-weight and notes in weight_only mode', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.selectOptions(screen.getByTestId('log-feeding-type'), 'weight_only')

    expect(screen.getByTestId('log-pre-weight')).toBeInTheDocument()
    expect(screen.getByTestId('log-notes')).toBeInTheDocument()
  })
})

describe('LogFeedingModal — validation', () => {
  it('shows error and does not call createWeightLog when pre-weight is empty', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(screen.getByTestId('pre-weight-error')).toBeInTheDocument()
    })
    expect(createWeightLog).not.toHaveBeenCalled()
  })

  it('shows error when pre-weight is zero', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '0')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(screen.getByTestId('pre-weight-error')).toBeInTheDocument()
    })
    expect(createWeightLog).not.toHaveBeenCalled()
  })

  it('clears pre-weight error when user starts typing', async () => {
    const user = userEvent.setup()
    renderModal()

    // Trigger error
    await user.click(screen.getByRole('button', { name: /^save$/i }))
    await waitFor(() => expect(screen.getByTestId('pre-weight-error')).toBeInTheDocument())

    // Start typing — error should clear
    await user.type(screen.getByTestId('log-pre-weight'), '8')
    expect(screen.queryByTestId('pre-weight-error')).not.toBeInTheDocument()
  })
})

describe('LogFeedingModal — saving', () => {
  it('calls createWeightLog with correct data and fires onSaved', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockResolvedValue(mockLog)
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.type(screen.getByTestId('log-post-weight'), '92')
    await user.type(screen.getByTestId('log-notes'), 'Ate well')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(createWeightLog).toHaveBeenCalledWith(
        expect.objectContaining({
          kitten_id: 'kitten-1',
          pre_weight_g: 85,
          post_weight_g: 92,
          feeding_type: 'bottle',
          notes: 'Ate well',
        }),
      )
    })
    await waitFor(() => expect(mockOnSaved).toHaveBeenCalledOnce())
  })

  it('sends null post_weight_g when post-weight is left blank', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockResolvedValue(mockLog)
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(createWeightLog).toHaveBeenCalledWith(
        expect.objectContaining({ post_weight_g: null }),
      )
    })
  })

  it('sends null post_weight_g in weight_only mode', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockResolvedValue(mockLog)
    renderModal()

    await user.selectOptions(screen.getByTestId('log-feeding-type'), 'weight_only')
    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(createWeightLog).toHaveBeenCalledWith(
        expect.objectContaining({
          feeding_type: 'weight_only',
          post_weight_g: null,
        }),
      )
    })
  })

  it('sends null notes when notes field is blank', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockResolvedValue(mockLog)
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(createWeightLog).toHaveBeenCalledWith(
        expect.objectContaining({ notes: null }),
      )
    })
  })

  it('shows error banner when createWeightLog fails', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockRejectedValue(new Error('Network error'))
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network error')
    })
    expect(mockOnSaved).not.toHaveBeenCalled()
  })

  it('does not call onSaved when save fails', async () => {
    const user = userEvent.setup()
    vi.mocked(createWeightLog).mockRejectedValue(new Error('fail'))
    renderModal()

    await user.type(screen.getByTestId('log-pre-weight'), '85')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(mockOnSaved).not.toHaveBeenCalled()
  })
})

describe('LogFeedingModal — cancel', () => {
  it('calls onClose when top Cancel button is tapped', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /go back/i }))
    expect(mockOnClose).toHaveBeenCalledOnce()
    expect(createWeightLog).not.toHaveBeenCalled()
  })

  it('calls onClose when bottom Cancel button is tapped', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(mockOnClose).toHaveBeenCalledOnce()
    expect(createWeightLog).not.toHaveBeenCalled()
  })
})
