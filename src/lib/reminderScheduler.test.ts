import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock settings module
vi.mock('./settings', () => ({
  getReminderTime: vi.fn().mockReturnValue('09:00'),
}))

// Mock the notification bridge so we can control Notification behaviour
vi.mock('./notificationBridge', () => ({
  isNotificationSupported: vi.fn().mockReturnValue(true),
  getNotificationPermission: vi.fn().mockReturnValue('granted' as NotificationPermission),
  showNotification: vi.fn(),
}))

import { startReminderScheduler } from './reminderScheduler'
import { getReminderTime } from './settings'
import {
  isNotificationSupported,
  getNotificationPermission,
  showNotification,
} from './notificationBridge'

// 2025-05-09 is a Friday.
// We start at 08:59:00 so that after one 60-second interval tick, the clock
// reads 09:00:00, matching the default reminder time of '09:00'.
const FRIDAY_08_59 = new Date('2025-05-09T08:59:00')
const FRIDAY_ISO = '2025-05-09'
const DEDUP_KEY = `apa_reminder_sent_${FRIDAY_ISO}`

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(FRIDAY_08_59)
  localStorage.clear()
  // Reset all mock implementations after vi.clearAllMocks() in afterEach
  vi.mocked(getReminderTime).mockReturnValue('09:00')
  vi.mocked(isNotificationSupported).mockReturnValue(true)
  vi.mocked(getNotificationPermission).mockReturnValue('granted')
  vi.mocked(showNotification).mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  localStorage.clear()
})

describe('startReminderScheduler', () => {
  it('returns a cleanup function that can be called without throwing', () => {
    const cleanup = startReminderScheduler()
    expect(() => cleanup()).not.toThrow()
  })

  it('does NOT fire when Notification.permission is "default"', () => {
    vi.mocked(getNotificationPermission).mockReturnValue('default')
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).not.toHaveBeenCalled()
    cleanup()
  })

  it('does NOT fire when Notification.permission is "denied"', () => {
    vi.mocked(getNotificationPermission).mockReturnValue('denied')
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).not.toHaveBeenCalled()
    cleanup()
  })

  it('does NOT fire when today is not Friday (Thursday)', () => {
    // 2025-05-08 is a Thursday; start at 08:59 so +60s lands at 09:00 on Thursday
    vi.setSystemTime(new Date('2025-05-08T08:59:00'))
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).not.toHaveBeenCalled()
    cleanup()
  })

  it('does NOT fire when current time does not match reminder time', () => {
    // Reminder is 09:00; start at 09:59 so +60s lands at 10:00, which won't match
    vi.setSystemTime(new Date('2025-05-09T09:59:00'))
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).not.toHaveBeenCalled()
    cleanup()
  })

  it('DOES fire Notification when permission=granted, Friday, time matches, no dedup key', () => {
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).toHaveBeenCalledOnce()
    expect(showNotification).toHaveBeenCalledWith('APA Foster Tracker', {
      body: 'Friday weight report — log weights and send to mentor.',
    })
    expect(localStorage.getItem(DEDUP_KEY)).toBe('1')
    cleanup()
  })

  it('does NOT fire again when dedup key is already in localStorage for today', () => {
    localStorage.setItem(DEDUP_KEY, '1')
    const cleanup = startReminderScheduler()
    vi.advanceTimersByTime(60_000)
    expect(showNotification).not.toHaveBeenCalled()
    cleanup()
  })

  it('cleanup function stops the interval — no additional notifications after cleanup', () => {
    const cleanup = startReminderScheduler()
    // Fire once successfully
    vi.advanceTimersByTime(60_000)
    expect(showNotification).toHaveBeenCalledOnce()

    cleanup()

    // Remove dedup key and advance again — should NOT fire again
    localStorage.removeItem(DEDUP_KEY)
    vi.mocked(showNotification).mockClear()
    vi.advanceTimersByTime(120_000)
    expect(showNotification).not.toHaveBeenCalled()
  })
})
