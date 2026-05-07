import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import NewFosterPage from './NewFosterPage'

// ─── Mock the fosters service ─────────────────────────────────────────────────
vi.mock('../lib/fosters', () => ({
  getActiveFoster: vi.fn(),
  createFoster: vi.fn(),
  archiveFoster: vi.fn(),
}))

// ─── Mock useNavigate ─────────────────────────────────────────────────────────
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return { ...actual, useNavigate: () => mockNavigate }
})

// ─── Import mocked functions AFTER vi.mock ────────────────────────────────────
import { getActiveFoster, createFoster, archiveFoster } from '../lib/fosters'

const mockActiveFoster = {
  id: 'foster-uuid-1',
  type: 'pregnant_cat' as const,
  name: 'Luna',
  breed: null,
  apa_number: null,
  age_estimate: null,
  gender: 'female' as const,
  intake_date: '2025-05-01',
  birth_date: null,
  litter_letter: null,
  litter_number: null,
  status: 'active' as const,
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

const mockCreatedFoster = {
  ...mockActiveFoster,
  id: 'foster-uuid-2',
  name: 'Stella',
}

function renderPage() {
  return render(
    <MemoryRouter>
      <NewFosterPage />
    </MemoryRouter>,
  )
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('NewFosterPage — no active foster', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(null)
    vi.mocked(createFoster).mockResolvedValue(mockCreatedFoster)
    mockNavigate.mockClear()
  })

  it('shows the form after checking for active foster', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('form', { name: /new foster form/i })).toBeInTheDocument())
  })

  it('renders all required field labels', async () => {
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    expect(screen.getByText(/foster type/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/apa number/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/breed/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/age estimate/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/gender/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/intake date/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/birth date/i)).toBeInTheDocument()
  })

  it('intake date defaults to today', async () => {
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    const today = new Date().toISOString().split('T')[0]
    expect(screen.getByLabelText(/intake date/i)).toHaveValue(today)
  })

  it('birth date field is optional (no required marker)', async () => {
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    const birthDateField = screen.getByLabelText(/birth date/i)
    expect(birthDateField).not.toHaveAttribute('aria-required', 'true')
  })

  it('shows type-selection error when submitting without a type', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() =>
      expect(screen.getByText(/select a foster type/i)).toBeInTheDocument(),
    )
  })

  it('shows name-required error when submitting without a name', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    // Select a type but leave name empty
    await user.click(screen.getByLabelText(/pregnant cat/i))
    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() =>
      expect(screen.getByText(/name is required/i)).toBeInTheDocument(),
    )
  })

  it('can submit without birth date (it is optional)', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    await user.click(screen.getByLabelText(/pregnant cat/i))
    await user.type(screen.getByLabelText(/^name/i), 'Stella')
    // Birth date intentionally left empty

    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() =>
      expect(vi.mocked(createFoster)).toHaveBeenCalledWith(
        expect.objectContaining({ birth_date: null }),
      ),
    )
  })

  it('calls createFoster with correct data on valid submission', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    await user.click(screen.getByLabelText(/bottle baby/i))
    await user.type(screen.getByLabelText(/^name/i), 'Pebble')
    await user.type(screen.getByLabelText(/apa number/i), 'APA-99')

    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() =>
      expect(vi.mocked(createFoster)).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'bottle_baby',
          name: 'Pebble',
          apa_number: 'APA-99',
          birth_date: null,
        }),
      ),
    )
  })

  it('navigates to /dashboard after successful submission', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    await user.click(screen.getByLabelText(/pregnant cat/i))
    await user.type(screen.getByLabelText(/^name/i), 'Stella')
    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/dashboard'))
  })

  it('shows error message when createFoster throws', async () => {
    vi.mocked(createFoster).mockRejectedValue(new Error('Network error'))
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    await user.click(screen.getByLabelText(/pregnant cat/i))
    await user.type(screen.getByLabelText(/^name/i), 'Stella')
    await user.click(screen.getByRole('button', { name: /save foster/i }))

    await waitFor(() => expect(screen.getByText(/network error/i)).toBeInTheDocument())
  })

  it('clears field error when user corrects the field', async () => {
    const user = userEvent.setup()
    renderPage()
    await waitFor(() => screen.getByRole('form', { name: /new foster form/i }))

    // Trigger error
    await user.click(screen.getByRole('button', { name: /save foster/i }))
    await waitFor(() => expect(screen.getByText(/name is required/i)).toBeInTheDocument())

    // Fix field
    await user.type(screen.getByLabelText(/^name/i), 'a')
    expect(screen.queryByText(/name is required/i)).not.toBeInTheDocument()
  })
})

describe('NewFosterPage — active foster exists', () => {
  beforeEach(() => {
    vi.mocked(getActiveFoster).mockResolvedValue(mockActiveFoster)
    vi.mocked(archiveFoster).mockResolvedValue(undefined)
    vi.mocked(createFoster).mockResolvedValue(mockCreatedFoster)
    mockNavigate.mockClear()
  })

  it('shows archive prompt with active foster name', async () => {
    renderPage()
    await waitFor(() =>
      expect(screen.getByRole('status', { name: /active foster warning/i })).toBeInTheDocument(),
    )
    // Foster name appears in the warning card — use within() to scope the assertion
    const warningCard = screen.getByRole('status', { name: /active foster warning/i })
    expect(warningCard).toHaveTextContent('Luna')
  })

  it('archive button calls archiveFoster then shows form', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /archive luna/i })).toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: /archive luna/i }))

    await waitFor(() =>
      expect(vi.mocked(archiveFoster)).toHaveBeenCalledWith('foster-uuid-1'),
    )

    // After archiving, form should appear
    await waitFor(() =>
      expect(screen.getByRole('form', { name: /new foster form/i })).toBeInTheDocument(),
    )
  })

  it('cancel button navigates to /dashboard', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => screen.getByRole('button', { name: /cancel/i }))
    await user.click(screen.getByRole('button', { name: /cancel/i }))

    expect(mockNavigate).toHaveBeenCalledWith('/dashboard')
  })

  it('shows error if archiveFoster throws', async () => {
    vi.mocked(archiveFoster).mockRejectedValue(new Error('DB error'))
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => screen.getByRole('button', { name: /archive luna/i }))
    await user.click(screen.getByRole('button', { name: /archive luna/i }))

    await waitFor(() =>
      expect(screen.getByText(/failed to archive luna/i)).toBeInTheDocument(),
    )
  })
})
