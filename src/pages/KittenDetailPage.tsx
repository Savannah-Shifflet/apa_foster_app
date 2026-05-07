import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ChevronLeft, Pencil, AlertTriangle, X, CheckCircle, Clock, Circle } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import { getKittenById, updateKittenName, markKittenAdopted, updateKittenNotes } from '../lib/kittens'
import { getWeightLogsForKitten, getWeightDelta, isWeightFlagged, getWeightStagnationHours, getForceFeedingTarget4Pct } from '../lib/weightLogs'
import { isAlertDismissed, dismissAlert } from '../lib/alertState'
import {
  calculateMilestones,
  getMilestoneStatus,
  getMedicalEventsForAnimal,
  markMilestoneComplete,
} from '../lib/medicalEvents'
import type { CalculatedMilestone, MilestoneStatus } from '../lib/medicalEvents'
import LogFeedingModal from '../components/LogFeedingModal'
import type { Kitten, WeightFeedingLog, MedicalEvent, FeedingType, KittenGender } from '../types/database'

// ─── Display helpers ──────────────────────────────────────────────────────────

const FEEDING_TYPE_LABEL: Record<FeedingType, string> = {
  nursing: 'Nursing',
  bottle: 'Bottle',
  gruel: 'Gruel',
  syringe: 'Syringe',
  weight_only: 'Weight Only',
}

const GENDER_LABEL: Record<KittenGender, string> = {
  female: 'F',
  male: 'M',
  unknown: '?',
}

const GENDER_CLASS: Record<KittenGender, string> = {
  female: 'bg-pink-100 text-pink-700',
  male: 'bg-blue-100 text-blue-700',
  unknown: 'bg-gray-100 text-gray-500',
}

function formatLoggedAt(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function inputClass(hasError = false): string {
  return [
    'w-full rounded-lg border px-3 py-2.5 text-sm text-gray-900 bg-white',
    'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300',
  ].join(' ')
}

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep = 'loading' | 'detail' | 'edit-name' | 'log-feeding' | 'confirm-adopt' | 'saving' | 'error' | 'edit-notes'

// ─── Sub-component: weight log entry row ──────────────────────────────────────

interface LogEntryProps {
  log: WeightFeedingLog
  allLogs: WeightFeedingLog[]
}

function LogEntry({ log, allLogs }: LogEntryProps) {
  const delta = getWeightDelta(log, allLogs)
  const flagged = isWeightFlagged(log, allLogs)

  let deltaLabel = '—'
  let deltaClass = 'text-gray-400'
  if (delta !== null) {
    if (delta > 0) { deltaLabel = `+${delta}g`; deltaClass = 'text-green-600 font-semibold' }
    else if (delta < 0) { deltaLabel = `${delta}g`; deltaClass = 'text-red-500 font-semibold' }
    else { deltaLabel = '±0g'; deltaClass = 'text-gray-400' }
  }

  return (
    <div
      data-testid="log-entry"
      data-flagged={flagged ? 'true' : 'false'}
      className={[
        'rounded-xl border bg-white px-4 py-3',
        flagged
          ? 'border-amber-300 bg-amber-50'
          : 'border-gray-200',
      ].join(' ')}
      aria-label={`Log entry: ${formatLoggedAt(log.logged_at)}`}
    >
      {/* Top row: timestamp + type badge + flag icon */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs text-gray-500" data-testid="log-entry-time">
          {formatLoggedAt(log.logged_at)}
        </span>
        <div className="flex items-center gap-1.5">
          {flagged && (
            <span
              className="flex items-center gap-1 text-xs font-medium text-amber-700"
              aria-label="Weight concern"
              data-testid="log-entry-flag"
            >
              <AlertTriangle size={12} aria-hidden="true" />
              No gain
            </span>
          )}
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 font-medium">
            {FEEDING_TYPE_LABEL[log.feeding_type]}
          </span>
        </div>
      </div>

      {/* Bottom row: weights + delta */}
      <div className="flex items-baseline gap-3">
        <div>
          <span className="text-xs text-gray-400">Pre </span>
          <span className="text-sm font-semibold text-gray-900" data-testid="log-entry-pre-weight">
            {log.pre_weight_g}g
          </span>
        </div>

        {log.post_weight_g !== null && (
          <div>
            <span className="text-xs text-gray-400">Post </span>
            <span className="text-sm font-semibold text-gray-900" data-testid="log-entry-post-weight">
              {log.post_weight_g}g
            </span>
          </div>
        )}

        <div className="ml-auto">
          <span
            className={`text-sm ${deltaClass}`}
            data-testid="log-entry-delta"
          >
            {deltaLabel}
          </span>
        </div>
      </div>

      {/* Notes */}
      {log.notes && (
        <p className="mt-1.5 text-xs text-gray-500 italic" data-testid="log-entry-notes">
          {log.notes}
        </p>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function KittenDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [step, setStep] = useState<PageStep>('loading')
  const [kitten, setKitten] = useState<Kitten | null>(null)
  const [litterLetter, setLitterLetter] = useState<string | null>(null)
  const [logs, setLogs] = useState<WeightFeedingLog[]>([])

  // Alert dismiss state — true once the user dismisses for the current latest log
  const [alertLocallyDismissed, setAlertLocallyDismissed] = useState(false)

  // Edit name state
  const [nameInput, setNameInput] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Notes state
  const [notesInput, setNotesInput] = useState('')
  const [notesSaveError, setNotesSaveError] = useState<string | null>(null)

  // Medical timeline state (Phase 4)
  const [birthDateForMilestones, setBirthDateForMilestones] = useState<string | null>(null)
  const [completedEvents, setCompletedEvents] = useState<MedicalEvent[]>([])
  const [completingMilestones, setCompletingMilestones] = useState<Set<string>>(new Set())

  const loadLogs = useCallback(async (kittenId: string) => {
    const l = await getWeightLogsForKitten(kittenId)
    setLogs(l)
  }, [])

  useEffect(() => {
    if (!id) { navigate('/kittens', { replace: true }); return }

    async function load() {
      try {
        const [k, foster] = await Promise.all([getKittenById(id!), getActiveFoster()])
        setKitten(k)
        setLitterLetter(foster?.litter_letter ?? null)
        const effectiveBirthDate = k.birth_date ?? foster?.birth_date ?? null
        setBirthDateForMilestones(effectiveBirthDate)
        await Promise.all([
          loadLogs(id!),
          effectiveBirthDate ? loadCompletedEvents(id!) : Promise.resolve(),
        ])
        setStep('detail')
      } catch {
        setStep('error')
      }
    }
    void load()
  }, [id, navigate, loadLogs])

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleEditNameTap() {
    setNameInput(kitten?.name ?? '')
    setNameError(null)
    setSaveError(null)
    setStep('edit-name')
  }

  async function handleSaveName() {
    if (!kitten) return
    const trimmed = nameInput.trim()
    const letter = litterLetter?.toUpperCase()
    if (letter && trimmed && !trimmed.toUpperCase().startsWith(letter)) {
      setNameError(`Name must start with "${letter}".`)
      return
    }
    setStep('saving')
    setSaveError(null)
    try {
      const updated = await updateKittenName(kitten.id, trimmed || null)
      setKitten(updated)
      setStep('detail')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save name.')
      setStep('edit-name')
    }
  }

  async function handleLogSaved() {
    if (id) await loadLogs(id)
    setAlertLocallyDismissed(false) // new log — re-evaluate alert
    setStep('detail')
  }

  function handleDismissAlert() {
    const latestLog = logs[0]
    if (kitten && latestLog) {
      dismissAlert(kitten.id, latestLog.id)
      setAlertLocallyDismissed(true)
    }
  }

  async function loadCompletedEvents(kittenId: string) {
    try {
      const events = await getMedicalEventsForAnimal(kittenId, 'kitten')
      setCompletedEvents(events)
    } catch {
      // non-critical — timeline still renders (all milestones shown as pending)
    }
  }

  async function handleMarkDone(milestone: CalculatedMilestone) {
    if (!kitten) return
    setCompletingMilestones((prev) => new Set([...prev, milestone.key]))
    try {
      await markMilestoneComplete(kitten.id, 'kitten', milestone.eventType, milestone.dueDate)
      await loadCompletedEvents(kitten.id)
    } catch {
      // non-critical — user can retry
    } finally {
      setCompletingMilestones((prev) => {
        const next = new Set(prev)
        next.delete(milestone.key)
        return next
      })
    }
  }

  async function handleMarkAdopted() {
    if (!kitten) return
    setStep('saving')
    setSaveError(null)
    try {
      const updated = await markKittenAdopted(kitten.id)
      setKitten(updated)
      setStep('detail')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to mark kitten as adopted.')
      setStep('confirm-adopt')
    }
  }

  async function handleSaveNotes() {
    if (!kitten) return
    setStep('saving')
    setNotesSaveError(null)
    try {
      const updated = await updateKittenNotes(kitten.id, notesInput || null)
      setKitten(updated)
      setStep('detail')
    } catch (err) {
      setNotesSaveError(err instanceof Error ? err.message : 'Failed to save notes.')
      setStep('edit-notes')
    }
  }

  // ── Render: log-feeding ────────────────────────────────────────────────────

  if (step === 'log-feeding' && kitten) {
    return (
      <LogFeedingModal
        kitten={kitten}
        onSaved={handleLogSaved}
        onClose={() => setStep('detail')}
      />
    )
  }

  // ── Render: loading / error ────────────────────────────────────────────────

  if (step === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]" aria-label="Loading">
        <p className="text-sm text-gray-400">Loading…</p>
      </div>
    )
  }

  if (step === 'error' || !kitten) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => navigate(-1)} />
        <p className="text-sm text-gray-500">Could not load kitten.</p>
      </div>
    )
  }

  const displayName = kitten.name ?? kitten.placeholder_name ?? 'Unnamed'
  const isPlaceholder = !kitten.name
  const gender = (kitten.gender ?? 'unknown') as KittenGender

  const latestLog = logs[0] ?? null
  const isAlerted = latestLog ? isWeightFlagged(latestLog, logs) : false
  const showAlert =
    isAlerted &&
    !alertLocallyDismissed &&
    latestLog !== null &&
    !isAlertDismissed(kitten.id, latestLog.id)
  const stagnationHours = latestLog ? getWeightStagnationHours(latestLog, logs) : null
  const forceFeedTarget = latestLog && (stagnationHours ?? 0) >= 24
    ? getForceFeedingTarget4Pct(latestLog.pre_weight_g)
    : null

  // ── Render: edit-name ────────────────────────────────────────────────────

  if (step === 'edit-name' || (step === 'saving')) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setSaveError(null); setNameError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Edit Name</h1>
        {kitten.color_markings && (
          <p className="text-sm text-gray-500 mb-6">{kitten.color_markings}</p>
        )}

        <form aria-label="Edit name form" onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <div>
            <label htmlFor="edit-name-input" className="block text-sm font-medium text-gray-700 mb-1.5">
              Name
              {litterLetter && (
                <span className="ml-1.5 font-normal text-gray-400 text-xs">
                  Must start with "{litterLetter.toUpperCase()}"
                </span>
              )}
            </label>
            <input
              id="edit-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => { setNameError(null); setNameInput(e.target.value) }}
              placeholder={litterLetter ? `${litterLetter.toUpperCase()}…` : 'e.g. Mochi'}
              className={inputClass(!!nameError)}
              autoFocus
              data-testid="edit-name-input"
            />
            {nameError && (
              <p role="alert" className="mt-1 text-xs text-red-600">{nameError}</p>
            )}
          </div>

          {saveError && <p role="alert" className="text-sm text-red-600">{saveError}</p>}

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveName}
              disabled={step === 'saving'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
            >
              {step === 'saving' ? 'Saving…' : 'Save Name'}
            </button>
            <button
              type="button"
              onClick={() => { setSaveError(null); setNameError(null); setStep('detail') }}
              disabled={step === 'saving'}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    )
  }

  // ── Render: confirm-adopt ─────────────────────────────────────────────────

  if (step === 'confirm-adopt') {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => { setSaveError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Mark Adopted</h1>

        <div className="rounded-xl border border-green-200 bg-green-50 p-5">
          <p className="font-semibold text-green-900 text-sm">Mark this kitten as adopted?</p>
          <p className="mt-1 text-green-800 text-sm">
            <span className="font-medium">{displayName}</span> will be marked as adopted.
            You can still view their records.
          </p>
        </div>

        {saveError && <p role="alert" className="mt-3 text-sm text-red-600">{saveError}</p>}

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={() => void handleMarkAdopted()}
            data-testid="confirm-adopt-button"
            className="w-full rounded-xl bg-green-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-green-700"
          >
            Confirm Adoption
          </button>
          <button
            onClick={() => { setSaveError(null); setStep('detail') }}
            data-testid="cancel-adopt-button"
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  // ── Render: edit-notes ───────────────────────────────────────────────────

  if (step === 'edit-notes') {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setNotesSaveError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Notes</h1>

        <div className="space-y-4">
          <div>
            <label htmlFor="notes-textarea" className="block text-sm font-medium text-gray-700 mb-1.5">
              Notes
            </label>
            <textarea
              id="notes-textarea"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              rows={6}
              placeholder="Care notes, personality, feeding observations…"
              data-testid="notes-textarea"
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
            />
          </div>

          {notesSaveError && (
            <p role="alert" className="text-sm text-red-600">{notesSaveError}</p>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={handleSaveNotes}
              data-testid="save-notes-button"
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
            >
              Save Notes
            </button>
            <button
              type="button"
              onClick={() => { setNotesSaveError(null); setStep('detail') }}
              data-testid="cancel-notes-button"
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── Render: detail ────────────────────────────────────────────────────────

  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      <BackButton onBack={() => navigate(-1)} />

      {/* Kitten header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <span
            className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${GENDER_CLASS[gender]}`}
            aria-label={`Gender: ${gender}`}
          >
            {GENDER_LABEL[gender]}
          </span>
          <div>
            <h1
              className={`text-xl font-bold ${isPlaceholder ? 'text-gray-400 italic' : 'text-gray-900'}`}
              data-testid="kitten-detail-name"
            >
              {displayName}
            </h1>
            {kitten.color_markings && (
              <p className="text-xs text-gray-500 mt-0.5">{kitten.color_markings}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleEditNameTap}
          aria-label="Edit name"
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 active:bg-gray-50 shrink-0"
          data-testid="edit-name-button"
        >
          <Pencil size={13} aria-hidden="true" />
          Edit Name
        </button>
      </div>

      {/* Weight alert banner */}
      {showAlert && (
        <div
          className={[
            'mb-4 flex flex-col gap-1.5 rounded-xl border px-4 py-3',
            (stagnationHours ?? 0) >= 48
              ? 'bg-red-50 border-red-200'
              : 'bg-amber-50 border-amber-200',
          ].join(' ')}
          role="alert"
          data-testid="detail-weight-alert-banner"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={[
                'flex items-center gap-1.5 text-sm font-medium',
                (stagnationHours ?? 0) >= 48 ? 'text-red-800' : 'text-amber-800',
              ].join(' ')}
            >
              <AlertTriangle size={14} aria-hidden="true" />
              {(stagnationHours ?? 0) >= 48
                ? 'No weight gain in 48h — medical attention needed'
                : 'No weight gain in the last 36h'}
            </span>
            <button
              type="button"
              onClick={handleDismissAlert}
              aria-label="Dismiss weight alert"
              className={[
                'shrink-0 rounded p-0.5',
                (stagnationHours ?? 0) >= 48
                  ? 'text-red-600 hover:bg-red-100'
                  : 'text-amber-600 hover:bg-amber-100',
              ].join(' ')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          {(stagnationHours ?? 0) >= 48 ? (
            <p className="text-xs text-red-700" data-testid="force-feed-48h-prompt">
              Fill out the <strong>Neonatal Medical Request Form</strong> and notify your mentor.
            </p>
          ) : forceFeedTarget !== null ? (
            <p className="text-xs text-amber-700" data-testid="force-feed-24h-prompt">
              Consider force feeding — target: <strong>{forceFeedTarget}g</strong> per session (4% of body weight).
            </p>
          ) : null}
        </div>
      )}

      {/* Log Feeding CTA */}
      <div className="flex gap-2 mb-6">
        <button
          type="button"
          onClick={() => setStep('log-feeding')}
          className="flex-1 rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
          data-testid="log-feeding-cta"
        >
          Log Feeding
        </button>
        {kitten.status === 'active' && (
          <button
            type="button"
            onClick={() => setStep('confirm-adopt')}
            data-testid="mark-adopted-button"
            className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-xs font-semibold text-green-700 active:bg-green-100"
          >
            Adopted
          </button>
        )}
      </div>

      {/* Weight history */}
      <section aria-label="Weight history">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-700">
            Weight History
            {logs.length > 0 && (
              <span className="ml-1.5 font-normal text-gray-400">({logs.length})</span>
            )}
          </h2>
        </div>

        {logs.length === 0 ? (
          <div
            className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center"
            data-testid="empty-history"
          >
            <p className="text-sm text-gray-400">No logs yet — tap "Log Feeding" to add the first entry.</p>
          </div>
        ) : (
          <div className="space-y-2" data-testid="log-list">
            {logs.map((log) => (
              <LogEntry key={log.id} log={log} allLogs={logs} />
            ))}
          </div>
        )}
      </section>

      {/* Medical Timeline */}
      <MedicalTimeline
        birthDate={birthDateForMilestones}
        completedEvents={completedEvents}
        completingMilestones={completingMilestones}
        onMarkDone={handleMarkDone}
      />

      {/* Notes section */}
      <section aria-label="Kitten notes" className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-700">Notes</h2>
          <button
            type="button"
            onClick={() => { setNotesInput(kitten.notes ?? ''); setNotesSaveError(null); setStep('edit-notes') }}
            data-testid="edit-notes-button"
            className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 active:bg-gray-50"
          >
            <Pencil size={13} aria-hidden="true" />
            Edit
          </button>
        </div>
        {kitten.notes ? (
          <div
            className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 whitespace-pre-wrap"
            data-testid="kitten-notes-display"
          >
            {kitten.notes}
          </div>
        ) : (
          <div
            className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center"
            data-testid="kitten-notes-empty"
          >
            <p className="text-sm text-gray-400">No notes yet — tap Edit to add</p>
          </div>
        )}
      </section>
    </div>
  )
}

// ─── Medical Timeline sub-components ──────────────────────────────────────────

const STATUS_CONFIG: Record<
  MilestoneStatus,
  { label: string; iconClass: string; borderClass: string; badgeClass: string }
> = {
  complete:  { label: 'Complete',  iconClass: 'text-green-500', borderClass: 'border-green-200 bg-green-50',  badgeClass: 'bg-green-100 text-green-700' },
  overdue:   { label: 'Overdue',   iconClass: 'text-red-400',   borderClass: 'border-red-200 bg-red-50',     badgeClass: 'bg-red-100 text-red-700' },
  'due-soon':{ label: 'Due soon',  iconClass: 'text-amber-500', borderClass: 'border-amber-200 bg-amber-50', badgeClass: 'bg-amber-100 text-amber-700' },
  upcoming:  { label: 'Upcoming',  iconClass: 'text-gray-400',  borderClass: 'border-gray-200 bg-white',     badgeClass: 'bg-gray-100 text-gray-500' },
}

function formatMilestoneDate(isoDate: string): string {
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface MilestoneCardProps {
  milestone: CalculatedMilestone
  status: MilestoneStatus
  isCompleting: boolean
  onMarkDone: () => void
}

function MilestoneCard({ milestone, status, isCompleting, onMarkDone }: MilestoneCardProps) {
  const cfg = STATUS_CONFIG[status]
  const StatusIcon =
    status === 'complete'
      ? CheckCircle
      : status === 'overdue' || status === 'due-soon'
        ? Clock
        : Circle

  return (
    <div
      className={`rounded-xl border px-4 py-3 ${cfg.borderClass}`}
      data-testid={`milestone-${milestone.key}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <StatusIcon size={16} className={`shrink-0 mt-0.5 ${cfg.iconClass}`} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900">{milestone.label}</p>
            <p className="text-xs text-gray-500 mt-0.5 leading-snug">{milestone.description}</p>
            <p className="text-xs text-gray-400 mt-1">{formatMilestoneDate(milestone.dueDate)}</p>
          </div>
        </div>
        <span className={`shrink-0 self-start rounded-full px-2 py-0.5 text-xs font-medium ${cfg.badgeClass}`}>
          {cfg.label}
        </span>
      </div>

      {status !== 'complete' && (
        <button
          type="button"
          onClick={onMarkDone}
          disabled={isCompleting}
          data-testid={`mark-done-${milestone.key}`}
          className="mt-3 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 active:bg-gray-50 disabled:opacity-50"
        >
          {isCompleting ? 'Saving…' : 'Mark Done'}
        </button>
      )}
    </div>
  )
}

interface MedicalTimelineProps {
  birthDate: string | null
  completedEvents: MedicalEvent[]
  completingMilestones: Set<string>
  onMarkDone: (milestone: CalculatedMilestone) => void
}

function MedicalTimeline({
  birthDate,
  completedEvents,
  completingMilestones,
  onMarkDone,
}: MedicalTimelineProps) {
  const today = new Date().toISOString().split('T')[0]

  return (
    <section aria-label="Medical timeline" className="mt-6">
      <h2 className="text-sm font-semibold text-gray-700 mb-3">Medical Timeline</h2>

      {!birthDate ? (
        <div
          className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center"
          data-testid="milestone-no-birth-date"
        >
          <p className="text-sm text-gray-400">Add a birth date to see the milestone schedule.</p>
        </div>
      ) : (
        <div className="space-y-2" data-testid="milestone-list">
          {calculateMilestones(birthDate).map((milestone) => {
            const status = getMilestoneStatus(milestone, completedEvents, today)
            return (
              <MilestoneCard
                key={milestone.key}
                milestone={milestone}
                status={status}
                isCompleting={completingMilestones.has(milestone.key)}
                onMarkDone={() => onMarkDone(milestone)}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}

// ─── Shared sub-component ─────────────────────────────────────────────────────

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label="Go back"
      className="flex items-center gap-1 text-sm text-gray-500 mb-6 -ml-1 min-h-[44px]"
    >
      <ChevronLeft size={18} aria-hidden="true" />
      Back
    </button>
  )
}
