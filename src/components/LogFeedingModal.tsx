import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { createWeightLog } from '../lib/weightLogs'
import { kittenDisplayName } from './KittenCard'
import type { Kitten, FeedingType } from '../types/database'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns current local time in the format datetime-local inputs expect: "YYYY-MM-DDTHH:mm" */
function nowAsDatetimeLocal(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().slice(0, 16)
}

function inputClass(hasError = false): string {
  return [
    'w-full rounded-lg border px-3 py-2.5 text-sm text-gray-900 bg-white',
    'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300',
  ].join(' ')
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface LogFeedingModalProps {
  kitten: Kitten
  onSaved: () => void
  onClose: () => void
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function LogFeedingModal({ kitten, onSaved, onClose }: LogFeedingModalProps) {
  const [loggedAt, setLoggedAt] = useState(nowAsDatetimeLocal)
  const [feedingType, setFeedingType] = useState<FeedingType>('bottle')
  const [preWeightG, setPreWeightG] = useState('')
  const [postWeightG, setPostWeightG] = useState('')
  const [notes, setNotes] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preWeightError, setPreWeightError] = useState<string | null>(null)

  const isWeightOnly = feedingType === 'weight_only'
  const displayName = kittenDisplayName(kitten)

  async function handleSave() {
    // Validate pre-weight
    const preVal = parseInt(preWeightG, 10)
    if (!preWeightG.trim() || isNaN(preVal) || preVal <= 0) {
      setPreWeightError('Pre-weight is required and must be a positive number.')
      return
    }
    setPreWeightError(null)

    setIsSaving(true)
    setError(null)
    try {
      await createWeightLog({
        kitten_id: kitten.id,
        logged_at: loggedAt,
        pre_weight_g: preVal,
        post_weight_g: (!isWeightOnly && postWeightG.trim()) ? parseInt(postWeightG, 10) : null,
        feeding_type: feedingType,
        notes: notes.trim() || null,
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save log.')
      setIsSaving(false)
    }
  }

  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      {/* Back / Cancel */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Go back"
        className="flex items-center gap-1 text-sm text-gray-500 mb-6 -ml-1 min-h-[44px]"
      >
        <ChevronLeft size={18} aria-hidden="true" />
        Cancel
      </button>

      <h1 className="text-2xl font-bold text-gray-900 mb-1">Log Feeding</h1>
      <p className="text-sm text-gray-500 mb-6">
        <span className="font-medium">{displayName}</span>
      </p>

      <form
        aria-label="Log feeding form"
        onSubmit={(e) => e.preventDefault()}
        className="space-y-4"
      >
        {/* Timestamp */}
        <div>
          <label htmlFor="log-feeding-time" className="block text-sm font-medium text-gray-700 mb-1.5">
            When
          </label>
          <input
            id="log-feeding-time"
            type="datetime-local"
            value={loggedAt}
            onChange={(e) => setLoggedAt(e.target.value)}
            className={inputClass()}
            data-testid="log-feeding-time"
          />
        </div>

        {/* Feeding type */}
        <div>
          <label htmlFor="log-feeding-type" className="block text-sm font-medium text-gray-700 mb-1.5">
            Type
          </label>
          <select
            id="log-feeding-type"
            value={feedingType}
            onChange={(e) => {
              setFeedingType(e.target.value as FeedingType)
              // Clear post-weight when switching to weight_only
              if (e.target.value === 'weight_only') setPostWeightG('')
            }}
            className={inputClass()}
            data-testid="log-feeding-type"
          >
            <option value="bottle">Bottle</option>
            <option value="nursing">Nursing</option>
            <option value="gruel">Gruel</option>
            <option value="syringe">Syringe</option>
            <option value="weight_only">Weight only</option>
          </select>
        </div>

        {/* Pre-weight */}
        <div>
          <label htmlFor="log-pre-weight" className="block text-sm font-medium text-gray-700 mb-1.5">
            Pre-weight (g){' '}
            <span className="text-red-500" aria-hidden="true">*</span>
          </label>
          <input
            id="log-pre-weight"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={preWeightG}
            onChange={(e) => {
              setPreWeightError(null)
              setPreWeightG(e.target.value)
            }}
            placeholder="e.g. 85"
            aria-required="true"
            className={inputClass(!!preWeightError)}
            data-testid="log-pre-weight"
          />
          {preWeightError && (
            <p role="alert" className="mt-1 text-xs text-red-600" data-testid="pre-weight-error">
              {preWeightError}
            </p>
          )}
        </div>

        {/* Post-weight — hidden for weight_only */}
        {!isWeightOnly && (
          <div>
            <label htmlFor="log-post-weight" className="block text-sm font-medium text-gray-700 mb-1.5">
              Post-weight (g){' '}
              <span className="font-normal text-gray-400 text-xs">Optional</span>
            </label>
            <input
              id="log-post-weight"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={postWeightG}
              onChange={(e) => setPostWeightG(e.target.value)}
              placeholder="e.g. 92"
              className={inputClass()}
              data-testid="log-post-weight"
            />
          </div>
        )}

        {/* Notes */}
        <div>
          <label htmlFor="log-notes" className="block text-sm font-medium text-gray-700 mb-1.5">
            Notes{' '}
            <span className="font-normal text-gray-400 text-xs">Optional</span>
          </label>
          <input
            id="log-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any observations…"
            className={inputClass()}
            data-testid="log-notes"
          />
        </div>

        {/* Error banner */}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3 pt-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
          >
            {isSaving ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
