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
  updateFoster: vi.fn(),
  deleteFoster: vi.fn(),
  archiveFoster: vi.fn(),
  updateFosterNotes: vi.fn(),
}))

vi.mock('../lib/medicalEvents', async () => {
  const actual = await vi.importActual<typeof import('../lib/medicalEvents')>('../lib/medicalEvents')
  return {
    ...actual,
    getMedicalEventsForAnimal: vi.fn().mockResolvedValue([]),
    markMilestoneComplete: vi.fn().mockResolvedValue({}),
  }
})

vi.mock('../lib/kittens', () => ({
  getKittensForFoster: vi.fn(),
  createKitten: vi.fn(),
  updateKittenName: vi.fn(),
}))

vi.mock('../lib/weightLogs', () => ({
  createWeightLog: vi.fn(),
  getWeightAlertStatus: vi.fn().mockResolvedValue(new Map()),
  getEarliestWeightsForKittens: vi.fn().mockResolvedValue(new Map()),
  purgeOldWeightLogs: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../lib/alertState', () => ({
  isAlertDismissed: vi.fn().mockReturnValue(false),
  dismissAlert: vi.fn(),
}))

vi.mock('../lib/sendEmail', () => ({
  sendEmail: vi.fn(),
}))

vi.mock('../lib/settings', () => ({
  getMentorEmail: vi.fn().mockReturnValue('mentor@apa.org'),
  DEFAULT_MENTOR_EMAIL: 'bbfostermentor@austinpetsalive.org',
}))

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

import { getActiveFoster, setFosterBirthDate, assignLitterLetter, archiveFoster, updateFosterNotes } from '../lib/fosters'
import { getKittensForFoster, createKitten, updateKittenName } from '../lib/kittens'
import { getMedicalEventsForAnimal, markMilestoneComplete } from '../lib/medicalEvents'
import { getWeightAlertStatus, getEarliestWeightsForKittens, purgeOldWeightLogs } from '../lib/weightLogs'
import { dismissAlert } from '../lib/alertState'
import { sendEmail } from '../lib/sendEmail'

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

  it('confirms birth date and shows birth alert email preview', async () => {
    const user = userEvent.setup()
    vi.mocked(setFosterBirthDate).mockResolvedValue(mockFosterWithBirthDate)

    renderPage()
    await waitFor(() => screen.getByTestId('log-birth-button'))

    await user.click(screen.getByTestId('log-birth-button'))
    await user.click(screen.getByRole('button', { name: /confirm birth date/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /send birth alert/i })).toBeInTheDocument()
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

// ─── Phase 3.2: Birth Alert Email Preview ────────────────────────────────────

describe('FosterDetailPage — birth alert email preview', () => {
  async function navigateToPreview() {
    const user = userEvent.setup()
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(setFosterBirthDate).mockResolvedValue(mockFosterWithBirthDate)

    renderPage()
    await waitFor(() => screen.getByTestId('log-birth-button'))
    await user.click(screen.getByTestId('log-birth-button'))
    await user.click(screen.getByRole('button', { name: /confirm birth date/i }))
    await waitFor(() => screen.getByRole('heading', { name: /send birth alert/i }))

    return user
  }

  it('shows the email subject in the preview', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('email-preview-subject')).toHaveTextContent(/birth alert/i)
    expect(screen.getByTestId('email-preview-subject')).toHaveTextContent('Luna')
  })

  it('shows the recipient mentor email', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('email-preview-to')).toHaveTextContent('mentor@apa.org')
  })

  it('shows the email body preview', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('email-preview-body')).toBeInTheDocument()
  })

  it('shows Send Email and Skip for Now buttons', async () => {
    await navigateToPreview()
    expect(screen.getByTestId('send-email-button')).toBeInTheDocument()
    expect(screen.getByTestId('skip-email-button')).toBeInTheDocument()
  })

  it('"Skip for Now" transitions to the add-kitten step without sending', async () => {
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('skip-email-button'))

    expect(sendEmail).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: /add kitten/i })).toBeInTheDocument()
  })

  it('calls sendEmail with correct args when Send is clicked', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-email-button'))

    await waitFor(() => {
      expect(sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'mentor@apa.org',
          type: 'birth_alert',
          fosterId: mockFosterWithBirthDate.id,
        }),
      )
    })
  })

  it('shows sent confirmation after successful send', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-email-button'))

    await waitFor(() => {
      expect(screen.getByTestId('email-sent-status')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('send-email-button')).not.toBeInTheDocument()
  })

  it('"Continue — Add Kittens" button appears after send and navigates to add-kitten', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-email-button'))

    await waitFor(() => screen.getByTestId('continue-to-kittens-button'))
    await user.click(screen.getByTestId('continue-to-kittens-button'))

    expect(screen.getByRole('heading', { name: /add kitten/i })).toBeInTheDocument()
  })

  it('shows error message when sendEmail fails', async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('Resend error'))
    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-email-button'))

    await waitFor(() => {
      expect(screen.getByTestId('email-send-error')).toHaveTextContent('Resend error')
    })
  })

  it('can retry send after an error', async () => {
    vi.mocked(sendEmail)
      .mockRejectedValueOnce(new Error('First attempt failed'))
      .mockResolvedValueOnce(undefined)

    const user = await navigateToPreview()
    await user.click(screen.getByTestId('send-email-button'))
    await waitFor(() => screen.getByTestId('email-send-error'))

    await user.click(screen.getByTestId('send-email-button'))
    await waitFor(() => {
      expect(screen.getByTestId('email-sent-status')).toBeInTheDocument()
    })
  })
})

// ─── Phase 3.3: Kitten Summary Email ─────────────────────────────────────────

const mockKittenNamed = { ...mockKitten, name: 'Biscuit' }

describe('FosterDetailPage — kitten summary email', () => {
  // Foster with litter letter and a named kitten — the condition to show the button
  const fosterForSummary = {
    ...mockFosterWithBirthDate,
    litter_letter: 'B',
    litter_number: 'B-24',
  }

  async function navigateToKittenSummary() {
    const user = userEvent.setup()
    vi.mocked(getActiveFoster).mockResolvedValue(fosterForSummary)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenNamed])
    vi.mocked(getEarliestWeightsForKittens).mockResolvedValue(new Map([['kitten-1', 95]]))

    renderPage()
    await waitFor(() => screen.getByTestId('send-kitten-summary-button'))
    await user.click(screen.getByTestId('send-kitten-summary-button'))
    await waitFor(() => screen.getByRole('heading', { name: /send kitten summary/i }))

    return user
  }

  it('shows "Send Kitten Summary" button when litter letter assigned and a kitten is named', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(fosterForSummary)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenNamed])
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('send-kitten-summary-button')).toBeInTheDocument()
    })
  })

  it('does NOT show "Send Kitten Summary" button when no kittens are named', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(fosterForSummary)
    vi.mocked(getKittensForFoster).mockResolvedValue([{ ...mockKitten, name: null }])
    renderPage()
    await waitFor(() => screen.getByTestId('detail-foster-name'))
    expect(screen.queryByTestId('send-kitten-summary-button')).not.toBeInTheDocument()
  })

  it('does NOT show "Send Kitten Summary" button when no litter letter assigned', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKittenNamed])
    renderPage()
    await waitFor(() => screen.getByTestId('detail-foster-name'))
    expect(screen.queryByTestId('send-kitten-summary-button')).not.toBeInTheDocument()
  })

  it('shows the preview screen with subject and recipient', async () => {
    await navigateToKittenSummary()
    expect(screen.getByTestId('ks-email-preview-subject')).toHaveTextContent(/kitten summary/i)
    expect(screen.getByTestId('ks-email-preview-subject')).toHaveTextContent('Luna')
    expect(screen.getByTestId('ks-email-preview-to')).toHaveTextContent('mentor@apa.org')
  })

  it('pre-fills the body textarea with kitten details', async () => {
    await navigateToKittenSummary()
    const textarea = screen.getByTestId('ks-email-body-textarea') as HTMLTextAreaElement
    expect(textarea.value).toContain('Biscuit')
    expect(textarea.value).toContain('95g')
  })

  it('body textarea is editable', async () => {
    const user = await navigateToKittenSummary()
    const textarea = screen.getByTestId('ks-email-body-textarea')
    await user.clear(textarea)
    await user.type(textarea, 'Custom note')
    expect((textarea as HTMLTextAreaElement).value).toContain('Custom note')
  })

  it('"Cancel" returns to detail view without sending', async () => {
    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-cancel-button'))

    expect(sendEmail).not.toHaveBeenCalled()
    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('calls sendEmail with correct args when Send is clicked', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-send-button'))

    await waitFor(() => {
      expect(sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'mentor@apa.org',
          type: 'kitten_summary',
          fosterId: fosterForSummary.id,
        }),
      )
    })
  })

  it('shows sent confirmation after successful send', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-send-button'))

    await waitFor(() => {
      expect(screen.getByTestId('ks-email-sent-status')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('ks-send-button')).not.toBeInTheDocument()
  })

  it('"Done" button after send returns to detail view', async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(undefined)
    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-send-button'))

    await waitFor(() => screen.getByTestId('ks-done-button'))
    await user.click(screen.getByTestId('ks-done-button'))

    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('shows error message when sendEmail fails', async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('Send failed'))
    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-send-button'))

    await waitFor(() => {
      expect(screen.getByTestId('ks-email-send-error')).toHaveTextContent('Send failed')
    })
  })

  it('can retry send after an error', async () => {
    vi.mocked(sendEmail)
      .mockRejectedValueOnce(new Error('First attempt failed'))
      .mockResolvedValueOnce(undefined)

    const user = await navigateToKittenSummary()
    await user.click(screen.getByTestId('ks-send-button'))
    await waitFor(() => screen.getByTestId('ks-email-send-error'))

    await user.click(screen.getByTestId('ks-send-button'))
    await waitFor(() => {
      expect(screen.getByTestId('ks-email-sent-status')).toBeInTheDocument()
    })
  })
})

// ─── Phase 2.3: Weight alert on kitten list ───────────────────────────────────

describe('FosterDetailPage — weight alert on kitten cards', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFosterWithBirthDate)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKitten])
  })

  it('shows weight alert banner on kitten card when kitten is alerted', async () => {
    vi.mocked(getWeightAlertStatus).mockResolvedValue(
      new Map([['kitten-1', { isAlerted: true, latestLogId: 'log-1', stagnationHours: null }]]),
    )
    renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('weight-alert-banner')).toBeInTheDocument()
    })
  })

  it('does not show alert banner when kitten has no alert', async () => {
    vi.mocked(getWeightAlertStatus).mockResolvedValue(
      new Map([['kitten-1', { isAlerted: false, latestLogId: null, stagnationHours: null }]]),
    )
    renderPage()
    await waitFor(() => screen.getByTestId('kitten-list'))
    expect(screen.queryByTestId('weight-alert-banner')).not.toBeInTheDocument()
  })

  it('hides alert banner after dismiss and calls dismissAlert', async () => {
    const user = userEvent.setup()
    vi.mocked(getWeightAlertStatus).mockResolvedValue(
      new Map([['kitten-1', { isAlerted: true, latestLogId: 'log-1', stagnationHours: null }]]),
    )
    renderPage()
    await waitFor(() => screen.getByTestId('weight-alert-banner'))

    await user.click(screen.getByRole('button', { name: /dismiss weight alert/i }))

    expect(screen.queryByTestId('weight-alert-banner')).not.toBeInTheDocument()
    expect(dismissAlert).toHaveBeenCalledWith('kitten-1', 'log-1')
  })
})

// ─── Phase 6.2: Archive Foster ────────────────────────────────────────────────

describe('FosterDetailPage — archive foster', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockFoster)
    vi.mocked(getKittensForFoster).mockResolvedValue([mockKitten])
    vi.mocked(archiveFoster).mockResolvedValue(undefined)
    vi.mocked(purgeOldWeightLogs).mockResolvedValue(undefined)
  })

  it('shows the Archive button in the detail view', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    expect(screen.getByTestId('archive-foster-button')).toBeInTheDocument()
  })

  it('clicking Archive navigates to the confirm-archive step', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('archive-foster-button'))

    expect(screen.getByRole('heading', { name: /archive foster/i })).toBeInTheDocument()
    expect(screen.getByTestId('confirm-archive-button')).toBeInTheDocument()
    expect(screen.getByTestId('cancel-archive-button')).toBeInTheDocument()
  })

  it('Cancel returns to detail view', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('cancel-archive-button'))

    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('confirming archive calls archiveFoster and purgeOldWeightLogs', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('confirm-archive-button'))

    await waitFor(() => {
      expect(archiveFoster).toHaveBeenCalledWith(mockFoster.id)
      expect(purgeOldWeightLogs).toHaveBeenCalledWith([mockKitten.id], 90)
    })
  })

  it('navigates to /dashboard after successful archive', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('confirm-archive-button'))

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true })
    })
  })

  it('shows error and stays on confirm-archive when archiveFoster fails', async () => {
    vi.mocked(archiveFoster).mockRejectedValue(new Error('Archive failed'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('archive-foster-button'))
    await user.click(screen.getByTestId('confirm-archive-button'))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Archive failed')
    })
    expect(screen.getByTestId('confirm-archive-button')).toBeInTheDocument()
  })
})

describe('FosterDetailPage — foster notes & mom care', () => {
  const fosterWithBirth = {
    id: 'foster-1',
    type: 'pregnant_cat' as const,
    name: 'Luna',
    breed: 'Domestic shorthair',
    apa_number: null,
    age_estimate: null,
    gender: 'female' as const,
    intake_date: '2025-04-01',
    birth_date: '2025-05-01',
    litter_letter: null,
    litter_number: null,
    status: 'active' as const,
    notes: null,
    created_at: '2025-04-01T00:00:00Z',
  }

  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(fosterWithBirth)
    vi.mocked(getKittensForFoster).mockResolvedValue([])
    vi.mocked(updateFosterNotes).mockResolvedValue({ ...fosterWithBirth, notes: 'Test note' })
  })

  it('shows Mom Care section when birth date is set', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('mom-care-section'))
    expect(screen.getByTestId('mom-care-section')).toBeInTheDocument()
  })

  it('does not show Mom Care section when birth date is null', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue({ ...fosterWithBirth, birth_date: null })
    renderPage()
    await waitFor(() => screen.getByTestId('detail-foster-name'))
    expect(screen.queryByTestId('mom-care-section')).not.toBeInTheDocument()
  })

  it('shows empty notes state when foster has no notes', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('foster-notes-empty'))
    expect(screen.getByTestId('foster-notes-empty')).toBeInTheDocument()
  })

  it('shows notes when foster has notes', async () => {
    vi.mocked(getActiveFoster).mockResolvedValue({ ...fosterWithBirth, notes: 'Very sweet cat' })
    renderPage()
    await waitFor(() => screen.getByTestId('foster-notes-display'))
    expect(screen.getByTestId('foster-notes-display')).toHaveTextContent('Very sweet cat')
  })

  it('clicking Edit Notes opens edit-foster-notes step', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-foster-notes-button'))
    await user.click(screen.getByTestId('edit-foster-notes-button'))

    expect(screen.getByRole('heading', { name: /foster notes/i })).toBeInTheDocument()
    expect(screen.getByTestId('foster-notes-textarea')).toBeInTheDocument()
  })

  it('Cancel from edit-foster-notes returns to detail without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-foster-notes-button'))
    await user.click(screen.getByTestId('edit-foster-notes-button'))
    await user.click(screen.getByTestId('cancel-foster-notes-button'))

    expect(updateFosterNotes).not.toHaveBeenCalled()
    expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
  })

  it('saving notes calls updateFosterNotes and returns to detail', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByTestId('edit-foster-notes-button'))
    await user.click(screen.getByTestId('edit-foster-notes-button'))
    await user.type(screen.getByTestId('foster-notes-textarea'), 'Test note')
    await user.click(screen.getByTestId('save-foster-notes-button'))

    await waitFor(() => {
      expect(updateFosterNotes).toHaveBeenCalledWith('foster-1', expect.stringContaining('Test note'))
    })
    await waitFor(() => {
      expect(screen.getByTestId('detail-foster-name')).toBeInTheDocument()
    })
  })

  it('shows the spay/neuter mom milestone card', async () => {
    renderPage()
    await waitFor(() => screen.getByTestId('mom-milestone-spay-neuter-8'))
    expect(screen.getByTestId('mom-milestone-spay-neuter-8')).toBeInTheDocument()
  })
})
