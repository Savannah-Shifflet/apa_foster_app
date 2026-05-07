import { useState, useEffect, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { PlusCircle, Cat, Baby, ChevronRight, Pencil, Settings } from 'lucide-react'
import { getActiveFoster, getArchivedFosters } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import {
  calculateMilestones,
  getMilestoneStatus,
  getMedicalEventsForAnimals,
  getMarketingMaterialsDueDate,
  isMarketingMaterialsSubmitted,
  markMarketingMaterialsSubmitted,
} from '../lib/medicalEvents'
import type { CalculatedMilestone } from '../lib/medicalEvents'
import KittenCard from '../components/KittenCard'
import type { Foster, FosterType, Kitten } from '../types/database'

// ─── Milestone alert types ────────────────────────────────────────────────────

interface UrgentMilestone {
  kitten: Kitten
  milestone: CalculatedMilestone
  status: 'overdue' | 'due-soon'
}

// ─── Foster type display helpers ──────────────────────────────────────────────

const FOSTER_TYPE_LABEL: Record<FosterType, string> = {
  pregnant_cat: 'Pregnant Mom (Expecting)',
  nursing_mom: 'Nursing Mom (With Kittens)',
  bottle_baby: 'Bottle Baby (Orphan)',
  dog: 'Dog',
  cat: 'Cat',
}

const FOSTER_TYPE_ICON: Record<FosterType, React.ReactNode> = {
  pregnant_cat: <Cat size={20} aria-hidden="true" />,
  nursing_mom: <Cat size={20} aria-hidden="true" />,
  bottle_baby: <Baby size={20} aria-hidden="true" />,
  dog: <Cat size={20} aria-hidden="true" />, // placeholder until dog type added
  cat: <Cat size={20} aria-hidden="true" />,
}

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type LoadState = 'loading' | 'loaded' | 'error'

export default function DashboardPage() {
  const navigate = useNavigate()
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [activeFoster, setActiveFoster] = useState<Foster | null>(null)
  const [kittens, setKittens] = useState<Kitten[]>([])
  const [urgentMilestones, setUrgentMilestones] = useState<UrgentMilestone[]>([])
  const [archivedFosters, setArchivedFosters] = useState<Foster[]>([])
  const [showPastFosters, setShowPastFosters] = useState(false)
  const [marketingBannerVisible, setMarketingBannerVisible] = useState(false)
  const [marketingDueDate, setMarketingDueDate] = useState<string | null>(null)
  const [marketingSubmitting, setMarketingSubmitting] = useState(false)

  async function loadMarketingBanner(foster: Foster, kittenList: Kitten[]) {
    const today = new Date().toISOString().split('T')[0]
    const birthDates = kittenList
      .filter((k) => k.birth_date)
      .map((k) => k.birth_date!)
      .sort()

    if (birthDates.length === 0) {
      setMarketingBannerVisible(false)
      return
    }

    const dueDate = getMarketingMaterialsDueDate(birthDates[0])
    if (today < dueDate) {
      setMarketingBannerVisible(false)
      return
    }

    try {
      const submitted = await isMarketingMaterialsSubmitted(foster.id)
      setMarketingBannerVisible(!submitted)
      setMarketingDueDate(dueDate)
    } catch {
      setMarketingBannerVisible(false)
    }
  }

  async function handleMarkMarketingSubmitted() {
    if (!activeFoster || !marketingDueDate) return
    setMarketingSubmitting(true)
    try {
      await markMarketingMaterialsSubmitted(activeFoster.id, marketingDueDate)
      setMarketingBannerVisible(false)
    } catch {
      // keep banner visible on error
    } finally {
      setMarketingSubmitting(false)
    }
  }

  async function loadUrgentMilestones(kittenList: Kitten[]) {
    const withBirthDate = kittenList.filter((k) => k.birth_date)
    if (withBirthDate.length === 0) {
      setUrgentMilestones([])
      return
    }
    try {
      const eventsMap = await getMedicalEventsForAnimals(
        withBirthDate.map((k) => k.id),
        'kitten',
      )
      const today = new Date().toISOString().split('T')[0]
      const urgent: UrgentMilestone[] = []
      for (const kitten of withBirthDate) {
        const events = eventsMap.get(kitten.id) ?? []
        for (const milestone of calculateMilestones(kitten.birth_date!)) {
          const status = getMilestoneStatus(milestone, events, today)
          if (status === 'overdue' || status === 'due-soon') {
            urgent.push({ kitten, milestone, status })
          }
        }
      }
      // Sort overdue first, then due-soon; within each group, by dueDate ascending
      urgent.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'overdue' ? -1 : 1
        return a.milestone.dueDate.localeCompare(b.milestone.dueDate)
      })
      setUrgentMilestones(urgent)
    } catch {
      setUrgentMilestones([])
    }
  }

  const fetchData = useCallback(() => {
    setLoadState('loading')
    Promise.all([getActiveFoster(), getArchivedFosters()])
      .then(async ([foster, archived]) => {
        setActiveFoster(foster)
        setArchivedFosters(archived)
        if (foster) {
          try {
            const k = await getKittensForFoster(foster.id)
            setKittens(k)
            await loadUrgentMilestones(k)
            await loadMarketingBanner(foster, k)
          } catch {
            setKittens([])
            setUrgentMilestones([])
            setMarketingBannerVisible(false)
          }
        } else {
          setKittens([])
          setUrgentMilestones([])
          setMarketingBannerVisible(false)
        }
        setLoadState('loaded')
      })
      .catch(() => {
        setActiveFoster(null)
        setArchivedFosters([])
        setKittens([])
        setLoadState('loaded')
      })
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return (
    <div className="p-4 pt-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-gray-500">APA Foster Tracker</p>
        </div>
        <Link
          to="/settings"
          aria-label="Settings"
          data-testid="settings-link"
          className="rounded-lg border border-gray-200 bg-white p-2 text-gray-600 active:bg-gray-50"
        >
          <Settings size={18} aria-hidden="true" />
        </Link>
      </header>

      {/* ── Loading ────────────────────────────────────────────────────────── */}
      {loadState === 'loading' && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center" aria-label="Loading">
          <p className="text-sm text-gray-400">Loading…</p>
        </div>
      )}

      {/* ── Loaded: no active foster ───────────────────────────────────────── */}
      {loadState === 'loaded' && !activeFoster && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <p className="text-gray-500 text-sm font-medium">No active foster</p>
          <p className="mt-1 text-gray-400 text-xs">
            Create a foster record to start tracking
          </p>
          <button
            onClick={() => navigate('/foster/new')}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white active:bg-violet-700"
          >
            <PlusCircle size={16} aria-hidden="true" />
            New Foster
          </button>
        </div>
      )}

      {/* ── Loaded: active foster ──────────────────────────────────────────── */}
      {loadState === 'loaded' && activeFoster && (
        <div className="space-y-4">
          {/* Foster header card */}
          <div
            className="rounded-xl border border-violet-200 bg-violet-50 p-5"
            aria-label={`Active foster: ${activeFoster.name}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-violet-100 p-2 text-violet-600">
                  {FOSTER_TYPE_ICON[activeFoster.type]}
                </div>
                <div>
                  <p
                    className="font-semibold text-gray-900"
                    data-testid="active-foster-name"
                  >
                    {activeFoster.name}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {FOSTER_TYPE_LABEL[activeFoster.type]}
                  </p>
                </div>
              </div>

              {/* Litter letter badge (shown once assigned) */}
              {activeFoster.litter_number && (
                <span className="rounded-full bg-violet-600 px-3 py-1 text-xs font-bold text-white">
                  {activeFoster.litter_number}
                </span>
              )}
            </div>

            {/* Foster details */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-gray-600">
              <div>
                <span className="text-gray-400">Intake</span>
                <p className="font-medium">{formatDate(activeFoster.intake_date)}</p>
              </div>
              {activeFoster.birth_date && (
                <div>
                  <span className="text-gray-400">Born</span>
                  <p className="font-medium">{formatDate(activeFoster.birth_date)}</p>
                </div>
              )}
              {activeFoster.apa_number && (
                <div>
                  <span className="text-gray-400">APA #</span>
                  <p className="font-medium">{activeFoster.apa_number}</p>
                </div>
              )}
              {activeFoster.breed && (
                <div>
                  <span className="text-gray-400">Breed</span>
                  <p className="font-medium">{activeFoster.breed}</p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="mt-4 flex gap-2">
              <Link
                to="/foster/active"
                className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-violet-300 bg-white px-3 py-2 text-xs font-semibold text-violet-700 active:bg-violet-50"
                data-testid="view-details-link"
              >
                View Details
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
              <Link
                to="/foster/active?edit=1"
                aria-label="Edit foster"
                className="flex items-center justify-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 active:bg-gray-50"
              >
                <Pencil size={14} aria-hidden="true" />
                Edit
              </Link>
            </div>
          </div>

          {/* Kitten summary section */}
          <section aria-label="Kittens summary">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-gray-700">
                Kittens
                {kittens.length > 0 && (
                  <span className="ml-1.5 text-gray-400 font-normal">({kittens.length})</span>
                )}
              </h2>
              {kittens.length > 0 && (
                <Link
                  to="/foster/active"
                  className="text-xs text-violet-600 font-medium"
                >
                  Manage
                </Link>
              )}
            </div>

            {kittens.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
                <p className="text-sm text-gray-400">
                  {activeFoster.birth_date || activeFoster.type === 'nursing_mom'
                    ? 'No kittens added yet — tap "View Details" to add kittens'
                    : 'Waiting for birth — tap "View Details" to log birth'}
                </p>
              </div>
            ) : (
              <div className="space-y-2" data-testid="dashboard-kitten-list">
                {kittens.slice(0, 3).map((k) => (
                  <KittenCard key={k.id} kitten={k} />
                ))}
                {kittens.length > 3 && (
                  <Link
                    to="/foster/active"
                    className="block rounded-xl border border-gray-200 bg-white px-4 py-3 text-center text-xs text-gray-500 font-medium"
                  >
                    +{kittens.length - 3} more — view all
                  </Link>
                )}
              </div>
            )}
          </section>

          {/* Marketing materials banner — shown once litter reaches 6 weeks */}
          {marketingBannerVisible && (
            <section
              aria-label="Marketing materials reminder"
              data-testid="marketing-banner"
              className="rounded-xl border border-violet-200 bg-violet-50 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">
                    📋 Marketing Materials Due
                  </p>
                  <p className="mt-1 text-xs text-gray-600">
                    Submit kitten photos, bios, and personality info to the APA Cat Marketing Team
                    using the APA Kitten Profile Form and Cat Profile Form (for mom).
                  </p>
                </div>
              </div>
              <button
                onClick={handleMarkMarketingSubmitted}
                disabled={marketingSubmitting}
                data-testid="mark-marketing-submitted-button"
                className="mt-3 w-full rounded-lg border border-violet-300 bg-white px-3 py-2 text-xs font-semibold text-violet-700 active:bg-violet-50 disabled:opacity-50"
              >
                {marketingSubmitting ? 'Saving…' : 'Mark Submitted'}
              </button>
            </section>
          )}

          {/* Milestone alerts section — shown when any kitten has a birth date */}
          {kittens.some((k) => k.birth_date) && (
            <section aria-label="Milestone alerts" data-testid="milestone-alerts-section">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-gray-700">Milestones</h2>
                {urgentMilestones.length > 0 && (
                  <span className="text-xs font-medium text-red-600">
                    {urgentMilestones.length} need attention
                  </span>
                )}
              </div>

              {urgentMilestones.length === 0 ? (
                <div
                  className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700"
                  data-testid="milestones-on-track"
                >
                  ✓ All milestones on track
                </div>
              ) : (
                <div className="space-y-2" data-testid="milestone-alert-list">
                  {urgentMilestones.map(({ kitten, milestone, status }) => {
                    const displayName = kitten.name ?? kitten.placeholder_name ?? 'Kitten'
                    return (
                      <Link
                        key={`${kitten.id}-${milestone.key}`}
                        to={`/kittens/${kitten.id}`}
                        data-testid={`milestone-alert-${kitten.id}-${milestone.key}`}
                        className={[
                          'flex items-center justify-between gap-3 rounded-xl border px-4 py-3',
                          status === 'overdue'
                            ? 'border-red-200 bg-red-50'
                            : 'border-amber-200 bg-amber-50',
                        ].join(' ')}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">
                            {milestone.label}
                          </p>
                          <p className="text-xs text-gray-500">
                            {displayName} · {formatDate(milestone.dueDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={[
                              'rounded-full px-2 py-0.5 text-xs font-medium',
                              status === 'overdue'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-700',
                            ].join(' ')}
                          >
                            {status === 'overdue' ? 'Overdue' : 'Due soon'}
                          </span>
                          <ChevronRight size={14} className="text-gray-400" aria-hidden="true" />
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ── Past Fosters ───────────────────────────────────────────────────── */}
      {loadState === 'loaded' && archivedFosters.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowPastFosters((v) => !v)}
            data-testid="toggle-past-fosters"
            className="flex items-center justify-between w-full text-sm font-semibold text-gray-700 mb-2"
          >
            <span>Past Fosters ({archivedFosters.length})</span>
            <ChevronRight
              size={16}
              aria-hidden="true"
              className={`text-gray-400 transition-transform ${showPastFosters ? 'rotate-90' : ''}`}
            />
          </button>

          {showPastFosters && (
            <div className="space-y-2" data-testid="past-fosters-list">
              {archivedFosters.map((f) => (
                <div
                  key={f.id}
                  data-testid={`past-foster-${f.id}`}
                  className="rounded-xl border border-gray-200 bg-white px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{f.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {FOSTER_TYPE_LABEL[f.type]}
                        {f.litter_number ? ` · ${f.litter_number}` : ''}
                        {f.intake_date ? ` · ${formatDate(f.intake_date)}` : ''}
                      </p>
                    </div>
                    {f.litter_number && (
                      <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600">
                        {f.litter_number}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
