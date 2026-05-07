import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import TimelinePage from './TimelinePage'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
}))

// Keep pure functions (calculateMilestones, getMilestoneStatus) real; only
// mock Supabase-touching functions.
vi.mock('../lib/medicalEvents', async () => {
  const actual = await vi.importActual<typeof import('../lib/medicalEvents')>('../lib/medicalEvents')
  return {
    ...actual,
    getMedicalEventsForAnimals: vi.fn().mockResolvedValue(new Map()),
    markMilestoneComplete: vi.fn(),
  }
})

import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import { getMedicalEventsForAnimals, markMilestoneComplete } from '../lib/medicalEvents'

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
  birth_date: null,
  litter_letter: 'B',
  litter_number: 'B-24',
  status: 'active' as const,
  notes: null,
  created_at: '2025-01-01T00:00:00Z',
}

// Past birth date — all 6 milestones will be overdue regardless of when the test runs
const kittenOverdue = {
  id: 'kitten-overdue',
  foster_id: 'foster-1',
  name: 'Biscuit',
  placeholder_name: null,
  birth_date: '2020-01-01',
  gender: 'male' as const,
  color_markings: 'orange tabby',
  apa_number: null,
  status: 'active' as const,
  notes: null,
  created_at: '2020-01-01T00:00:00Z',
}

// Far-future birth date — all milestones upcoming
const kittenFuture = {
  id: 'kitten-future',
  foster_id: 'foster-1',
  name: 'Mochi',
  placeholder_name: null,
  birth_date: '2030-01-01',
  gender: 'female' as const,
  color_markings: 'white',
  apa_number: null,
  status: 'active' as const,
  notes: null,
  created_at: '2024-01-01T00:00:00Z',
}

function renderTimeline() {
  return render(
    <MemoryRouter>
      <TimelinePage />
    </MemoryRouter>,
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function completedEventFor(kitten: typeof kittenOverdue, dueDate: string, eventType: string) {
  return {
    id: `evt-${eventType}`,
    animal_id: kitten.id,
    animal_type: 'kitten' as const,
    event_type: eventType as any,
    due_date: dueDate,
    completed_date: dueDate,
    notes: null,
  }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('TimelinePage — no active foster', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(getMedicalEventsForAnimals).mockClear()
  })

  it('shows the page heading', async () => {
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /timeline/i })).toBeInTheDocument(),
    )
  })

  it('shows no-foster empty state', async () => {
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId('timeline-no-foster')).toBeInTheDocument(),
    )
  })

  it('does not call getMedicalEventsForAnimals when there is no active foster', async () => {
    renderTimeline()
    await waitFor(() => screen.getByTestId('timeline-no-foster'))
    expect(getMedicalEventsForAnimals).not.toHaveBeenCalled()
  })
})

describe('TimelinePage — active foster, no birth dates', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getMedicalEventsForAnimals).mockClear()
  })

  it('shows no-birth-dates empty state when no kittens have a birth date', async () => {
    const kittenNoBirth = { ...kittenOverdue, birth_date: null }
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenNoBirth])
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId('timeline-no-birth-dates')).toBeInTheDocument(),
    )
  })

  it('does not call getMedicalEventsForAnimals when no kittens have birth dates', async () => {
    const kittenNoBirth = { ...kittenOverdue, birth_date: null }
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenNoBirth])
    renderTimeline()
    await waitFor(() => screen.getByTestId('timeline-no-birth-dates'))
    expect(getMedicalEventsForAnimals).not.toHaveBeenCalled()
  })

  it('shows no-birth-dates empty state when there are no kittens at all', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId('timeline-no-birth-dates')).toBeInTheDocument(),
    )
  })
})

describe('TimelinePage — milestone list', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getMedicalEventsForAnimals).mockClear()
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(new Map())
    vi.mocked(markMilestoneComplete).mockResolvedValue({} as any)
  })

  it('shows all 6 milestones for a kitten with a birth date', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() => screen.getByTestId('active-milestones'))
    expect(screen.getByTestId('active-milestones').querySelectorAll('[data-testid^="timeline-entry-"]').length).toBe(6)
  })

  it('calls getMedicalEventsForAnimals with kitten ids that have birth dates', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() => screen.getByTestId('active-milestones'))
    expect(getMedicalEventsForAnimals).toHaveBeenCalledWith([kittenFuture.id], 'kitten')
  })

  it('shows APA clinic links when milestones are present', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId('clinic-links')).toBeInTheDocument(),
    )
  })

  it('shows overdue milestones for a past birth date', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenOverdue])
    renderTimeline()
    // fvrcp-0 should be the first milestone and overdue
    await waitFor(() =>
      expect(
        screen.getByTestId(`timeline-entry-${kittenOverdue.id}-fvrcp-0`),
      ).toBeInTheDocument(),
    )
    expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0)
  })

  it('shows all milestones as upcoming for a far-future birth date', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() => screen.getByTestId('active-milestones'))
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument()
    expect(screen.queryByText('Due soon')).not.toBeInTheDocument()
    expect(screen.getAllByText('Upcoming').length).toBe(6)
  })

  it('shows Mark Done button for incomplete milestones', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() => screen.getByTestId('active-milestones'))
    expect(
      screen.getByTestId(`mark-done-${kittenFuture.id}-fvrcp-0`),
    ).toBeInTheDocument()
  })

  it('does not show Mark Done for milestones with a completed event', async () => {
    const completedFvrcp = completedEventFor(kittenOverdue, '2020-01-01', 'fvrcp')
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(
      new Map([[kittenOverdue.id, [completedFvrcp]]]),
    )
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenOverdue])
    renderTimeline()
    await waitFor(() => screen.getByTestId('active-milestones'))
    // fvrcp-0 should be in the completed section, not active, so no Mark Done button
    expect(
      screen.queryByTestId(`mark-done-${kittenOverdue.id}-fvrcp-0`),
    ).not.toBeInTheDocument()
  })

  it('calls markMilestoneComplete with correct args when Mark Done is tapped', async () => {
    const user = userEvent.setup()
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture])
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId(`mark-done-${kittenFuture.id}-fvrcp-0`)).toBeInTheDocument(),
    )
    await user.click(screen.getByTestId(`mark-done-${kittenFuture.id}-fvrcp-0`))
    expect(markMilestoneComplete).toHaveBeenCalledWith(
      kittenFuture.id,
      'kitten',
      'fvrcp',
      kittenFuture.birth_date,
    )
  })

  it('shows completed milestones section when at least one milestone is done', async () => {
    const completedFvrcp = completedEventFor(kittenOverdue, '2020-01-01', 'fvrcp')
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(
      new Map([[kittenOverdue.id, [completedFvrcp]]]),
    )
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenOverdue])
    renderTimeline()
    await waitFor(() =>
      expect(screen.getByTestId('completed-section')).toBeInTheDocument(),
    )
  })

  it('completed section is collapsed by default and expands on tap', async () => {
    const user = userEvent.setup()
    const completedFvrcp = completedEventFor(kittenOverdue, '2020-01-01', 'fvrcp')
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(
      new Map([[kittenOverdue.id, [completedFvrcp]]]),
    )
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenOverdue])
    renderTimeline()
    await waitFor(() => screen.getByTestId('toggle-completed'))

    // Collapsed by default
    expect(screen.queryByTestId('completed-list')).not.toBeInTheDocument()

    // Expand
    await user.click(screen.getByTestId('toggle-completed'))
    expect(screen.getByTestId('completed-list')).toBeInTheDocument()
    expect(
      screen.getByTestId(`timeline-entry-${kittenOverdue.id}-fvrcp-0`),
    ).toBeInTheDocument()
  })

  it('shows milestones for multiple kittens', async () => {
    vi.mocked(getMedicalEventsForAnimals).mockResolvedValue(
      new Map([
        [kittenFuture.id, []],
        [kittenOverdue.id, []],
      ]),
    )
    vi.mocked(getKittensForFoster).mockResolvedValue([kittenFuture, kittenOverdue])
    renderTimeline()
    // 6 milestones per kitten = 12 total entries
    await waitFor(() => {
      const entries = screen.getAllByTestId(/^timeline-entry-/)
      expect(entries.length).toBe(12)
    })
  })
})
