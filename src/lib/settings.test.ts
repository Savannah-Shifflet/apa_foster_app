import { describe, it, expect, afterEach } from 'vitest'
import {
  getMentorEmail, setMentorEmail, resetMentorEmail, DEFAULT_MENTOR_EMAIL,
  isPinEnabled, getStoredPin, setPin, clearPin, verifyPin,
  getReminderTime, setReminderTime, DEFAULT_REMINDER_TIME,
} from './settings'

// happy-dom provides localStorage; clear it between tests
afterEach(() => localStorage.clear())

// ─── getMentorEmail ───────────────────────────────────────────────────────────

describe('getMentorEmail', () => {
  it('returns the APA default when nothing is stored', () => {
    expect(getMentorEmail()).toBe(DEFAULT_MENTOR_EMAIL)
  })

  it('returns the saved value after setMentorEmail', () => {
    setMentorEmail('mentor@example.com')
    expect(getMentorEmail()).toBe('mentor@example.com')
  })

  it('still returns default for a different key-value (isolation check)', () => {
    localStorage.setItem('unrelated_key', 'something')
    expect(getMentorEmail()).toBe(DEFAULT_MENTOR_EMAIL)
  })
})

// ─── setMentorEmail ───────────────────────────────────────────────────────────

describe('setMentorEmail', () => {
  it('persists across multiple reads', () => {
    setMentorEmail('persistent@example.com')
    expect(getMentorEmail()).toBe('persistent@example.com')
    expect(getMentorEmail()).toBe('persistent@example.com')
  })

  it('overwrites a previous value', () => {
    setMentorEmail('first@example.com')
    setMentorEmail('second@example.com')
    expect(getMentorEmail()).toBe('second@example.com')
  })
})

// ─── resetMentorEmail ─────────────────────────────────────────────────────────

describe('resetMentorEmail', () => {
  it('restores the default after a custom value was set', () => {
    setMentorEmail('custom@example.com')
    resetMentorEmail()
    expect(getMentorEmail()).toBe(DEFAULT_MENTOR_EMAIL)
  })

  it('is safe to call when nothing is stored', () => {
    expect(() => resetMentorEmail()).not.toThrow()
    expect(getMentorEmail()).toBe(DEFAULT_MENTOR_EMAIL)
  })
})

// ─── PIN protection ───────────────────────────────────────────────────────────

describe('isPinEnabled', () => {
  it('returns false when nothing is stored', () => {
    expect(isPinEnabled()).toBe(false)
  })

  it('returns true after setPin is called', () => {
    setPin('1234')
    expect(isPinEnabled()).toBe(true)
  })

  it('returns false after clearPin is called', () => {
    setPin('1234')
    clearPin()
    expect(isPinEnabled()).toBe(false)
  })
})

describe('setPin / getStoredPin', () => {
  it('stores the PIN and enables protection', () => {
    setPin('5678')
    expect(getStoredPin()).toBe('5678')
    expect(isPinEnabled()).toBe(true)
  })

  it('overwrites a previous PIN', () => {
    setPin('1111')
    setPin('9999')
    expect(getStoredPin()).toBe('9999')
  })
})

describe('clearPin', () => {
  it('removes stored PIN and disables protection', () => {
    setPin('1234')
    clearPin()
    expect(getStoredPin()).toBeNull()
    expect(isPinEnabled()).toBe(false)
  })

  it('is safe to call when no PIN is set', () => {
    expect(() => clearPin()).not.toThrow()
  })
})

describe('verifyPin', () => {
  it('returns true when input matches stored PIN', () => {
    setPin('4321')
    expect(verifyPin('4321')).toBe(true)
  })

  it('returns false when input does not match stored PIN', () => {
    setPin('4321')
    expect(verifyPin('0000')).toBe(false)
  })

  it('returns false when no PIN is stored', () => {
    expect(verifyPin('1234')).toBe(false)
  })
})

// ─── Friday reminder time ─────────────────────────────────────────────────────

describe('getReminderTime', () => {
  it('returns the default when nothing is stored', () => {
    expect(getReminderTime()).toBe(DEFAULT_REMINDER_TIME)
  })

  it('returns the saved value after setReminderTime', () => {
    setReminderTime('14:30')
    expect(getReminderTime()).toBe('14:30')
  })
})

describe('setReminderTime', () => {
  it('persists across reads', () => {
    setReminderTime('08:00')
    expect(getReminderTime()).toBe('08:00')
    expect(getReminderTime()).toBe('08:00')
  })

  it('overwrites a previous value', () => {
    setReminderTime('09:00')
    setReminderTime('17:00')
    expect(getReminderTime()).toBe('17:00')
  })
})
