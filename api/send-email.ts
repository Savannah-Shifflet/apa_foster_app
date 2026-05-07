/**
 * POST /api/send-email
 *
 * Placeholder — implemented in Phase 3 (Email Infrastructure).
 *
 * This Vercel Serverless Function will use Resend to send mentor emails.
 * The RESEND_API_KEY environment variable must be set in Vercel project settings
 * (NOT prefixed with VITE_ — this is server-side only).
 *
 * Expected request body (Phase 3):
 * {
 *   type: 'birth_alert' | 'kitten_summary' | 'weekly_weight'
 *   to: string        // mentor email from app settings
 *   subject: string
 *   body: string      // pre-rendered HTML or plain text
 *   fosterid: string  // for logging
 * }
 */
export default function handler(
  _req: { method: string; body: unknown },
  res: { status: (code: number) => { json: (body: unknown) => void } },
) {
  res.status(501).json({
    error: 'Email sending not yet implemented.',
    message: 'Phase 3 (Email Infrastructure) will wire up Resend here.',
  })
}
