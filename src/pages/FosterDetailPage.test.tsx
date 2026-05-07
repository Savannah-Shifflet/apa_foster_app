import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FosterDetailPage from './FosterDetailPage'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
  setFosterBirthDate: vi.fn(),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
  createKitten: vi.fn(),
}))

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

import { getActiveFoster, setFosterBirthDate } from '../lib/fosters'
import { getKittensForFoster, createKitten } from '../lib/kittens'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockFoster = {
  id: 'foster-1',
  type: 'pregnant_cat' as const,
  name: 'Luna',
  breed: 'Domestic shorthair',
  apa_number: 'APA-12345',
  age_estimate: '~1 year',
  gender: 'female' as const,
  intake_date: '2025-05-06',
  birth_date: null,
  litter_letter: null,
  litter_number: null,
  status: 'active',
  notes: null,
  created_at: '2025-05-06T10:00:00Z',
}

const mockFosterWithBirthDate = {
  ...mockFoster,
  birth_date: '2025-05-01',
}

const mockKitten = {
  id: 'kitten-1',
  foster_id: 'foster-1',
  placeholder_name: 'Kitten 1',
  name: null,
  apa_number: null,
  gender: 'female' as const,
  color_markings: 'Orange tabby',
  birth_date: '2025-05-01',
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

function renderPage() {
  return render(
    <MemoryRouter>
      <FosterDetailPage />
    </MemoryRouter>
  )
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('FosterDetailPage — loading', () => {
  it('redirects to /dashboard when no active foster', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(getKittensForFoster).mockResolvedValue([])

    renderPage()
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true })
    })
  })

  it('shows loading state initially', () => {
    vi.mocked(getActiveFoster).mockReturnValue(new Promise(() => {})) // never resolves
    vi.mocked(getKittensForFoster).mockResolvedValue([])

    renderPage()
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })
})

describe('FosterDetailPage — detail view', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
  })

  it('shows foster name in detail view', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toHaveTextContent('Luna')
    })
  })

  it('shows "Log Birth" button when birth_date is null', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('log-birth-button')).toBeInTheDocument()
    })
  })

  it('shows "Add Kitten" button when birth_date is set', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('add-kitten-button')).toBeInTheDocument()
    })
  })

  it('shows empty kitten state when no kittens', async () => {
    renderPage()
    await waitFor(() => {
      expect(screen.getByText(/tap "log birth"/i)).toBeInTheDocument()
    })
  })

  it('shows kitten list when kittens exist', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKitten])
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('kitten-list')).toBeInTheDocument()
      expect(screen.getByTestId('kitten-name')).toHaveTextContent('Kitten 1')
    })
  })
})

describe('FosterDetailPage — set birth date flow', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
  })

  it('navigates to set-birth-date step when "Log Birth" tapped', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('log-birth-button'))

    await user.click(screen.getByTestId('log-birth-button'))
    expect(screen.getByText('Log Birth')).toBeInTheDocument()
    expect(screen.getByLabelText(/birth date/i)).toBeInTheDocument()
  })

  it('confirms birth date and transitions to add-kitten step', async () => {
    const user = userEvent.setup()
    vi.mocked(setFosterBirthDate).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(createKitten).mockResolvedValue(mockKitten)

    renderPage()
    await waitFor(() => screen.getByTestId('log-birth-button'))

    await user.click(screen.getByTestId('log-birth-button'))
    await user.click(screen.getByRole('button', { name: /confirm birth date/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /add kitten/i })).toBeInTheDocument()
    })
  })

  it('shows error when birth date save fails', async () => {
    const user = userEvent.setup()
    vi.mocked(setFosterBirthDate).mockRejectedValue(new Error('Network error'))

    renderPage()
    await waitFor(() => screen.getByTestId('log-birth-button'))

    await user.click(screen.getByTestId('log-birth-button'))
    await user.click(screen.getByRole('button', { name: /confirm birth date/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network error')
    })
  })

  it('"Log Birth" goes straight to add-kitten when birth_date already set', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('add-kitten-button'))

    // The add-kitten-button is shown directly (not log-birth) when birth_date is set
    await user.click(screen.getByTestId('add-kitten-button'))
    expect(screen.getByRole('heading', { name: /add kitten/i })).toBeInTheDocument()
  })
})

describe('FosterDetailPage — add kitten flow', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(setFosterBirthDate).mockResolvedValue(mockFosterWithBirthDate)
  })

  async function navigateToAddKitten() {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('add-kitten-button'))
    await user.click(screen.getByTestId('add-kitten-button'))
    return user
  }

  it('shows placeholder name "Kitten 1" for first kitten', async () => {
    await navigateToAddKitten()
    expect(screen.getByTestId('placeholder-name')).toHaveTextContent('Kitten 1')
  })

  it('"Save & Done" returns to detail view after saving', async () => {
    vi.mocked(createKitten).mockResolvedValue(mockKitten)
    const user = await navigateToAddKitten()

    await user.click(screen.getByRole('button', { name: /save & done/i }))

    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
    })
  })

  it('"Save & Add Another" stays on add-kitten and shows success toast', async () => {
    vi.mocked(createKitten).mockResolvedValue(mockKitten)
    const user = await navigateToAddKitten()

    await user.click(screen.getByRole('button', { name: /save & add another/i }))

    await waitFor(() => {
      expect(screen.getByRole('status', { name: /kitten saved/i })).toBeInTheDocument()
    })
    // Should stay on add-kitten form (next placeholder name bumped up)
    expect(screen.getByTestId('placeholder-name')).toHaveTextContent('Kitten 2')
  })

  it('shows error when kitten save fails', async () => {
    vi.mocked(createKitten).mockRejectedValue(new Error('Save failed'))
    const user = await navigateToAddKitten()

    await user.click(screen.getByRole('button', { name: /save & done/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Save failed')
    })
  })

  it('gender select defaults to empty (unknown)', async () => {
    await navigateToAddKitten()
    const select = screen.getByLabelText(/gender/i) as HTMLSelectElement
    expect(select.value).toBe('')
  })

  it('back button from add-kitten returns to detail', async () => {
    const user = await navigateToAddKitten()

    await act(async () => {
      await user.click(screen.getByRole('button', { name: /go back/i }))
    })

    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })
})
