import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import DashboardPage from './DashboardPage'

// ─── Mock the fosters + kittens services ─────────────────────────────────────
vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
  getArchivedFosters: vi.fn().mockResolvedValue([]),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
}))

// Keep pure functions real; only mock the Supabase callers
vi.mock('../lib/medicalEvents', async () => {
  const actual = await vi.importActual<typeof import('../lib/medicalEvents')>('../lib/medicalEvents')
  return {
    ...actual,
    getMedicalEventsForAnimals: vi.fn().mockResolvedValue(new Map()),
    isMarketingMaterialsSubmitted: vi.fn().mockResolvedValue(false),
    markMarketingMaterialsSubmitted: vi.fn().mockResolvedValue({}),
  }
})

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return { ...actual, useNavigate: () => mockNavigate }
})

import { getActiveFoster, getArchivedFosters } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import {
  getMedicalEventsForAnimals,
  isMarketingMaterialsSubmitted,
  markMarketingMaterialsSubmitted,
} from '../lib/medicalEvents'

const mockFoster = {
  id: 'foster-uuid-1',
  type: 'pregnant_cat' as const,
  name: 'Luna',
  breed: 'Domestic shorthair',
  apa_number: 'APA-12345',
  age_estimate: '~1 year',
  gender: 'female' as const,
  intake_date: '2025-05-01',
  birth_date: null,
  litter_letter: null,
  litter_number: null,
  status: 'active' as const,
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

// Kitten with a past birth date — all milestones will be overdue
const mockKittenOverdue = {
  id: 'kitten-overdue',
  foster_id: 'foster-uuid-1',
  name: 'Biscuit',
  placeholder_name: null,
  birth_date: '2020-01-01',
  gender: 'male' as const,
  color: 'orange',
  weight_g: null,
  status: 'active' as const,
  notes: null,
  created_at: '2020-01-01T00:00:00Z',
}

// Kitten with a far-future birth date — all milestones will be upcoming
const mockKittenFuture = {
  id: 'kitten-future',
  foster_id: 'foster-uuid-1',
  name: 'Mochi',
  placeholder_name: null,
  birth_date: '2030-01-01',
  gender: 'female' as const,
  color: 'white',
  weight_g: null,
  status: 'active' as const,
  notes: null,
  created_at: '2024-01-01T00:00:00Z',
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  )
}

describe('DashboardPage — no active foster', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    mockNavigate.mockClear()
  })

  it('renders the page heading', async () => {
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /dashboard/i })).toBeInTheDocument(),
    )
  })

  it('shows empty state and "New Foster" button when no active foster', async () => {
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /new foster/i })).toBeInTheDocument(),
    )
    expect(screen.getByText(/no active foster/i)).toBeInTheDocument()
  })
})

describe('DashboardPage — active foster exists', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(new Map())
    mockNavigate.mockClear()
  })

  it('shows the active foster name', async () => {
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('active-foster-name')).toHaveTextContent('Luna'),
    )
  })

  it('does NOT show the "New Foster" button when active foster exists', async () => {
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.queryByRole('button', { name: /new foster/i })).not.toBeInTheDocument()
  })

  it('shows intake date', async () => {
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.getByText(/may 1, 2025/i)).toBeInTheDocument()
  })
})

// ─── Milestone alerts ─────────────────────────────────────────────────────────

describe('DashboardPage — milestone alerts', () => {
  beforeEach(() => {
    vi.mocked(getMedicalEventsForAnimals).mockClear()
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(new Map())
    mockNavigate.mockClear()
  })

  it('does not show milestone section when there are no kittens', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.queryByTestId('milestone-alerts-section')).not.toBeInTheDocument()
  })

  it('does not show milestone section when kittens have no birth dates', async () => {
    const kittenNoBirthDate = { ...mockKittenOverdue, birth_date: null }
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenNoBirthDate])
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.queryByTestId('milestone-alerts-section')).not.toBeInTheDocument()
  })

  it('shows the milestone alerts section when a kitten has a birth date', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenFuture])
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('milestone-alerts-section')).toBeInTheDocument(),
    )
  })

  it('shows "all on track" when all milestones are upcoming (future birth date)', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenFuture])
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('milestones-on-track')).toBeInTheDocument(),
    )
    expect(screen.queryByTestId('milestone-alert-list')).not.toBeInTheDocument()
  })

  it('shows overdue alerts for a kitten with a past birth date', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('milestone-alert-list')).toBeInTheDocument(),
    )
    expect(screen.queryByTestId('milestones-on-track')).not.toBeInTheDocument()
  })

  it('shows first overdue alert linking to the kitten detail page', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() =>
      expect(
        screen.getByTestId(`milestone-alert-${mockKittenOverdue.id}-fvrcp-0`),
      ).toBeInTheDocument(),
    )
    const alert = screen.getByTestId(`milestone-alert-${mockKittenOverdue.id}-fvrcp-0`)
    expect(alert).toHaveAttribute('href', `/kittens/${mockKittenOverdue.id}`)
  })

  it('calls getMedicalEventsForAnimals with kitten ids that have birth dates', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() => screen.getByTestId('milestone-alert-list'))
    expect(getMedicalEventsForAnimals).toHaveBeenCalledWith([mockKittenOverdue.id], 'kitten')
  })

  it('does not call getMedicalEventsForAnimals when no kittens have birth dates', async () => {
    const kittenNoBirthDate = { ...mockKittenOverdue, birth_date: null }
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenNoBirthDate])
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(getMedicalEventsForAnimals).not.toHaveBeenCalled()
  })

  it('hides overdue alerts for milestones that are already completed', async () => {
    const fvrcpCompletedEvent = {
      id: 'evt-1',
      animal_id: mockKittenOverdue.id,
      animal_type: 'kitten' as const,
      event_type: 'fvrcp' as const,
      due_date: '2020-01-01',
      completed_date: '2020-01-01',
      notes: null,
    }
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(
      new Map([[mockKittenOverdue.id, [fvrcpCompletedEvent]]]),
    )
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('milestone-alert-list')).toBeInTheDocument(),
    )
    // fvrcp-0 should be gone since it's completed
    expect(
      screen.queryByTestId(`milestone-alert-${mockKittenOverdue.id}-fvrcp-0`),
    ).not.toBeInTheDocument()
  })
})

// ─── Marketing materials banner ───────────────────────────────────────────────

describe('DashboardPage — marketing materials banner', () => {
  beforeEach(() => {
    vi.mocked(getMedicalEventsForAnimals).mockClear()
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(new Map())
    vi.mocked(isMarketingMaterialsSubmitted).mockClear()
    vi.mocked(isMarketingMaterialsSubmitted).mockResolvedValue(false)
    vi.mocked(markMarketingMaterialsSubmitted).mockClear()
    vi.mocked(markMarketingMaterialsSubmitted).mockResolvedValue({} as any)
    mockNavigate.mockClear()
  })

  it('does not show the banner when there are no kittens', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.queryByTestId('marketing-banner')).not.toBeInTheDocument()
  })

  it('does not show the banner when kittens have no birth dates', async () => {
    const noBirth = { ...mockKittenOverdue, birth_date: null }
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([noBirth])
    renderDashboard()
    await waitFor(() => screen.getByTestId('active-foster-name'))
    expect(screen.queryByTestId('marketing-banner')).not.toBeInTheDocument()
  })

  it('does not show the banner when kittens are less than 6 weeks old', async () => {
    // mockKittenFuture birth_date is 2030-01-01 — far future, definitely < 6 weeks
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenFuture])
    renderDashboard()
    await waitFor(() => screen.getByTestId('milestone-alerts-section'))
    expect(screen.queryByTestId('marketing-banner')).not.toBeInTheDocument()
  })

  it('shows the banner when a kitten is ≥6 weeks old and materials not yet submitted', async () => {
    // mockKittenOverdue birth_date is 2020-01-01 — definitely ≥6 weeks old
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() =>
      expect(screen.getByTestId('marketing-banner')).toBeInTheDocument(),
    )
  })

  it('does not show the banner when marketing materials are already submitted', async () => {
    vi.mocked(isMarketingMaterialsSubmitted).mockResolvedValue(true)
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() => screen.getByTestId('milestone-alert-list'))
    expect(screen.queryByTestId('marketing-banner')).not.toBeInTheDocument()
  })

  it('calls isMarketingMaterialsSubmitted with the foster id', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() => screen.getByTestId('marketing-banner'))
    expect(isMarketingMaterialsSubmitted).toHaveBeenCalledWith(mockFoster.id)
  })

  it('calls markMarketingMaterialsSubmitted and hides the banner when "Mark Submitted" is tapped', async () => {
    const user = userEvent.setup()
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenOverdue])
    renderDashboard()
    await waitFor(() => screen.getByTestId('mark-marketing-submitted-button'))
    await user.click(screen.getByTestId('mark-marketing-submitted-button'))
    expect(markMarketingMaterialsSubmitted).toHaveBeenCalledWith(
      mockFoster.id,
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    )
    await waitFor(() =>
      expect(screen.queryByTestId('marketing-banner')).not.toBeInTheDocument(),
    )
  })
})

// ─── Phase 6.2: Past Fosters ──────────────────────────────────────────────────

const mockArchivedFoster = {
  id: 'archived-foster-1',
  type: 'bottle_baby' as const,
  name: 'Pippin',
  breed: null,
  apa_number: null,
  age_estimate: null,
  gender: null,
  intake_date: '2024-11-01',
  birth_date: '2024-11-01',
  litter_letter: 'P',
  litter_number: 'P-24',
  status: 'archived' as const,
  notes: null,
  created_at: '2024-11-01T00:00:00Z',
}

describe('DashboardPage — past fosters section', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(new Map())
    mockNavigate.mockClear()
  })

  it('does not show Past Fosters toggle when there are no archived fosters', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([])
    renderDashboard()
    await waitFor(() => screen.getByText(/no active foster/i))
    expect(screen.queryByTestId('toggle-past-fosters')).not.toBeInTheDocument()
  })

  it('shows Past Fosters toggle when archived fosters exist', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([mockArchivedFoster])
    renderDashboard()
    await waitFor(() => screen.getByTestId('toggle-past-fosters'))
    expect(screen.getByTestId('toggle-past-fosters')).toBeInTheDocument()
  })

  it('Past Fosters list is hidden by default (collapsed)', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([mockArchivedFoster])
    renderDashboard()
    await waitFor(() => screen.getByTestId('toggle-past-fosters'))
    expect(screen.queryByTestId('past-fosters-list')).not.toBeInTheDocument()
  })

  it('clicking toggle expands Past Fosters list', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([mockArchivedFoster])
    const user = userEvent.setup()
    renderDashboard()
    await waitFor(() => screen.getByTestId('toggle-past-fosters'))
    await user.click(screen.getByTestId('toggle-past-fosters'))

    expect(screen.getByTestId('past-fosters-list')).toBeInTheDocument()
    expect(screen.getByTestId(`past-foster-${mockArchivedFoster.id}`)).toBeInTheDocument()
  })

  it('clicking toggle again collapses Past Fosters list', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([mockArchivedFoster])
    const user = userEvent.setup()
    renderDashboard()
    await waitFor(() => screen.getByTestId('toggle-past-fosters'))
    await user.click(screen.getByTestId('toggle-past-fosters'))
    await user.click(screen.getByTestId('toggle-past-fosters'))

    expect(screen.queryByTestId('past-fosters-list')).not.toBeInTheDocument()
  })

  it('shows archived foster name in expanded list', async () => {
    vi.mocked(getArchivedFosters).mockResolvedValue([mockArchivedFoster])
    const user = userEvent.setup()
    renderDashboard()
    await waitFor(() => screen.getByTestId('toggle-past-fosters'))
    await user.click(screen.getByTestId('toggle-past-fosters'))

    expect(screen.getByText('Pippin')).toBeInTheDocument()
  })
})
