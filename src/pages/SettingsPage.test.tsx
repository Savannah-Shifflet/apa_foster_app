import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import SettingsPage from './SettingsPage'
import { DEFAULT_MENTOR_EMAIL } from '../lib/settings'

// happy-dom provides localStorage; clear it between tests
afterEach(() => localStorage.clear())

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
  )
}

// ─── SettingsPage ─────────────────────────────────────────────────────────────

describe('SettingsPage — rendering', () => {
  it('shows the "Settings" heading', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: /settings/i })).toBeInTheDocument()
  })

  it('shows mentor email section label', () => {
    renderPage()
    expect(screen.getByRole('region', { name: /mentor email settings/i })).toBeInTheDocument()
  })

  it('shows the default mentor email pre-filled in the input', () => {
    renderPage()
    expect(screen.getByTestId('mentor-email-input')).toHaveValue(DEFAULT_MENTOR_EMAIL)
  })

  it('shows a previously saved custom email', () => {
    localStorage.setItem('apa_mentor_email', 'custom@example.com')
    renderPage()
    expect(screen.getByTestId('mentor-email-input')).toHaveValue('custom@example.com')
  })

  it('does not show a success message on initial render', () => {
    renderPage()
    expect(screen.queryByTestId('save-success')).not.toBeInTheDocument()
  })
})

describe('SettingsPage — saving a valid email', () => {
  it('shows "Saved." status after clicking Save with a valid address', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByTestId('mentor-email-input')
    await user.clear(input)
    await user.type(input, 'new@example.com')
    await user.click(screen.getByTestId('save-email-button'))

    expect(screen.getByTestId('save-success')).toBeInTheDocument()
  })

  it('persists the new email to localStorage', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByTestId('mentor-email-input')
    await user.clear(input)
    await user.type(input, 'saved@example.com')
    await user.click(screen.getByTestId('save-email-button'))

    expect(localStorage.getItem('apa_mentor_email')).toBe('saved@example.com')
  })

  it('success message disappears when the email field is edited after save', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('save-email-button')) // save current value (default)
    expect(screen.getByTestId('save-success')).toBeInTheDocument()

    await user.type(screen.getByTestId('mentor-email-input'), 'x')
    expect(screen.queryByTestId('save-success')).not.toBeInTheDocument()
  })
})

describe('SettingsPage — validation errors', () => {
  it('shows error when email field is empty', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.clear(screen.getByTestId('mentor-email-input'))
    await user.click(screen.getByTestId('save-email-button'))

    expect(screen.getByTestId('mentor-email-error')).toHaveTextContent(/required/i)
  })

  it('shows error when email address is invalid', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByTestId('mentor-email-input')
    await user.clear(input)
    await user.type(input, 'not-an-email')
    await user.click(screen.getByTestId('save-email-button'))

    expect(screen.getByTestId('mentor-email-error')).toHaveTextContent(/valid email/i)
  })

  it('does not persist to localStorage when validation fails', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.clear(screen.getByTestId('mentor-email-input'))
    await user.type(screen.getByTestId('mentor-email-input'), 'bad')
    await user.click(screen.getByTestId('save-email-button'))

    expect(localStorage.getItem('apa_mentor_email')).toBeNull()
  })

  it('error clears when user starts typing again', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByTestId('mentor-email-input')
    await user.clear(input)
    await user.click(screen.getByTestId('save-email-button')) // trigger required error
    expect(screen.getByTestId('mentor-email-error')).toBeInTheDocument()

    await user.type(input, 'a')
    expect(screen.queryByTestId('mentor-email-error')).not.toBeInTheDocument()
  })
})

describe('SettingsPage — reset button', () => {
  it('resets input to default email', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByTestId('mentor-email-input')
    await user.clear(input)
    await user.type(input, 'custom@example.com')

    await user.click(screen.getByTestId('reset-email-button'))
    expect(input).toHaveValue(DEFAULT_MENTOR_EMAIL)
  })

  it('clears any validation error on reset', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.clear(screen.getByTestId('mentor-email-input'))
    await user.click(screen.getByTestId('save-email-button')) // trigger error
    expect(screen.getByTestId('mentor-email-error')).toBeInTheDocument()

    await user.click(screen.getByTestId('reset-email-button'))
    expect(screen.queryByTestId('mentor-email-error')).not.toBeInTheDocument()
  })

  it('clears the success state on reset', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('save-email-button')) // save default
    expect(screen.getByTestId('save-success')).toBeInTheDocument()

    await user.click(screen.getByTestId('reset-email-button'))
    expect(screen.queryByTestId('save-success')).not.toBeInTheDocument()
  })
})

// ─── PIN protection section ────────────────────────────────────────────────────

describe('SettingsPage — PIN section: initial state (no PIN)', () => {
  it('shows the Enable PIN button when no PIN is set', () => {
    renderPage()
    expect(screen.getByTestId('enable-pin-button')).toBeInTheDocument()
  })

  it('does not show the enabled badge when no PIN is set', () => {
    renderPage()
    expect(screen.queryByTestId('pin-enabled-badge')).not.toBeInTheDocument()
  })
})

describe('SettingsPage — PIN section: enable PIN flow', () => {
  it('shows the PIN form when Enable PIN is clicked', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('enable-pin-button'))
    expect(screen.getByTestId('pin-form')).toBeInTheDocument()
  })

  it('shows an error if PINs do not match', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('enable-pin-button'))
    await user.type(screen.getByTestId('pin-new-input'), '1234')
    await user.type(screen.getByTestId('pin-confirm-input'), '5678')
    await user.click(screen.getByTestId('save-pin-button'))
    expect(screen.getByTestId('pin-error')).toHaveTextContent(/do not match/i)
  })

  it('shows an error if PIN is not 4 digits', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('enable-pin-button'))
    await user.type(screen.getByTestId('pin-new-input'), '12')
    await user.type(screen.getByTestId('pin-confirm-input'), '12')
    await user.click(screen.getByTestId('save-pin-button'))
    expect(screen.getByTestId('pin-error')).toHaveTextContent(/4 digits/i)
  })

  it('saves PIN to localStorage and shows enabled badge on success', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('enable-pin-button'))
    await user.type(screen.getByTestId('pin-new-input'), '1234')
    await user.type(screen.getByTestId('pin-confirm-input'), '1234')
    await user.click(screen.getByTestId('save-pin-button'))

    expect(localStorage.getItem('apa_pin')).toBe('1234')
    expect(localStorage.getItem('apa_pin_enabled')).toBe('true')
    expect(screen.getByTestId('pin-enabled-badge')).toBeInTheDocument()
  })

  it('hides PIN form after successful save', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('enable-pin-button'))
    await user.type(screen.getByTestId('pin-new-input'), '4321')
    await user.type(screen.getByTestId('pin-confirm-input'), '4321')
    await user.click(screen.getByTestId('save-pin-button'))

    expect(screen.queryByTestId('pin-form')).not.toBeInTheDocument()
  })
})

describe('SettingsPage — PIN section: disable PIN flow', () => {
  beforeEach(() => {
    // Pre-seed localStorage so the page loads with PIN enabled
    localStorage.setItem('apa_pin', '1234')
    localStorage.setItem('apa_pin_enabled', 'true')
  })

  it('shows the enabled badge when PIN is set', () => {
    renderPage()
    expect(screen.getByTestId('pin-enabled-badge')).toBeInTheDocument()
  })

  it('shows Disable PIN button when PIN is enabled', () => {
    renderPage()
    expect(screen.getByTestId('disable-pin-button')).toBeInTheDocument()
  })

  it('removes PIN from localStorage and hides badge after disabling', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('disable-pin-button'))

    expect(localStorage.getItem('apa_pin')).toBeNull()
    expect(localStorage.getItem('apa_pin_enabled')).toBeNull()
    expect(screen.queryByTestId('pin-enabled-badge')).not.toBeInTheDocument()
  })
})

// ─── Notification permission section ──────────────────────────────────────────

describe('SettingsPage — notification permission', () => {
  beforeEach(() => {
    Object.defineProperty(global, 'Notification', {
      value: { permission: 'default', requestPermission: vi.fn().mockResolvedValue('granted') },
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
    // Remove the mock so other tests are unaffected
    // (happy-dom may not have Notification, so we delete it)
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (global as any).Notification
    } catch {
      // ignore if non-configurable in some environments
    }
  })

  it('shows "Enable Notifications" button when Notification.permission === "default"', () => {
    renderPage()
    expect(screen.getByTestId('request-notif-permission-button')).toBeInTheDocument()
  })

  it('does not show the "Enable Notifications" button when Notification.permission === "granted"', () => {
    Object.defineProperty(global, 'Notification', {
      value: { permission: 'granted', requestPermission: vi.fn().mockResolvedValue('granted') },
      configurable: true,
      writable: true,
    })
    renderPage()
    expect(screen.queryByTestId('request-notif-permission-button')).not.toBeInTheDocument()
  })

  it('shows "Notifications enabled" text when Notification.permission === "granted"', () => {
    Object.defineProperty(global, 'Notification', {
      value: { permission: 'granted', requestPermission: vi.fn().mockResolvedValue('granted') },
      configurable: true,
      writable: true,
    })
    renderPage()
    expect(screen.getByTestId('notif-permission-granted')).toBeInTheDocument()
    expect(screen.getByTestId('notif-permission-granted')).toHaveTextContent(/notifications enabled/i)
  })

  it('shows "Notifications blocked" text when Notification.permission === "denied"', () => {
    Object.defineProperty(global, 'Notification', {
      value: { permission: 'denied', requestPermission: vi.fn().mockResolvedValue('denied') },
      configurable: true,
      writable: true,
    })
    renderPage()
    expect(screen.getByTestId('notif-permission-denied')).toBeInTheDocument()
    expect(screen.getByTestId('notif-permission-denied')).toHaveTextContent(/notifications blocked/i)
  })

  it('clicking "Enable Notifications" calls Notification.requestPermission', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('request-notif-permission-button'))
    expect(global.Notification.requestPermission).toHaveBeenCalledOnce()
  })
})

// ─── Friday Reminder section ───────────────────────────────────────────────────

describe('SettingsPage — reminder time section', () => {
  it('shows the default reminder time in the input', () => {
    renderPage()
    expect(screen.getByTestId('reminder-time-input')).toHaveValue('09:00')
  })

  it('shows a previously saved reminder time', () => {
    localStorage.setItem('apa_reminder_time', '14:30')
    renderPage()
    expect(screen.getByTestId('reminder-time-input')).toHaveValue('14:30')
  })

  it('shows "Saved." after clicking Save', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByTestId('save-reminder-button'))
    expect(screen.getByTestId('reminder-save-success')).toBeInTheDocument()
  })

  it('persists reminder time to localStorage on save', async () => {
    const user = userEvent.setup()
    renderPage()
    // Save without changing — should persist the default value
    await user.click(screen.getByTestId('save-reminder-button'))
    expect(localStorage.getItem('apa_reminder_time')).toBe('09:00')
  })

  it('resets to default time when Reset is clicked', async () => {
    const user = userEvent.setup()
    localStorage.setItem('apa_reminder_time', '14:30')
    renderPage()
    await user.click(screen.getByTestId('reset-reminder-button'))
    expect(screen.getByTestId('reminder-time-input')).toHaveValue('09:00')
  })
})
