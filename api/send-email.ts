/**
 * POST /api/send-email
 *
 * Vercel Serverless Function — sends mentor emails via Resend.
 * The RESEND_API_KEY environment variable must be set in Vercel project settings
 * (NOT prefixed with VITE_ — this is server-side only and never exposed to the client).
 *
 * Request body:
 * {
 *   to:      string   // mentor email
 *   subject: string
 *   html:    string   // pre-rendered HTML body
 * }
 *
 * Response (200):
 * { success: true, id: string }
 *
 * Errors:
 * 400 — missing required fields
 * 405 — method not allowed
 * 500 — Resend API error or unexpected failure
 */
import { Resend } from 'resend'

// ── Types ──────────────────────────────────────────────────────────────────────

interface RequestBody {
  to?: string
  subject?: string
  html?: string
}

type Req = {
  method: string
  body: RequestBody
}

type Res = {
  status: (code: number) => { json: (body: unknown) => void }
}

// ── Handler ───────────────────────────────────────────────────────────────────

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' })
  }

  const { to, subject, html } = req.body ?? {}

  if (!to || !subject || !html) {
    return res
      .status(400)
      .json({ error: 'Missing required fields: to, subject, html' })
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return res
      .status(500)
      .json({ error: 'RESEND_API_KEY is not configured on the server.' })
  }

  const resend = new Resend(apiKey)

  try {
    const { data, error } = await resend.emails.send({
      from: 'APA Foster Tracker <noreply@resend.dev>',
      to,
      subject,
      html,
    })

    if (error) {
      return res.status(500).json({ error: error.message })
    }

    return res.status(200).json({ success: true, id: data?.id })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send email'
    return res.status(500).json({ error: message })
  }
}
