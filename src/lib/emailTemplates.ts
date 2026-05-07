/**
 * Email template builders.
 *
 * Each function accepts structured app data and returns a `{ subject, html }` pair
 * ready to hand off to `sendEmail()`. All user-supplied strings are HTML-escaped
 * before insertion, so these functions are safe to call with arbitrary foster/kitten data.
 */
import type { Foster, Kitten, FosterType } from '../types/database'
import type { LatestWeight } from './weightLogs'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDate(isoDate: string): string {
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

const FOSTER_TYPE_LABEL: Record<FosterType, string> = {
  pregnant_cat: 'Pregnant cat',
  nursing_mom: 'Nursing mom',
  bottle_baby: 'Bottle baby',
  dog: 'Dog',
  cat: 'Cat',
}

// ─── Birth Alert Email ────────────────────────────────────────────────────────

/**
 * Builds the birth-alert email sent to the mentor immediately after birth is logged.
 * Subject and body both incorporate the foster's name and birth date.
 */
export function buildBirthAlertEmail(foster: Foster): { subject: string; html: string } {
  const name = escapeHtml(foster.name)
  const birthDate = foster.birth_date ? escapeHtml(formatDate(foster.birth_date)) : 'today'
  const typeLabel = escapeHtml(FOSTER_TYPE_LABEL[foster.type] ?? foster.type)
  const apaRow = foster.apa_number
    ? `<p style="margin:4px 0;">APA #: ${escapeHtml(foster.apa_number)}</p>`
    : ''

  const subject = `Birth Alert — ${foster.name} has given birth`

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827;">
  <h2 style="color:#7c3aed;margin-top:0;">Birth Alert</h2>
  <p style="margin:0 0 16px;">Hi,</p>
  <p style="margin:0 0 16px;">
    My foster, <strong>${name}</strong>, gave birth on <strong>${birthDate}</strong>.
  </p>
  <p style="margin:0 0 16px;">
    I'll follow up shortly with kitten details (count, gender, color/markings) once I've had a chance to assess the litter.
  </p>
  <div style="background:#f9fafb;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
    <p style="margin:4px 0;font-size:13px;color:#6b7280;">Foster info</p>
    <p style="margin:4px 0;">Name: ${name}</p>
    <p style="margin:4px 0;">Type: ${typeLabel}</p>
    ${apaRow}
  </div>
  <p style="margin:0 0 16px;">Thank you,<br>Your APA Foster</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
  <p style="font-size:11px;color:#9ca3af;margin:0;">Sent via APA Foster Tracker</p>
</body>
</html>`

  return { subject, html }
}

// ─── Kitten Summary Email ─────────────────────────────────────────────────────

const GENDER_LABEL: Record<string, string> = {
  female: 'Female',
  male: 'Male',
  unknown: 'Unknown',
}

/**
 * Builds the kitten summary email sent to the mentor after the litter is assessed.
 *
 * Returns:
 *   - `subject`: email subject line
 *   - `editableText`: plain-text body pre-filled in the editable textarea
 *   - `html`: full HTML email generated from `editableText` (can be rebuilt via `wrapKittenSummaryHtml`)
 */
export function buildKittenSummaryEmail(
  foster: Foster,
  kittens: Kitten[],
  birthWeights: Map<string, number>,
): { subject: string; html: string; editableText: string } {
  const subject = `Kitten Summary — ${foster.name}`
  const litterLabel = foster.litter_letter
    ? `${foster.litter_letter.toUpperCase()} litter`
    : 'litter'

  const kittenLines = kittens
    .map((k, i) => {
      const displayName = k.name ?? k.placeholder_name ?? `Kitten ${i + 1}`
      const gender = k.gender ? (GENDER_LABEL[k.gender] ?? k.gender) : 'Unknown'
      const color = k.color_markings ?? 'not recorded'
      const weight = birthWeights.get(k.id)
      const weightStr = weight !== undefined ? `${weight}g` : 'not recorded'
      return [`${displayName}`, `  Gender: ${gender}`, `  Color: ${color}`, `  Birth weight: ${weightStr}`].join('\n')
    })
    .join('\n\n')

  const editableText = [`${foster.name}'s kittens — ${litterLabel}`, '', kittenLines].join('\n')
  const html = wrapKittenSummaryHtml(foster, editableText)

  return { subject, html, editableText }
}

/**
 * Wraps an edited kitten summary plain-text body in a full HTML email template.
 * The edited text is HTML-escaped before insertion.
 */
export function wrapKittenSummaryHtml(foster: Foster, editedText: string): string {
  const name = escapeHtml(foster.name)
  const body = escapeHtml(editedText)

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827;">
  <h2 style="color:#7c3aed;margin-top:0;">Kitten Summary</h2>
  <p style="margin:0 0 16px;">Hi,</p>
  <p style="margin:0 0 16px;">Here is the kitten summary for <strong>${name}</strong>'s litter:</p>
  <pre style="background:#f9fafb;border-radius:8px;padding:12px 16px;margin:0 0 16px;font-family:inherit;font-size:13px;white-space:pre-wrap;word-break:break-word;">${body}</pre>
  <p style="margin:0 0 16px;">Thank you,<br>Your APA Foster</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
  <p style="font-size:11px;color:#9ca3af;margin:0;">Sent via APA Foster Tracker</p>
</body>
</html>`
}

// ─── Weekly Weight Report Email ───────────────────────────────────────────────

const STALE_DAYS = 7

function daysBetween(isoTimestamp: string, isoDate: string): number {
  const a = new Date(isoTimestamp).getTime()
  const b = new Date(isoDate + 'T00:00:00').getTime()
  return (b - a) / (1000 * 60 * 60 * 24)
}

/**
 * Builds the Friday weight report email sent to the mentor each week.
 *
 * Returns:
 *   - `subject`: email subject line
 *   - `editableText`: plain-text body pre-filled in the editable textarea
 *   - `html`: full HTML email generated from `editableText`
 *   - `staleKittenIds`: IDs of kittens with no weight log or a log older than 7 days
 */
export function buildWeeklyWeightEmail(
  foster: Foster,
  kittens: Kitten[],
  latestWeights: Map<string, LatestWeight>,
  kittenNotes: Map<string, string>,
  today: string, // ISO date string (YYYY-MM-DD)
): {
  subject: string
  editableText: string
  html: string
  staleKittenIds: string[]
} {
  const subject = `Friday Weight Report — ${foster.name}`
  const staleKittenIds: string[] = []

  const kittenLines = kittens.map((k, i) => {
    const displayName = k.name ?? k.placeholder_name ?? `Kitten ${i + 1}`
    const latest = latestWeights.get(k.id)
    const note = kittenNotes.get(k.id)?.trim()

    let weightLine: string
    if (!latest) {
      staleKittenIds.push(k.id)
      weightLine = `${displayName}: No weight logged`
    } else if (daysBetween(latest.loggedAt, today) > STALE_DAYS) {
      staleKittenIds.push(k.id)
      weightLine = `${displayName}: ${latest.weight}g  ⚠ No weight in ${STALE_DAYS} days`
    } else {
      weightLine = `${displayName}: ${latest.weight}g`
    }

    return note ? `${weightLine}\n  Note: ${note}` : weightLine
  })

  const litterLabel = foster.litter_letter
    ? `${foster.litter_letter.toUpperCase()} litter`
    : 'litter'

  const editableText = [
    `Friday Weight Report — ${foster.name}'s ${litterLabel}`,
    '',
    ...kittenLines,
  ].join('\n')

  const html = wrapWeeklyWeightHtml(foster, editableText)

  return { subject, editableText, html, staleKittenIds }
}

/**
 * Wraps an edited weekly weight plain-text body in a full HTML email template.
 * The edited text is HTML-escaped before insertion.
 */
export function wrapWeeklyWeightHtml(foster: Foster, editedText: string): string {
  const name = escapeHtml(foster.name)
  const body = escapeHtml(editedText)

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827;">
  <h2 style="color:#7c3aed;margin-top:0;">Friday Weight Report</h2>
  <p style="margin:0 0 16px;">Hi,</p>
  <p style="margin:0 0 16px;">Here is this week's weight update for <strong>${name}</strong>'s litter:</p>
  <pre style="background:#f9fafb;border-radius:8px;padding:12px 16px;margin:0 0 16px;font-family:inherit;font-size:13px;white-space:pre-wrap;word-break:break-word;">${body}</pre>
  <p style="margin:0 0 16px;">Thank you,<br>Your APA Foster</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
  <p style="font-size:11px;color:#9ca3af;margin:0;">Sent via APA Foster Tracker</p>
</body>
</html>`
}
