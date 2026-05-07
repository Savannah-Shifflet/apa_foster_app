/**
 * Persistent dismiss state for weight alerts, keyed by (kittenId + latestLogId).
 *
 * Dismiss is tied to the specific log entry that triggered it. When a new log
 * is saved, the latestLogId changes — so the previous dismissal no longer
 * matches and the alert re-triggers if the condition persists.
 */

const STORAGE_KEY = 'apa_weight_alert_dismissals'

function getStore(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

/**
 * Returns true when the alert for this kitten has already been dismissed
 * for this specific log entry (i.e. the user tapped "Dismiss" while
 * `latestLogId` was the most recent entry).
 */
export function isAlertDismissed(kittenId: string, latestLogId: string): boolean {
  return getStore()[kittenId] === latestLogId
}

/**
 * Persist that the user dismissed the alert for this kitten while
 * `latestLogId` was the triggering entry.
 */
export function dismissAlert(kittenId: string, latestLogId: string): void {
  const store = getStore()
  store[kittenId] = latestLogId
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}
