import { useState, useEffect, useCallback } from 'react'
import { AlertTriangle, Send, ChevronLeft } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import { getLatestWeightsForKittens } from '../lib/weightLogs'
import type { LatestWeight } from '../lib/weightLogs'
import {
  buildWeeklyWeightEmail,
  wrapWeeklyWeightHtml,
} from '../lib/emailTemplates'
import { sendEmail } from '../lib/sendEmail'
import { getMentorEmail } from '../lib/settings'
import type { Foster, Kitten } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep = 'loading' | 'compose' | 'preview' | 'sent' | 'error'
type SendState = 'idle' | 'sending' | 'error'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatWeight(w: LatestWeight): string {
  return `${w.weight}g`
}

function formatLoggedAt(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function isStale(loggedAt: string, today: string): boolean {
  const ms = new Date(today + 'T00:00:00').getTime() - new Date(loggedAt).getTime()
  return ms / (1000 * 60 * 60 * 24) > 7
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface KittenRowProps {
  kitten: Kitten
  latest: LatestWeight | undefined
  today: string
  note: string
  onNoteChange: (id: string, value: string) => void
}

function KittenRow({ kitten, latest, today, note, onNoteChange }: KittenRowProps) {
  const displayName = kitten.name ?? kitten.placeholder_name ?? 'Kitten'
  const stale = !latest || isStale(latest.loggedAt, today)

  return (
    <div
      className={[
        'rounded-xl border p-4 space-y-2',
        stale ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-white',
      ].join(' ')}
      data-testid={`kitten-row-${kitten.id}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-gray-900">{displayName}</span>
        <div className="flex items-center gap-1.5">
          {stale && (
            <span
              className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700"
              data-testid={`stale-warning-${kitten.id}`}
            >
              <AlertTriangle size={10} aria-hidden="true" />
              No recent weight
            </span>
          )}
          {latest && (
            <span className="text-sm font-semibold text-gray-700">
              {formatWeight(latest)}
            </span>
          )}
          {latest && !stale && (
            <span className="text-xs text-gray-400">{formatLoggedAt(latest.loggedAt)}</span>
          )}
        </div>
      </div>

      <textarea
        rows={2}
        placeholder="Optional note for this kitten…"
        value={note}
        onChange={(e) => onNoteChange(kitten.id, e.target.value)}
        data-testid={`note-input-${kitten.id}`}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
      />
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const [step, setStep] = useState<PageStep>('loading')
  const [foster, setFoster] = useState<Foster | null>(null)
  const [kittens, setKittens] = useState<Kitten[]>([])
  const [latestWeights, setLatestWeights] = useState<Map<string, LatestWeight>>(new Map())
  const [notes, setNotes] = useState<Map<string, string>>(new Map())
  const [today, setToday] = useState('')

  // Preview state
  const [previewBody, setPreviewBody] = useState('')
  const [previewSubject, setPreviewSubject] = useState('')
  const [staleIds, setStaleIds] = useState<string[]>([])

  // Send state
  const [sendState, setSendState] = useState<SendState>('idle')
  const [sendError, setSendError] = useState<string | null>(null)

  // ── Load data ───────────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    setStep('loading')
    try {
      const f = await getActiveFoster()
      if (!f) {
        setFoster(null)
        setStep('compose')
        return
      }
      setFoster(f)

      const k = await getKittensForFoster(f.id)
      const active = k.filter((kit) => kit.status === 'active')
      setKittens(active)

      const weights = await getLatestWeightsForKittens(active.map((kit) => kit.id))
      setLatestWeights(weights)

      // Pre-fill per-kitten note from kitten.notes
      const initialNotes = new Map<string, string>()
      for (const kit of active) {
        if (kit.notes) initialNotes.set(kit.id, kit.notes)
      }
      setNotes(initialNotes)

      setToday(new Date().toISOString().split('T')[0])
      setStep('compose')
    } catch {
      setStep('error')
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // ── Handlers ────────────────────────────────────────────────────────────────

  function handleNoteChange(kittenId: string, value: string) {
    setNotes((prev) => {
      const next = new Map(prev)
      next.set(kittenId, value)
      return next
    })
  }

  function handleGeneratePreview() {
    if (!foster) return
    const { subject, editableText, staleKittenIds } = buildWeeklyWeightEmail(
      foster,
      kittens,
      latestWeights,
      notes,
      today,
    )
    setPreviewSubject(subject)
    setPreviewBody(editableText)
    setStaleIds(staleKittenIds)
    setSendState('idle')
    setSendError(null)
    setStep('preview')
  }

  async function handleSend() {
    if (!foster) return
    setSendState('sending')
    setSendError(null)
    try {
      const html = wrapWeeklyWeightHtml(foster, previewBody)
      await sendEmail({
        to: getMentorEmail(),
        subject: previewSubject,
        html,
        type: 'weekly_weight',
        fosterId: foster.id,
      })
      setStep('sent')
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send email.')
      setSendState('error')
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
        <p className="mt-0.5 text-sm text-gray-500">Weekly weight report</p>
      </header>

      {/* Loading */}
      {step === 'loading' && (
        <div
          className="rounded-xl border border-gray-200 bg-white p-6 text-center"
          aria-label="Loading"
        >
          <p className="text-sm text-gray-400">Loading…</p>
        </div>
      )}

      {/* Error */}
      {step === 'error' && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-600">Failed to load report data. Please try again.</p>
        </div>
      )}

      {/* Compose — no active foster */}
      {step === 'compose' && !foster && (
        <div
          className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center"
          data-testid="reports-no-foster"
        >
          <p className="text-sm text-gray-500 font-medium">No active foster</p>
          <p className="mt-1 text-xs text-gray-400">
            Create a foster record to generate a weight report
          </p>
        </div>
      )}

      {/* Compose — no active kittens */}
      {step === 'compose' && foster && kittens.length === 0 && (
        <div
          className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center"
          data-testid="reports-no-kittens"
        >
          <p className="text-sm text-gray-500 font-medium">No kittens yet</p>
          <p className="mt-1 text-xs text-gray-400">
            Add kittens to the foster record to generate a report
          </p>
        </div>
      )}

      {/* Compose — kitten list */}
      {step === 'compose' && foster && kittens.length > 0 && (
        <section aria-label="Weekly weight report" data-testid="compose-section">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">
            Friday Weight Report
            <span className="ml-1.5 text-gray-400 font-normal">— {foster.name}</span>
          </h2>

          <div className="space-y-3 mb-5">
            {kittens.map((k) => (
              <KittenRow
                key={k.id}
                kitten={k}
                latest={latestWeights.get(k.id)}
                today={today}
                note={notes.get(k.id) ?? ''}
                onNoteChange={handleNoteChange}
              />
            ))}
          </div>

          <button
            onClick={handleGeneratePreview}
            data-testid="generate-preview-button"
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white active:bg-violet-700"
          >
            <Send size={16} aria-hidden="true" />
            Preview Email
          </button>
        </section>
      )}

      {/* Preview */}
      {step === 'preview' && (
        <section aria-label="Email preview" data-testid="preview-section">
          <button
            onClick={() => setStep('compose')}
            className="mb-4 flex items-center gap-1 text-sm text-violet-600 font-medium"
            data-testid="back-to-compose-button"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Back
          </button>

          <div className="space-y-4">
            {/* Stale warning banner */}
            {staleIds.length > 0 && (
              <div
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
                data-testid="stale-warning-banner"
              >
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-amber-800">
                  {staleIds.length === 1
                    ? '1 kitten has no weight logged in the past 7 days.'
                    : `${staleIds.length} kittens have no weight logged in the past 7 days.`}
                </p>
              </div>
            )}

            {/* Recipient */}
            <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 space-y-1">
              <p className="text-xs text-gray-400">To</p>
              <p
                className="text-sm font-medium text-gray-900"
                data-testid="preview-to"
              >
                {getMentorEmail()}
              </p>
              <p className="text-xs text-gray-400 mt-1">Subject</p>
              <p
                className="text-sm font-medium text-gray-900"
                data-testid="preview-subject"
              >
                {previewSubject}
              </p>
            </div>

            {/* Editable body */}
            <textarea
              rows={12}
              value={previewBody}
              onChange={(e) => setPreviewBody(e.target.value)}
              data-testid="preview-body-textarea"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
            />

            {/* Send error */}
            {sendState === 'error' && sendError && (
              <p
                role="alert"
                className="text-xs text-red-600 font-medium"
                data-testid="send-error"
              >
                {sendError}
              </p>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              <button
                onClick={() => setStep('compose')}
                className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 active:bg-gray-50"
                data-testid="edit-button"
              >
                Edit
              </button>
              <button
                onClick={handleSend}
                disabled={sendState === 'sending'}
                data-testid="send-button"
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white active:bg-violet-700 disabled:opacity-50"
              >
                <Send size={16} aria-hidden="true" />
                {sendState === 'sending' ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Sent */}
      {step === 'sent' && (
        <section aria-label="Report sent" data-testid="sent-section">
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-5 text-center mb-4">
            <p
              className="text-sm font-semibold text-green-800"
              data-testid="sent-status"
            >
              ✓ Report sent to {getMentorEmail()}
            </p>
          </div>
          <button
            onClick={fetchData}
            data-testid="done-button"
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 active:bg-gray-50"
          >
            Done
          </button>
        </section>
      )}
    </div>
  )
}
