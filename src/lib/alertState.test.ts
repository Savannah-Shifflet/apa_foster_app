import { describe, it, expect, afterEach } from 'vitest'
import { isAlertDismissed, dismissAlert } from './alertState'

// happy-dom provides localStorage; clear it between tests
afterEach(() => localStorage.clear())

// ─── isAlertDismissed ─────────────────────────────────────────────────────────

describe('isAlertDismissed', () => {
  it('returns false when alert has never been dismissed', () => {
    expect(isAlertDismissed('kitten-1', 'log-1')).toBe(false)
  })

  it('returns true when dismissed for the exact logId', () => {
    dismissAlert('kitten-1', 'log-1')
    expect(isAlertDismissed('kitten-1', 'log-1')).toBe(true)
  })

  it('returns false when dismissed for a different logId (new entry triggers re-check)', () => {
    dismissAlert('kitten-1', 'log-1')
    expect(isAlertDismissed('kitten-1', 'log-2')).toBe(false)
  })

  it('is independent per kitten', () => {
    dismissAlert('kitten-1', 'log-1')
    expect(isAlertDismissed('kitten-2', 'log-1')).toBe(false)
  })

  it('handles multiple kittens independently', () => {
    dismissAlert('kitten-1', 'log-a')
    dismissAlert('kitten-2', 'log-b')
    expect(isAlertDismissed('kitten-1', 'log-a')).toBe(true)
    expect(isAlertDismissed('kitten-2', 'log-b')).toBe(true)
    expect(isAlertDismissed('kitten-1', 'log-b')).toBe(false)
    expect(isAlertDismissed('kitten-2', 'log-a')).toBe(false)
  })
})

// ─── dismissAlert ─────────────────────────────────────────────────────────────

describe('dismissAlert', () => {
  it('persists across multiple reads', () => {
    dismissAlert('kitten-1', 'log-1')
    expect(isAlertDismissed('kitten-1', 'log-1')).toBe(true)
    expect(isAlertDismissed('kitten-1', 'log-1')).toBe(true)
  })

  it('overwrites previous dismissal for the same kitten with a new logId', () => {
    dismissAlert('kitten-1', 'log-1')
    dismissAlert('kitten-1', 'log-2')
    expect(isAlertDismissed('kitten-1', 'log-1')).toBe(false)
    expect(isAlertDismissed('kitten-1', 'log-2')).toBe(true)
  })

  it('does not affect other kittens when overwriting', () => {
    dismissAlert('kitten-1', 'log-1')
    dismissAlert('kitten-2', 'log-1')
    dismissAlert('kitten-1', 'log-2') // overwrite kitten-1
    expect(isAlertDismissed('kitten-2', 'log-1')).toBe(true)
  })
})
