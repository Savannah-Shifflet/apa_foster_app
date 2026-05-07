import { useState, useEffect, useCallback } from 'react'
import { CheckCircle, Clock, Circle, ChevronDown, ChevronUp, MapPin } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import {
  calculateMilestones,
  getMilestoneStatus,
  getMedicalEventsForAnimals,
  markMilestoneComplete,
} from '../lib/medicalEvents'
import type { CalculatedMilestone, MilestoneStatus } from '../lib/medicalEvents'
import type { Kitten, MedicalEvent } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

interface TimelineEntry {
  kitten: Kitten
  milestone: CalculatedMilestone
  status: MilestoneStatus
}

// ─── Display helpers ──────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const STATUS_CONFIG: Record<
  MilestoneStatus,
  { label: string; badgeClass: string; rowClass: string; icon: React.ReactNode }
> = {
  overdue: {
    label: 'Overdue',
    badgeClass: 'bg-red-100 text-red-700',
    rowClass: 'border-red-200 bg-red-50',
    icon: <Clock size={16} className="text-red-500 shrink-0" aria-hidden="true" />,
  },
  'due-soon': {
    label: 'Due soon',
    badgeClass: 'bg-amber-100 text-amber-700',
    rowClass: 'border-amber-200 bg-amber-50',
    icon: <Clock size={16} className="text-amber-500 shrink-0" aria-hidden="true" />,
  },
  upcoming: {
    label: 'Upcoming',
    badgeClass: 'bg-gray-100 text-gray-500',
    rowClass: 'border-gray-200 bg-white',
    icon: <Circle size={16} className="text-gray-300 shrink-0" aria-hidden="true" />,
  },
  complete: {
    label: 'Done',
    badgeClass: 'bg-green-100 text-green-700',
    rowClass: 'border-gray-100 bg-gray-50',
    icon: <CheckCircle size={16} className="text-green-500 shrink-0" aria-hidden="true" />,
  },
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface MilestoneRowProps {
  entry: TimelineEntry
  onMarkDone: (entry: TimelineEntry) => void
  completing: boolean
}

function MilestoneRow({ entry, onMarkDone, completing }: MilestoneRowProps) {
  const { kitten, milestone, status } = entry
  const cfg = STATUS_CONFIG[status]
  const displayName = kitten.name ?? kitten.placeholder_name ?? 'Kitten'

  return (
    <div
      className={`rounded-xl border px-4 py-3 ${cfg.rowClass}`}
      data-testid={`timeline-entry-${kitten.id}-${milestone.key}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">{cfg.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{milestone.label}</p>
              <p className="text-xs text-gray-500 truncate">{displayName}</p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
            >
              {cfg.label}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-400">{milestone.description}</p>
          <p className="mt-0.5 text-xs text-gray-500 font-medium">{formatDate(milestone.dueDate)}</p>
          {status !== 'complete' && (
            <button
              className="mt-2 rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 active:bg-violet-50 disabled:opacity-50"
              onClick={() => onMarkDone(entry)}
              disabled={completing}
              data-testid={`mark-done-${kitten.id}-${milestone.key}`}
            >
              {completing ? 'Saving…' : 'Mark Done'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── APA clinic info ──────────────────────────────────────────────────────────

function ClinicLinks() {
  return (
    <section aria-label="APA clinic info" data-testid="clinic-links">
      <h2 className="text-sm font-semibold text-gray-700 mb-2">APA Clinics</h2>
      <div className="space-y-2">
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
          <div className="flex items-start gap-2">
            <MapPin size={14} className="text-violet-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-gray-900">Park &amp; Poke (pre-registration required)</p>
              <p className="text-xs text-gray-500 mt-0.5">
                Sat 9–11am · 1st &amp; 3rd Sun 2–4pm
              </p>
              <p className="text-xs text-gray-500">1156 W. Cesar Chavez, Austin</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
          <div className="flex items-start gap-2">
            <MapPin size={14} className="text-violet-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-gray-900">Wednesday Walk-In (no registration)</p>
              <p className="text-xs text-gray-500 mt-0.5">Wed 11am–4pm</p>
              <p className="text-xs text-gray-500">4942 US-290, Austin</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type LoadState = 'loading' | 'loaded' | 'error'

export default function TimelinePage() {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [hasActiveFoster, setHasActiveFoster] = useState(false)
  const [entries, setEntries] = useState<TimelineEntry[]>([])
  const [completingKeys, setCompletingKeys] = useState<Set<string>>(new Set())
  const [showDone, setShowDone] = useState(false)

  // ── Build timeline from kittens + events ──────────────────────────────────

  function buildEntries(
    kittenList: Kitten[],
    eventsMap: Map<string, MedicalEvent[]>,
    today: string,
  ): TimelineEntry[] {
    const result: TimelineEntry[] = []
    for (const kitten of kittenList) {
      if (!kitten.birth_date) continue
      const events = eventsMap.get(kitten.id) ?? []
      for (const milestone of calculateMilestones(kitten.birth_date)) {
        const status = getMilestoneStatus(milestone, events, today)
        result.push({ kitten, milestone, status })
      }
    }
    // Sort by dueDate ascending; within same date, completed goes last
    result.sort((a, b) => {
      const dateCmp = a.milestone.dueDate.localeCompare(b.milestone.dueDate)
      if (dateCmp !== 0) return dateCmp
      if (a.status === 'complete' && b.status !== 'complete') return 1
      if (b.status === 'complete' && a.status !== 'complete') return -1
      return 0
    })
    return result
  }

  // ── Data loading ──────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    setLoadState('loading')
    try {
      const foster = await getActiveFoster()
      if (!foster) {
        setHasActiveFoster(false)
        setEntries([])
        setLoadState('loaded')
        return
      }
      setHasActiveFoster(true)

      const kittens = await getKittensForFoster(foster.id)
      const withBirthDate = kittens.filter((k) => k.birth_date)

      if (withBirthDate.length === 0) {
        setEntries([])
        setLoadState('loaded')
        return
      }

      const eventsMap = await getMedicalEventsForAnimals(
        withBirthDate.map((k) => k.id),
        'kitten',
      )
      const today = new Date().toISOString().split('T')[0]
      setEntries(buildEntries(kittens, eventsMap, today))
      setLoadState('loaded')
    } catch {
      setLoadState('error')
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // ── Mark milestone done ───────────────────────────────────────────────────

  async function handleMarkDone(entry: TimelineEntry) {
    const key = `${entry.kitten.id}-${entry.milestone.key}`
    setCompletingKeys((prev) => new Set(prev).add(key))
    try {
      await markMilestoneComplete(
        entry.kitten.id,
        'kitten',
        entry.milestone.eventType,
        entry.milestone.dueDate,
      )
      await fetchData()
    } finally {
      setCompletingKeys((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  // ── Partition entries ─────────────────────────────────────────────────────

  const activeEntries = entries.filter((e) => e.status !== 'complete')
  const completedEntries = entries.filter((e) => e.status === 'complete')
  const hasMilestones = entries.length > 0

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Timeline</h1>
        <p className="mt-0.5 text-sm text-gray-500">Medical milestones for all kittens</p>
      </header>

      {/* Loading */}
      {loadState === 'loading' && (
        <div
          className="rounded-xl border border-gray-200 bg-white p-6 text-center"
          aria-label="Loading"
        >
          <p className="text-sm text-gray-400">Loading…</p>
        </div>
      )}

      {/* Error */}
      {loadState === 'error' && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-600">Failed to load timeline. Please try again.</p>
        </div>
      )}

      {/* No active foster */}
      {loadState === 'loaded' && !hasActiveFoster && (
        <div
          className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center"
          data-testid="timeline-no-foster"
        >
          <p className="text-sm text-gray-500 font-medium">No active foster</p>
          <p className="mt-1 text-xs text-gray-400">Create a foster record to see milestones</p>
        </div>
      )}

      {/* Active foster but no birth dates set */}
      {loadState === 'loaded' && hasActiveFoster && !hasMilestones && (
        <div
          className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center"
          data-testid="timeline-no-birth-dates"
        >
          <p className="text-sm text-gray-500 font-medium">No milestones yet</p>
          <p className="mt-1 text-xs text-gray-400">
            Milestones auto-calculate once a birth date is set
          </p>
        </div>
      )}

      {/* Timeline */}
      {loadState === 'loaded' && hasMilestones && (
        <div className="space-y-6">
          {/* APA clinic links */}
          <ClinicLinks />

          {/* Active milestones */}
          {activeEntries.length > 0 ? (
            <section aria-label="Active milestones" data-testid="active-milestones">
              <h2 className="text-sm font-semibold text-gray-700 mb-2">
                Milestones
                <span className="ml-1.5 text-gray-400 font-normal">({activeEntries.length})</span>
              </h2>
              <div className="space-y-2">
                {activeEntries.map((entry) => {
                  const key = `${entry.kitten.id}-${entry.milestone.key}`
                  return (
                    <MilestoneRow
                      key={key}
                      entry={entry}
                      onMarkDone={handleMarkDone}
                      completing={completingKeys.has(key)}
                    />
                  )
                })}
              </div>
            </section>
          ) : (
            <div
              className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700"
              data-testid="all-milestones-complete"
            >
              ✓ All milestones complete
            </div>
          )}

          {/* Completed milestones (collapsible) */}
          {completedEntries.length > 0 && (
            <section aria-label="Completed milestones" data-testid="completed-section">
              <button
                className="flex w-full items-center justify-between text-sm font-semibold text-gray-700 mb-2"
                onClick={() => setShowDone((v) => !v)}
                data-testid="toggle-completed"
              >
                <span>
                  Done
                  <span className="ml-1.5 text-gray-400 font-normal">
                    ({completedEntries.length})
                  </span>
                </span>
                {showDone ? (
                  <ChevronUp size={16} className="text-gray-400" aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} className="text-gray-400" aria-hidden="true" />
                )}
              </button>

              {showDone && (
                <div className="space-y-2" data-testid="completed-list">
                  {completedEntries.map((entry) => {
                    const key = `${entry.kitten.id}-${entry.milestone.key}`
                    return (
                      <MilestoneRow
                        key={key}
                        entry={entry}
                        onMarkDone={handleMarkDone}
                        completing={completingKeys.has(key)}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
