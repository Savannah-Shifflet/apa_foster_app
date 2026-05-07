import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import KittenDetailPage from './KittenDetailPage'
import type { Kitten, WeightFeedingLog } from '../types/database'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/kittens', () => ({
  getKittenById: vi.fn(),
  updateKittenName: vi.fn(),
  markKittenAdopted: vi.fn(),
  updateKittenNotes: vi.fn(),
}))

// Keep calculateMilestones/getMilestoneStatus real (pure functions); mock only Supabase callers
vi.mock('../lib/medicalEvents', async () => {
  const actual = await vi.importActual<typeof import('../lib/medicalEvents')>('../lib/medicalEvents')
  return {
    ...actual,
    getMedicalEventsForAnimal: vi.fn().mockResolvedValue([]),
    markMilestoneComplete: vi.fn(),
  }
})

vi.mock('../lib/alertState', () => ({
  isAlertDismissed: vi.fn().mockReturnValue(false),
  dismissAlert: vi.fn(),
}))

vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
}))

// Keep pure helpers (getWeightDelta, isWeightFlagged) real; mock only Supabase callers
vi.mock('../lib/weightLogs', async () => {
  const actual = await vi.importActual<typeof import('../lib/weightLogs')>('../lib/weightLogs')
  return {
    ...actual,
    getWeightLogsForKitten: vi.fn(),
    createWeightLog: vi.fn(),
  }
})

// Mock LogFeedingModal to keep tests focused on KittenDetailPage
vi.mock('../components/LogFeedingModal', () => ({
  default: ({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) => (
    <div data-testid="log-feeding-modal">
      <button onClick={onSaved}>Mock Save</button>
      <button onClick={onClose}>Mock Close</button>
    </div>
  ),
}))

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ id: 'kitten-1' }),
  }
})

import { getKittenById, updateKittenName, markKittenAdopted, updateKittenNotes } from '../lib/kittens'
import { getActiveFoster } from '../lib/fosters'
import { getWeightLogsForKitten } from '../lib/weightLogs'
import { isAlertDismissed, dismissAlert } from '../lib/alertState'
import { getMedicalEventsForAnimal, markMilestoneComplete } from '../lib/medicalEvents'

afterEach(() => vi.clearAllMocks())

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockKitten: Kitten = {
  id: 'kitten-1',
  foster_id: 'foster-1',
  placeholder_name: 'Kitten 1',
  name: 'Biscuit',
  apa_number: null,
  gender: 'female',
  color_markings: 'Orange tabby',
  birth_date: '2025-05-01',
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

const mockFoster = {
  id: 'foster-1',
  type: 'pregnant_cat' as const,
  name: 'Luna',
  breed: null,
  apa_number: null,
  age_estimate: null,
  gender: 'female' as const,
  intake_date: '2025-04-20',
  birth_date: '2025-05-01',
  litter_letter: 'B',
  litter_number: 'B-24',
  status: 'active' as const,
  notes: null,
  created_at: '2025-04-20T00:00:00Z',
}

// Timestamps relative to a fixed "now" so delta/flag logic is deterministic
const NOW = new Date('2025-05-07T12:00:00Z')
const t = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 60 * 60 * 1000).toISOString()

function makeLog(id: string, logged_at: string, pre_weight_g: number, overrides: Partial<WeightFeedingLog> = {}): WeightFeedingLog {
  return {
    id,
    kitten_id: 'kitten-1',
    logged_at,
    pre_weight_g,
    post_weight_g: null,
    feeding_type: 'bottle',
    notes: null,
    ...overrides,
  }
}

// Scenario: 3 logs (newest first, as returned by getWeightLogsForKitten)
// log-a: now (12:00), 100g     → delta vs log-b: +15g (green), not flagged
// log-b: 2h ago (10:00), 85g   → delta vs log-c: -5g (red),  FLAGGED (85 < 90)
// log-c: 26h ago, 90g          → no prior entry → delta "—", not flagged
const logA = makeLog('log-a', t(0), 100, { post_weight_g: 110, feeding_type: 'bottle' })
const logB = makeLog('log-b', t(2), 85, { notes: 'Seemed hungry', feeding_type: 'nursing' })
const logC = makeLog('log-c', t(26), 90, { feeding_type: 'weight_only' })

function setup() {
  vi.mocked(getKittenById).mockResolvedValue(mockKitten)
  vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
  vi.mocked(getWeightLogsForKitten).mockResolvedValue([])
}

function renderPage() {
  return render(
    <MemoryRouter>
      <KittenDetailPage />
    </MemoryRouter>,
  )
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('KittenDetailPage — loading', () => {
  it('shows loading indicator initially', () => {
    vi.mocked(getKittenById).mockReturnValue(new Promise(() => {}))
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([])

    renderPage()
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it('shows kitten name after loading', async () => {
    setup()
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('kitten-detail-name')).toHaveTextContent('Biscuit')
    })
  })

  it('shows placeholder name in italic when kitten has no assigned name', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, name: null })
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([])

    renderPage()
    await waitFor(() => {
      const el = screen.getByTestId('kitten-detail-name')
      expect(el).toHaveTextContent('Kitten 1')
      expect(el).toHaveClass('italic')
    })
  })
})

describe('KittenDetailPage — empty weight history', () => {
  beforeEach(setup)

  it('shows empty state when there are no log entries', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('empty-history')).toBeInTheDocument()
    })
  })

  it('does not render log list when empty', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument())
    expect(screen.queryByTestId('log-list')).not.toBeInTheDocument()
  })
})

describe('KittenDetailPage — weight history entries', () => {
  beforeEach(() => {
    vi.mocked(getKittenById).mockResolvedValue(mockKitten)
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logA, logB, logC])
  })

  it('renders the correct number of log entries', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getAllByTestId('log-entry')).toHaveLength(3)
    })
  })

  it('shows pre-weight for each entry', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const preWeights = screen.getAllByTestId('log-entry-pre-weight')
    expect(preWeights[0]).toHaveTextContent('100g')
    expect(preWeights[1]).toHaveTextContent('85g')
    expect(preWeights[2]).toHaveTextContent('90g')
  })

  it('shows post-weight when present, hides it when null', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    // logA has post_weight_g: 110
    expect(screen.getByTestId('log-entry-post-weight')).toHaveTextContent('110g')
    // logB and logC have null post weight — only one post-weight element in DOM
    expect(screen.getAllByTestId('log-entry-post-weight')).toHaveLength(1)
  })

  it('shows feeding type labels', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const entries = screen.getAllByTestId('log-entry')
    expect(within(entries[0]).getByText('Bottle')).toBeInTheDocument()
    expect(within(entries[1]).getByText('Nursing')).toBeInTheDocument()
    expect(within(entries[2]).getByText('Weight Only')).toBeInTheDocument()
  })

  it('shows notes when present', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    expect(screen.getByTestId('log-entry-notes')).toHaveTextContent('Seemed hungry')
  })
})

describe('KittenDetailPage — delta indicators', () => {
  beforeEach(() => {
    vi.mocked(getKittenById).mockResolvedValue(mockKitten)
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logA, logB, logC])
  })

  it('shows "+Xg" (green) delta for weight gain', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const deltas = screen.getAllByTestId('log-entry-delta')
    // logA: 100g vs logB 85g → +15g, green
    expect(deltas[0]).toHaveTextContent('+15g')
    expect(deltas[0]).toHaveClass('text-green-600')
  })

  it('shows "-Xg" (red) delta for weight loss', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const deltas = screen.getAllByTestId('log-entry-delta')
    // logB: 85g vs logC 90g → -5g, red
    expect(deltas[1]).toHaveTextContent('-5g')
    expect(deltas[1]).toHaveClass('text-red-500')
  })

  it('shows "—" for the oldest entry (no prior entry to compare)', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const deltas = screen.getAllByTestId('log-entry-delta')
    // logC: oldest entry
    expect(deltas[2]).toHaveTextContent('—')
    expect(deltas[2]).toHaveClass('text-gray-400')
  })

  it('shows "±0g" when weight is unchanged', async () => {
    const logSame = makeLog('log-same', t(1), 100) // same weight as logA (100g)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logA, logSame])
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const deltas = screen.getAllByTestId('log-entry-delta')
    // logA (100g) vs logSame (100g) → ±0g
    expect(deltas[0]).toHaveTextContent('±0g')
  })
})

describe('KittenDetailPage — weight flags', () => {
  beforeEach(() => {
    vi.mocked(getKittenById).mockResolvedValue(mockKitten)
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logA, logB, logC])
  })

  it('flags entry with weight loss vs nearest prior within 36h', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const entries = screen.getAllByTestId('log-entry')
    // logB (85g) lost weight vs logC (90g, 24h prior) → flagged
    expect(entries[1]).toHaveAttribute('data-flagged', 'true')
    expect(within(entries[1]).getByTestId('log-entry-flag')).toBeInTheDocument()
  })

  it('does not flag entry with weight gain', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const entries = screen.getAllByTestId('log-entry')
    // logA (100g) gained vs logB (85g) → not flagged
    expect(entries[0]).toHaveAttribute('data-flagged', 'false')
    expect(within(entries[0]).queryByTestId('log-entry-flag')).not.toBeInTheDocument()
  })

  it('does not flag the oldest entry (no prior entry to compare)', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const entries = screen.getAllByTestId('log-entry')
    // logC: no prior → not flagged
    expect(entries[2]).toHaveAttribute('data-flagged', 'false')
  })

  it('applies amber border to flagged entries', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('log-list'))
    const entries = screen.getAllByTestId('log-entry')
    expect(entries[1]).toHaveClass('border-amber-300')
    expect(entries[0]).not.toHaveClass('border-amber-300')
  })
})

describe('KittenDetailPage — Log Feeding', () => {
  beforeEach(setup)

  it('shows "Log Feeding" CTA button', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('log-feeding-cta')).toBeInTheDocument()
    })
  })

  it('opens log feeding modal when CTA is tapped', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('log-feeding-cta'))

    await user.click(screen.getByTestId('log-feeding-cta'))
    expect(screen.getByTestId('log-feeding-modal')).toBeInTheDocument()
  })

  it('refreshes logs and returns to detail after save', async () => {
    const user = userEvent.setup()
    vi.mocked(getWeightLogsForKitten)
      .mockResolvedValueOnce([])              // initial load
      .mockResolvedValueOnce([logA])          // after save

    renderPage()
    await waitFor(() => screen.getByTestId('log-feeding-cta'))
    await user.click(screen.getByTestId('log-feeding-cta'))
    await user.click(screen.getByRole('button', { name: /mock save/i }))

    await waitFor(() => {
      expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
      expect(screen.getAllByTestId('log-entry')).toHaveLength(1)
    })
  })

  it('returns to detail when modal is closed without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('log-feeding-cta'))
    await user.click(screen.getByTestId('log-feeding-cta'))
    await user.click(screen.getByRole('button', { name: /mock close/i }))

    expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
    // logs not re-fetched on close
    expect(getWeightLogsForKitten).toHaveBeenCalledTimes(1)
  })
})

describe('KittenDetailPage — Edit Name', () => {
  beforeEach(setup)

  it('shows "Edit Name" button', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('edit-name-button')).toBeInTheDocument()
    })
  })

  it('shows edit name form when button tapped', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    expect(screen.getByRole('form', { name: /edit name form/i })).toBeInTheDocument()
    expect(screen.getByTestId('edit-name-input')).toBeInTheDocument()
  })

  it('pre-fills input with existing name', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    expect(screen.getByTestId('edit-name-input')).toHaveValue('Biscuit')
  })

  it('shows litter letter constraint hint when letter is assigned', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    expect(screen.getByText(/must start with "B"/i)).toBeInTheDocument()
  })

  it('shows validation error when name does not start with litter letter', async () => {
    const user = userEvent.setup()
    vi.mocked(updateKittenName).mockResolvedValue({ ...mockKitten, name: 'Snowball' })
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    await user.clear(screen.getByTestId('edit-name-input'))
    await user.type(screen.getByTestId('edit-name-input'), 'Snowball')
    await user.click(screen.getByRole('button', { name: /save name/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/must start with "B"/i)
    })
    expect(updateKittenName).not.toHaveBeenCalled()
  })

  it('saves valid name and returns to detail', async () => {
    const user = userEvent.setup()
    vi.mocked(updateKittenName).mockResolvedValue({ ...mockKitten, name: 'Biscotti' })
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    await user.clear(screen.getByTestId('edit-name-input'))
    await user.type(screen.getByTestId('edit-name-input'), 'Biscotti')
    await user.click(screen.getByRole('button', { name: /save name/i }))

    await waitFor(() => {
      expect(updateKittenName).toHaveBeenCalledWith('kitten-1', 'Biscotti')
    })
    await waitFor(() => {
      expect(screen.getByTestId('kitten-detail-name')).toHaveTextContent('Biscotti')
    })
  })

  it('shows error when updateKittenName fails', async () => {
    const user = userEvent.setup()
    vi.mocked(updateKittenName).mockRejectedValue(new Error('Save failed'))
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    await user.clear(screen.getByTestId('edit-name-input'))
    await user.type(screen.getByTestId('edit-name-input'), 'Baguette')
    await user.click(screen.getByRole('button', { name: /save name/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
    })
  })

  it('cancel returns to detail without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-name-button'))
    await user.click(screen.getByTestId('edit-name-button'))

    await user.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(updateKittenName).not.toHaveBeenCalled()
    expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
  })
})

// ─── Weight alert banner (KittenDetailPage) ───────────────────────────────────

// Flagged scenario: 2 logs — newest (80g) is below prior (90g, 2h ago) → flagged
const logFlagged = makeLog('log-flagged', t(0), 80)
const logPrior = makeLog('log-prior', t(2), 90)

describe('KittenDetailPage — weight alert banner', () => {
  beforeEach(() => {
    vi.mocked(getKittenById).mockResolvedValue(mockKitten)
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(isAlertDismissed).mockReturnValue(false)
  })

  it('shows alert banner when latest log is flagged and not dismissed', async () => {
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logFlagged, logPrior])
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('detail-weight-alert-banner')).toBeInTheDocument()
    })
    expect(screen.getByRole('alert')).toHaveTextContent(/no weight gain/i)
  })

  it('does not show alert when latest log is not flagged (weight gained)', async () => {
    // Latest log gains weight: 100g vs 80g prior
    const logGain = makeLog('log-gain', t(0), 100)
    const logBase = makeLog('log-base', t(2), 80)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logGain, logBase])
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-detail-name'))
    expect(screen.queryByTestId('detail-weight-alert-banner')).not.toBeInTheDocument()
  })

  it('does not show alert when there are no logs', async () => {
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([])
    renderPage()
    await waitFor(() => screen.getByTestId('empty-history'))
    expect(screen.queryByTestId('detail-weight-alert-banner')).not.toBeInTheDocument()
  })

  it('does not show alert when it has been dismissed in localStorage', async () => {
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logFlagged, logPrior])
    vi.mocked(isAlertDismissed).mockReturnValue(true)
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-detail-name'))
    expect(screen.queryByTestId('detail-weight-alert-banner')).not.toBeInTheDocument()
  })

  it('hides alert after dismiss button is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logFlagged, logPrior])
    renderPage()
    await waitFor(() => screen.getByTestId('detail-weight-alert-banner'))

    await user.click(screen.getByRole('button', { name: /dismiss weight alert/i }))
    expect(screen.queryByTestId('detail-weight-alert-banner')).not.toBeInTheDocument()
  })

  it('calls dismissAlert with correct args when dismiss is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logFlagged, logPrior])
    renderPage()
    await waitFor(() => screen.getByTestId('detail-weight-alert-banner'))

    await user.click(screen.getByRole('button', { name: /dismiss weight alert/i }))
    expect(dismissAlert).toHaveBeenCalledWith('kitten-1', 'log-flagged')
  })

  it('shows force feed 24h prompt when stagnation is 24+ hours', async () => {
    // Create logs where latest shows no gain vs prior within 24h
    const logNow = makeLog('now', t(0), 85)
    const logPrior24 = makeLog('prior', t(24), 90) // 24h ago, heavier → stagnating 24h
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logNow, logPrior24])
    vi.mocked(isAlertDismissed).mockReturnValue(false)

    renderPage()
    await waitFor(() => screen.getByTestId('force-feed-24h-prompt'))
    expect(screen.getByTestId('force-feed-24h-prompt')).toBeInTheDocument()
    // Should show the 4% target
    expect(screen.getByTestId('force-feed-24h-prompt')).toHaveTextContent(/target/i)
  })

  it('shows fill-out-form 48h prompt when stagnation is 48+ hours', async () => {
    // Need: isWeightFlagged=true (prior within 36h) AND stagnation >= 48h
    // logNow (85g, t=0) vs logMid (85g, t=10h) → flagged (no gain within 36h)
    // logOld (90g, t=50h) → last time weight was higher → stagnation = 50h
    const logNow2 = makeLog('now', t(0), 85)
    const logMid = makeLog('mid', t(10), 85)   // within 36h, no gain → flagged
    const logOld2 = makeLog('old', t(50), 90)  // last gain, 50h ago
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([logNow2, logMid, logOld2])
    vi.mocked(isAlertDismissed).mockReturnValue(false)

    renderPage()
    await waitFor(() => screen.getByTestId('force-feed-48h-prompt'))
    expect(screen.getByTestId('force-feed-48h-prompt')).toBeInTheDocument()
  })
})

// ─── Phase 4: Medical Timeline ────────────────────────────────────────────────

describe('KittenDetailPage — medical timeline', () => {
  beforeEach(() => {
    vi.mocked(getKittenById).mockResolvedValue(mockKitten) // birth_date: '2025-05-01'
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getWeightLogsForKitten).mockResolvedValue([])
    vi.mocked(getMedicalEventsForAnimal).mockResolvedValue([])
  })

  it('renders the milestone list section', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('milestone-list')).toBeInTheDocument()
    })
  })

  it('shows all 6 milestone cards', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('milestone-list'))
    expect(screen.getByTestId('milestone-fvrcp-0')).toBeInTheDocument()
    expect(screen.getByTestId('milestone-dewormer-2')).toBeInTheDocument()
    expect(screen.getByTestId('milestone-wellness-4')).toBeInTheDocument()
    expect(screen.getByTestId('milestone-wellness-6')).toBeInTheDocument()
    expect(screen.getByTestId('milestone-other-8')).toBeInTheDocument()
    expect(screen.getByTestId('milestone-rabies-12')).toBeInTheDocument()
  })

  it('shows "Mark Done" button for incomplete milestones', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('milestone-list'))
    // All 6 milestones should have a Mark Done button (none are complete)
    expect(screen.getAllByText('Mark Done')).toHaveLength(6)
  })

  it('shows "no birth date" message when birth_date is null and foster has no birth_date', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, birth_date: null })
    vi.mocked(getActiveFoster).mockResolvedValue({ ...mockFoster, birth_date: null })
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('milestone-no-birth-date')).toBeInTheDocument()
    })
  })

  it('uses foster birth_date as fallback when kitten birth_date is null', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, birth_date: null })
    // mockFoster.birth_date = '2025-05-01'
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('milestone-list')).toBeInTheDocument()
    })
  })

  it('does not show "Mark Done" for a completed milestone', async () => {
    vi.mocked(getMedicalEventsForAnimal).mockResolvedValue([
      {
        id: 'evt-1',
        animal_id: 'kitten-1',
        animal_type: 'kitten',
        event_type: 'fvrcp',
        due_date: '2025-05-01',
        completed_date: '2025-05-01',
        notes: null,
      },
    ])
    renderPage()
    await waitFor(() => screen.getByTestId('milestone-list'))

    const fvrcpCard = screen.getByTestId('milestone-fvrcp-0')
    expect(fvrcpCard).not.toHaveTextContent('Mark Done')
    // Other milestones still show Mark Done
    expect(screen.getAllByText('Mark Done')).toHaveLength(5)
  })

  it('calls markMilestoneComplete and reloads events when "Mark Done" is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(markMilestoneComplete).mockResolvedValue({
      id: 'evt-new',
      animal_id: 'kitten-1',
      animal_type: 'kitten',
      event_type: 'fvrcp',
      due_date: '2025-05-01',
      completed_date: '2025-05-07',
      notes: null,
    })
    vi.mocked(getMedicalEventsForAnimal)
      .mockResolvedValueOnce([])  // initial load
      .mockResolvedValueOnce([    // reload after mark done
        {
          id: 'evt-new',
          animal_id: 'kitten-1',
          animal_type: 'kitten',
          event_type: 'fvrcp',
          due_date: '2025-05-01',
          completed_date: '2025-05-07',
          notes: null,
        },
      ])

    renderPage()
    await waitFor(() => screen.getByTestId('milestone-fvrcp-0'))

    await user.click(screen.getByTestId('mark-done-fvrcp-0'))

    await waitFor(() => {
      expect(markMilestoneComplete).toHaveBeenCalledWith(
        'kitten-1',
        'kitten',
        'fvrcp',
        '2025-05-01',
      )
    })
    await waitFor(() => {
      expect(getMedicalEventsForAnimal).toHaveBeenCalledTimes(2)
    })
  })

  it('loads medical events for the correct kitten on mount', async () => {
    renderPage()
    await waitFor(() => {
      expect(getMedicalEventsForAnimal).toHaveBeenCalledWith('kitten-1', 'kitten')
    })
  })
})

// ─── Phase 6.2: Mark Adopted ──────────────────────────────────────────────────

describe('KittenDetailPage — mark adopted', () => {
  beforeEach(() => {
    setup()
  })

  it('shows the Adopted button for an active kitten', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('mark-adopted-button'))
    expect(screen.getByTestId('mark-adopted-button')).toBeInTheDocument()
  })

  it('does not show the Adopted button for an already-adopted kitten', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, status: 'adopted' })
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-detail-name'))
    expect(screen.queryByTestId('mark-adopted-button')).not.toBeInTheDocument()
  })

  it('clicking Adopted shows the confirm-adopt screen', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('mark-adopted-button'))

    expect(screen.getByRole('heading', { name: /mark adopted/i })).toBeInTheDocument()
    expect(screen.getByTestId('confirm-adopt-button')).toBeInTheDocument()
    expect(screen.getByTestId('cancel-adopt-button')).toBeInTheDocument()
  })

  it('Cancel from confirm-adopt returns to detail', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('cancel-adopt-button'))

    expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
  })

  it('confirming calls markKittenAdopted and returns to detail', async () => {
    vi.mocked(markKittenAdopted).mockResolvedValue({ ...mockKitten, status: 'adopted' })
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('confirm-adopt-button'))

    await waitFor(() => {
      expect(markKittenAdopted).toHaveBeenCalledWith('kitten-1')
    })
    await waitFor(() => {
      expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
    })
  })

  it('shows error on confirm-adopt screen when markKittenAdopted fails', async () => {
    vi.mocked(markKittenAdopted).mockRejectedValue(new Error('Adoption failed'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('mark-adopted-button'))
    await user.click(screen.getByTestId('confirm-adopt-button'))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Adoption failed')
    })
    expect(screen.getByTestId('confirm-adopt-button')).toBeInTheDocument()
  })
})

describe('KittenDetailPage — kitten notes', () => {
  beforeEach(() => {
    setup() // uses existing setup() helper that mocks getKittenById, getActiveFoster, getWeightLogsForKitten
  })

  it('shows empty notes state when kitten has no notes', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-notes-empty'))
    expect(screen.getByTestId('kitten-notes-empty')).toBeInTheDocument()
  })

  it('shows notes content when kitten has notes', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, notes: 'Very playful' })
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-notes-display'))
    expect(screen.getByTestId('kitten-notes-display')).toHaveTextContent('Very playful')
  })

  it('shows the Edit button in the notes section', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('edit-notes-button'))
    expect(screen.getByTestId('edit-notes-button')).toBeInTheDocument()
  })

  it('clicking Edit Notes opens the edit-notes step with current notes pre-filled', async () => {
    vi.mocked(getKittenById).mockResolvedValue({ ...mockKitten, notes: 'Existing note' })
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('edit-notes-button'))

    expect(screen.getByRole('heading', { name: /edit notes/i })).toBeInTheDocument()
    expect(screen.getByTestId('notes-textarea')).toHaveValue('Existing note')
  })

  it('Cancel from edit-notes returns to detail without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('cancel-notes-button'))

    expect(updateKittenNotes).not.toHaveBeenCalled()
    expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
  })

  it('saving notes calls updateKittenNotes and returns to detail', async () => {
    vi.mocked(updateKittenNotes).mockResolvedValue({ ...mockKitten, notes: 'New note' })
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('edit-notes-button'))
    await user.type(screen.getByTestId('notes-textarea'), 'New note')
    await user.click(screen.getByTestId('save-notes-button'))

    await waitFor(() => {
      expect(updateKittenNotes).toHaveBeenCalledWith('kitten-1', expect.stringContaining('New note'))
    })
    await waitFor(() => {
      expect(screen.getByTestId('kitten-detail-name')).toBeInTheDocument()
    })
  })

  it('shows error when updateKittenNotes fails', async () => {
    vi.mocked(updateKittenNotes).mockRejectedValue(new Error('Save failed'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('edit-notes-button'))
    await user.click(screen.getByTestId('save-notes-button'))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
    })
    expect(screen.getByTestId('save-notes-button')).toBeInTheDocument()
  })
})
