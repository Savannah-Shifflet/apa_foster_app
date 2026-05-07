/**
 * App settings stored in localStorage.
 * No server round-trip needed — all settings are per-device.
 */

export const DEFAULT_MENTOR_EMAIL = 'bbfostermentor@austinpetsalive.org'

const MENTOR_EMAIL_KEY = 'apa_mentor_email'

/** Returns the configured mentor email, falling back to the APA default. */
export function getMentorEmail(): string {
  try {
    return localStorage.getItem(MENTOR_EMAIL_KEY) ?? DEFAULT_MENTOR_EMAIL
  } catch {
    // localStorage can throw in some browser environments (e.g. private mode with storage blocked)
    return DEFAULT_MENTOR_EMAIL
  }
}

/** Persists a new mentor email address. */
export function setMentorEmail(email: string): void {
  localStorage.setItem(MENTOR_EMAIL_KEY, email)
}

/** Removes any saved override, restoring the APA default on next read. */
export function resetMentorEmail(): void {
  localStorage.removeItem(MENTOR_EMAIL_KEY)
}

// ─── PIN protection ───────────────────────────────────────────────────────────
// Stored in localStorage — UX protection only, not a security mechanism.

const PIN_ENABLED_KEY = 'apa_pin_enabled'
const PIN_KEY = 'apa_pin'

/** Returns true if PIN protection is currently enabled. */
export function isPinEnabled(): boolean {
  try {
    return localStorage.getItem(PIN_ENABLED_KEY) === 'true'
  } catch {
    return false
  }
}

/** Returns the stored 4-digit PIN string, or null if none is set. */
export function getStoredPin(): string | null {
  try {
    return localStorage.getItem(PIN_KEY)
  } catch {
    return null
  }
}

/** Sets the PIN and enables PIN protection. */
export function setPin(pin: string): void {
  localStorage.setItem(PIN_KEY, pin)
  localStorage.setItem(PIN_ENABLED_KEY, 'true')
}

/** Disables PIN protection and removes the stored PIN. */
export function clearPin(): void {
  localStorage.removeItem(PIN_KEY)
  localStorage.removeItem(PIN_ENABLED_KEY)
}

/** Returns true if `input` matches the stored PIN. */
export function verifyPin(input: string): boolean {
  const stored = getStoredPin()
  return stored !== null && stored === input
}

// ─── Friday reminder time ─────────────────────────────────────────────────────

export const DEFAULT_REMINDER_TIME = '09:00'
const REMINDER_TIME_KEY = 'apa_reminder_time'

/** Returns the configured Friday reminder time (HH:MM), defaulting to 09:00. */
export function getReminderTime(): string {
  try {
    return localStorage.getItem(REMINDER_TIME_KEY) ?? DEFAULT_REMINDER_TIME
  } catch {
    return DEFAULT_REMINDER_TIME
  }
}

/** Persists the Friday reminder time (HH:MM format). */
export function setReminderTime(time: string): void {
  localStorage.setItem(REMINDER_TIME_KEY, time)
}
