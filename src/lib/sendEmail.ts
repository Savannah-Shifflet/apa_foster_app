/**
 * Client-side email send helper.
 *
 * Orchestrates two steps:
 * 1. POST to /api/send-email  (Vercel serverless — never exposes RESEND_API_KEY to the browser)
 * 2. Write to email_logs via Supabase  (audit trail — records what was sent and when)
 *
 * Throws if either step fails. The log is only written after a confirmed successful send,
 * so a failed Resend call will never produce a ghost log entry.
 */
import { createEmailLog } from './emailLogs'
import type { EmailType } from '../types/database'

export interface SendEmailInput {
  /** Recipient address — typically the mentor email from settings. */
  to: string
  subject: string
  /** Pre-rendered HTML body. */
  html: string
  /** Email type for the audit log. */
  type: EmailType
  /** Foster ID for the audit log. */
  fosterId: string
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const response = await fetch('/api/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: input.to,
      subject: input.subject,
      html: input.html,
    }),
  })

  if (!response.ok) {
    let errorMsg = `Email send failed (${response.status})`
    try {
      const body = await response.json()
      if (typeof body.error === 'string') errorMsg = body.error
    } catch {
      // ignore JSON parse failure — use the default message above
    }
    throw new Error(errorMsg)
  }

  // Log the send to Supabase only after confirmed success
  await createEmailLog({
    foster_id: input.fosterId,
    type: input.type,
    subject: input.subject,
    body: input.html,
  })
}
