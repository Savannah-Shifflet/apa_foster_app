import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import DashboardPage from './DashboardPage'

// ─── Mock the fosters + kittens services ─────────────────────────────────────
vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
}))

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return { ...actual, useNavigate: () => mockNavigate }
})

import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'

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
