import { useState, useReducer } from 'react'
import { Settings } from 'lucide-react'
import {
  getMentorEmail, setMentorEmail, resetMentorEmail, DEFAULT_MENTOR_EMAIL,
  isPinEnabled, setPin, clearPin,
  getReminderTime, setReminderTime, DEFAULT_REMINDER_TIME,
} from '../lib/settings'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function inputClass(hasError = false): string {
  return [
    'w-full rounded-lg border px-3 py-2.5 text-sm text-gray-900 bg-white',
    'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300',
  ].join(' ')
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  // ── Mentor email ─────────────────────────────────────────────────────────────
  const [email, setEmail] = useState(() => getMentorEmail())
  const [emailError, setEmailError] = useState<string | null>(null)
  const [emailSaved, setEmailSaved] = useState(false)

  function handleSaveEmail() {
    const trimmed = email.trim()
    if (!trimmed) { setEmailError('Mentor email is required.'); return }
    if (!isValidEmail(trimmed)) { setEmailError('Enter a valid email address.'); return }
    setMentorEmail(trimmed)
    setEmailSaved(true)
  }

  function handleResetEmail() {
    resetMentorEmail()
    setEmail(DEFAULT_MENTOR_EMAIL)
    setEmailError(null)
    setEmailSaved(false)
  }

  // ── PIN protection ───────────────────────────────────────────────────────────
  const [pinEnabled, setPinEnabled] = useState(() => isPinEnabled())
  const [pinInput, setPinInput] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinSaved, setPinSaved] = useState(false)
  const [showPinForm, setShowPinForm] = useState(false)

  function handleSavePin() {
    if (!/^\d{4}$/.test(pinInput)) { setPinError('PIN must be exactly 4 digits.'); return }
    if (pinInput !== pinConfirm) { setPinError('PINs do not match.'); return }
    setPin(pinInput)
    setPinEnabled(true)
    setShowPinForm(false)
    setPinInput('')
    setPinConfirm('')
    setPinError(null)
    setPinSaved(true)
  }

  function handleDisablePin() {
    clearPin()
    setPinEnabled(false)
    setPinSaved(false)
    setPinInput('')
    setPinConfirm('')
    setPinError(null)
    setShowPinForm(false)
  }

  // ── Friday reminder time ─────────────────────────────────────────────────────
  const [reminderTime, setReminderTimeState] = useState(() => getReminderTime())
  const [reminderSaved, setReminderSaved] = useState(false)

  // ── Notification permission ───────────────────────────────────────────────────
  // A counter increment forces a re-render after requestPermission resolves.
  const [, forceUpdate] = useReducer((n: number) => n + 1, 0)

  function handleRequestPermission() {
    Notification.requestPermission().then(() => forceUpdate())
  }

  function handleSaveReminder() {
    setReminderTime(reminderTime)
    setReminderSaved(true)
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      <header className="mb-6 flex items-center gap-3">
        <div className="rounded-lg bg-gray-100 p-2 text-gray-600">
          <Settings size={20} aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-sm text-gray-500 mt-0.5">App configuration</p>
        </div>
      </header>

      {/* ── Mentor email ────────────────────────────────────────────────────── */}
      <section aria-label="Mentor email settings" className="mb-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">Mentor Email</h2>

        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <p className="text-xs text-gray-500">
            All mentor emails (birth alerts, kitten summaries, weekly reports) will be sent to this address.
          </p>

          <form
            aria-label="Mentor email form"
            onSubmit={(e) => { e.preventDefault(); handleSaveEmail() }}
            noValidate
            className="space-y-3"
          >
            <div>
              <label htmlFor="mentor-email" className="block text-sm font-medium text-gray-700 mb-1.5">
                Mentor email
              </label>
              <input
                id="mentor-email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(null); setEmailSaved(false) }}
                placeholder={DEFAULT_MENTOR_EMAIL}
                data-testid="mentor-email-input"
                className={inputClass(!!emailError)}
              />
              {emailError && (
                <p role="alert" className="mt-1 text-xs text-red-600" data-testid="mentor-email-error">
                  {emailError}
                </p>
              )}
            </div>

            {emailSaved && (
              <p role="status" className="text-xs font-medium text-green-700" data-testid="save-success">
                Saved.
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                data-testid="save-email-button"
                className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-violet-700"
              >
                Save
              </button>
              <button
                type="button"
                onClick={handleResetEmail}
                data-testid="reset-email-button"
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 active:bg-gray-50"
              >
                Reset to Default
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* ── PIN protection ──────────────────────────────────────────────────── */}
      <section aria-label="PIN protection settings" className="mb-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">PIN Protection</h2>

        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <p className="text-xs text-gray-500">
            When enabled, a 4-digit PIN is required to open the app or resume after 5 minutes in the background.
          </p>

          {pinEnabled ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-medium text-green-700 bg-green-100 rounded-full px-2 py-0.5"
                  data-testid="pin-enabled-badge"
                >
                  Enabled
                </span>
                {pinSaved && (
                  <p role="status" className="text-xs font-medium text-green-700" data-testid="pin-save-success">
                    PIN saved.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setShowPinForm(true); setPinSaved(false) }}
                  data-testid="change-pin-button"
                  className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 active:bg-gray-50"
                >
                  Change PIN
                </button>
                <button
                  type="button"
                  onClick={handleDisablePin}
                  data-testid="disable-pin-button"
                  className="flex-1 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 active:bg-red-100"
                >
                  Disable PIN
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowPinForm(true)}
              data-testid="enable-pin-button"
              className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-violet-700"
            >
              Enable PIN
            </button>
          )}

          {showPinForm && (
            <form
              aria-label="Set PIN form"
              onSubmit={(e) => { e.preventDefault(); handleSavePin() }}
              className="space-y-3 pt-2 border-t border-gray-100"
              data-testid="pin-form"
            >
              <div>
                <label htmlFor="pin-input" className="block text-sm font-medium text-gray-700 mb-1.5">
                  New PIN (4 digits)
                </label>
                <input
                  id="pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => { setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinError(null) }}
                  placeholder="••••"
                  data-testid="pin-new-input"
                  className={inputClass(!!pinError)}
                />
              </div>
              <div>
                <label htmlFor="pin-confirm" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Confirm PIN
                </label>
                <input
                  id="pin-confirm"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinConfirm}
                  onChange={(e) => { setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinError(null) }}
                  placeholder="••••"
                  data-testid="pin-confirm-input"
                  className={inputClass(!!pinError)}
                />
              </div>
              {pinError && (
                <p role="alert" className="text-xs text-red-600" data-testid="pin-error">
                  {pinError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  data-testid="save-pin-button"
                  className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-violet-700"
                >
                  Save PIN
                </button>
                <button
                  type="button"
                  onClick={() => { setShowPinForm(false); setPinInput(''); setPinConfirm(''); setPinError(null) }}
                  data-testid="cancel-pin-button"
                  className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 active:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* ── Friday reminder time ─────────────────────────────────────────────── */}
      <section aria-label="Friday reminder settings">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">Friday Report Reminder</h2>

        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <p className="text-xs text-gray-500">
            Time to show the Friday weight report reminder notification (browser permission required).
          </p>

          {typeof Notification !== 'undefined' && (
            <>
              {Notification.permission === 'granted' && (
                <p data-testid="notif-permission-granted" className="text-xs font-medium text-green-700">
                  Notifications enabled
                </p>
              )}
              {Notification.permission === 'denied' && (
                <p data-testid="notif-permission-denied" className="text-xs font-medium text-red-600">
                  Notifications blocked — enable in browser settings
                </p>
              )}
              {Notification.permission === 'default' && (
                <button
                  type="button"
                  data-testid="request-notif-permission-button"
                  onClick={handleRequestPermission}
                  className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-violet-700"
                >
                  Enable Notifications
                </button>
              )}
            </>
          )}

          <div>
            <label htmlFor="reminder-time" className="block text-sm font-medium text-gray-700 mb-1.5">
              Reminder time
            </label>
            <input
              id="reminder-time"
              type="time"
              value={reminderTime}
              onChange={(e) => { setReminderTimeState(e.target.value); setReminderSaved(false) }}
              data-testid="reminder-time-input"
              className={inputClass()}
            />
          </div>
          {reminderSaved && (
            <p role="status" className="text-xs font-medium text-green-700" data-testid="reminder-save-success">
              Saved.
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSaveReminder}
              data-testid="save-reminder-button"
              className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-violet-700"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => { setReminderTimeState(DEFAULT_REMINDER_TIME); setReminderSaved(false) }}
              data-testid="reset-reminder-button"
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 active:bg-gray-50"
            >
              Reset
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
