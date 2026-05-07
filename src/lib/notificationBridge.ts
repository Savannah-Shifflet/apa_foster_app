/**
 * Thin wrapper around the browser Notification API.
 * Separated into its own module so tests can mock it via vi.mock.
 */

/** Returns true if the Notification API is available in this environment. */
export function isNotificationSupported(): boolean {
  return typeof Notification !== 'undefined'
}

/** Returns the current notification permission, or 'denied' if unsupported. */
export function getNotificationPermission(): NotificationPermission {
  if (typeof Notification === 'undefined') return 'denied'
  return Notification.permission
}

/** Shows a browser notification. No-op if the API is unavailable. */
export function showNotification(title: string, options?: NotificationOptions): void {
  if (typeof Notification === 'undefined') return
  new Notification(title, options)
}
