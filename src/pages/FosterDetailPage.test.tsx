import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import FosterDetailPage from './FosterDetailPage'

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
  setFosterBirthDate: vi.fn(),
  assignLitterLetter: vi.fn(),
}))

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
  createKitten: vi.fn(),
  updateKittenName: vi.fn(),
}))

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

import { getActiveFoster, setFosterBirthDate, assignLitterLetter } from '../lib/fosters'
import { getKittensForFoster, createKitten, updateKittenName } from '../lib/kittens'

// Reset call history after every test so assertions like "not.toHaveBeenCalled"
// don't bleed across tests within the same file.
afterEach(() => vi.clearAllMocks())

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

// ─── Phase 1.4: Assign Litter Letter ─────────────────────────────────────────

const mockFosterWithLetter = {
  ...mockFosterWithBirthDate,
  litter_letter: 'B',
  litter_number: 'B-24',
}

describe('FosterDetailPage — assign litter letter', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(assignLitterLetter).mockResolvedValue(mockFosterWithLetter)
    vi.mocked(updateKittenName).mockResolvedValue(mockKitten)
  })

  it('shows "Assign Litter Letter" button when birth_date set and no litter_letter', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    expect(screen.getByTestId('assign-letter-button')).toBeInTheDocument()
  })

  it('does NOT show "Assign Litter Letter" button when litter_letter already set', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithLetter)
    renderPage()
    await waitFor(() => screen.getByTestId('detail-foster-name'))
    expect(screen.queryByTestId('assign-letter-button')).not.toBeInTheDocument()
  })

  it('tapping "Assign Litter Letter" shows the form', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))

    await user.click(screen.getByTestId('assign-letter-button'))
    expect(screen.getByRole('form', { name: /assign litter letter form/i })).toBeInTheDocument()
    expect(screen.getByTestId('litter-letter-input')).toBeInTheDocument()
    expect(screen.getByTestId('litter-number-input')).toBeInTheDocument()
  })

  it('shows validation error when saving empty litter letter', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.click(screen.getByRole('button', { name: /assign letter/i }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/single letter/i)
    })
  })

  it('shows validation error when saving non-letter character', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.type(screen.getByTestId('litter-letter-input'), '5')
    await user.click(screen.getByRole('button', { name: /assign letter/i }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/single letter/i)
    })
  })

  it('auto-uppercases the litter letter input', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.type(screen.getByTestId('litter-letter-input'), 'b')
    expect(screen.getByTestId('litter-letter-input')).toHaveValue('B')
  })

  it('calls assignLitterLetter and goes to detail when no kittens', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.type(screen.getByTestId('litter-letter-input'), 'B')
    await user.type(screen.getByTestId('litter-number-input'), 'B-24')
    await user.click(screen.getByRole('button', { name: /assign letter/i }))

    await waitFor(() => {
      expect(assignLitterLetter).toHaveBeenCalledWith(mockFosterWithBirthDate.id, 'B', 'B-24')
    })
    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
    })
  })

  it('goes to name-kittens step when kittens exist after letter assignment', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKitten])
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.type(screen.getByTestId('litter-letter-input'), 'B')
    await user.click(screen.getByRole('button', { name: /assign letter/i }))

    await waitFor(() => {
      expect(screen.getByRole('form', { name: /name kittens form/i })).toBeInTheDocument()
    })
  })

  it('shows error when assignLitterLetter fails', async () => {
    vi.mocked(assignLitterLetter).mockRejectedValue(new Error('DB error'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.type(screen.getByTestId('litter-letter-input'), 'B')
    await user.click(screen.getByRole('button', { name: /assign letter/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('DB error')
    })
    // Stays on form
    expect(screen.getByRole('form', { name: /assign litter letter form/i })).toBeInTheDocument()
  })

  it('back button from assign-letter returns to detail', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('assign-letter-button'))
    await user.click(screen.getByTestId('assign-letter-button'))

    await user.click(screen.getByRole('button', { name: /go back/i }))
    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('shows litter-letter-display in detail view after assignment', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithLetter)
    renderPage()
    await waitFor(() => screen.getByTestId('litter-letter-display'))
    expect(screen.getByTestId('litter-letter-display')).toHaveTextContent('B')
  })

  it('shows litter-number-badge in detail view after assignment', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithLetter)
    renderPage()
    await waitFor(() => screen.getByTestId('litter-number-badge'))
    expect(screen.getByTestId('litter-number-badge')).toHaveTextContent('B-24')
  })
})

// ─── Phase 1.4: Name Kittens ──────────────────────────────────────────────────

describe('FosterDetailPage — name kittens', () => {
  const mockKittenUnnamed = { ...mockKitten, name: null }

  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithLetter)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenUnnamed])
    vi.mocked(updateKittenName).mockResolvedValue({ ...mockKitten, name: 'Biscuit' })
  })

  it('shows "Name Kittens" button when litter_letter set and kittens are unnamed', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    expect(screen.getByTestId('name-kittens-button')).toBeInTheDocument()
  })

  it('does NOT show "Name Kittens" button when all kittens are named', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([{ ...mockKitten, name: 'Biscuit' }])
    renderPage()
    await waitFor(() => screen.getByTestId('detail-foster-name'))
    expect(screen.queryByTestId('name-kittens-button')).not.toBeInTheDocument()
  })

  it('tapping "Name Kittens" shows the naming form', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    expect(screen.getByRole('form', { name: /name kittens form/i })).toBeInTheDocument()
    expect(screen.getByTestId(`kitten-name-input-${mockKittenUnnamed.id}`)).toBeInTheDocument()
  })

  it('shows validation error when name does not start with litter letter', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    const input = screen.getByTestId(`kitten-name-input-${mockKittenUnnamed.id}`)
    await user.type(input, 'Snowball')
    await user.click(screen.getByRole('button', { name: /save names/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/must start with "B"/i)
    })
  })

  it('saves valid name and returns to detail', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    const input = screen.getByTestId(`kitten-name-input-${mockKittenUnnamed.id}`)
    await user.type(input, 'Biscuit')
    await user.click(screen.getByRole('button', { name: /save names/i }))

    await waitFor(() => {
      expect(updateKittenName).toHaveBeenCalledWith(mockKittenUnnamed.id, 'Biscuit')
    })
    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
    })
  })

  it('"Skip for Now" returns to detail without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    await user.click(screen.getByRole('button', { name: /skip for now/i }))
    expect(updateKittenName).not.toHaveBeenCalled()
    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('skips saving empty name inputs without error', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    // Leave name blank and save
    await user.click(screen.getByRole('button', { name: /save names/i }))

    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
    })
    expect(updateKittenName).not.toHaveBeenCalled()
  })

  it('shows error when updateKittenName fails', async () => {
    vi.mocked(updateKittenName).mockRejectedValue(new Error('Name save failed'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    const input = screen.getByTestId(`kitten-name-input-${mockKittenUnnamed.id}`)
    await user.type(input, 'Biscuit')
    await user.click(screen.getByRole('button', { name: /save names/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Name save failed')
    })
  })

  it('pre-fills name input with existing name when kitten is already named', async () => {
    vi.mocked(getKittensForFoster).mockResolvedValue([{ ...mockKitten, name: 'Biscuit' }])
    // litter_letter set, but we want to test re-entering naming — use a mixed list
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithLetter)
    vi.mocked(getKittensForFoster).mockResolvedValue([
      { ...mockKitten, id: 'k1', name: 'Biscuit' },
      { ...mockKitten, id: 'k2', name: null },
    ])
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('name-kittens-button'))
    await user.click(screen.getByTestId('name-kittens-button'))

    const namedInput = screen.getByTestId('kitten-name-input-k1') as HTMLInputElement
    expect(namedInput.value).toBe('Biscuit')
    const unnamedInput = screen.getByTestId('kitten-name-input-k2') as HTMLInputElement
    expect(unnamedInput.value).toBe('')
  })
})
