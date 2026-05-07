import { getReminderTime } from './settings'
import { isNotificationSupported, getNotificationPermission, showNotification } from './notificationBridge'

/**
 * Starts a polling interval that fires a browser notification on Fridays
 * at the configured reminder time (once per day, deduplicated via localStorage).
 *
 * @returns A cleanup function that clears the interval.
 */
export function startReminderScheduler(): () => void {
  // SSR / test environments without Notification API
  if (!isNotificationSupported()) {
    return () => { /* no-op */ }
  }

  const intervalId = setInterval(() => {
    if (getNotificationPermission() !== 'granted') return

    const now = new Date()

    // Only fire on Fridays
    if (now.getDay() !== 5) return

    // Current time as HH:MM
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const currentTime = `${hh}:${mm}`

    const reminderTime = getReminderTime()
    if (currentTime !== reminderTime) return

    // Deduplication key for today
    const todayISO = now.toISOString().slice(0, 10) // YYYY-MM-DD
    const dedupKey = `apa_reminder_sent_${todayISO}`
    if (localStorage.getItem(dedupKey)) return

    // Fire the notification
    showNotification('APA Foster Tracker', {
      body: 'Friday weight report — log weights and send to mentor.',
    })

    localStorage.setItem(dedupKey, '1')
  }, 60_000)

  return () => clearInterval(intervalId)
}
