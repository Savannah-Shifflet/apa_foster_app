import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { PlusCircle, Cat, Baby } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import type { Foster, FosterType } from '../types/database'

// ─── Foster type display helpers ──────────────────────────────────────────────

const FOSTER_TYPE_LABEL: Record<FosterType, string> = {
  pregnant_cat: 'Pregnant Cat / Nursing Mom',
  bottle_baby: 'Bottle Baby (Orphan)',
  dog: 'Dog',
  cat: 'Cat',
}

const FOSTER_TYPE_ICON: Record<FosterType, React.ReactNode> = {
  pregnant_cat: <Cat size={20} aria-hidden="true" />,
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

  const fetchActiveFoster = useCallback(() => {
    setLoadState('loading')
    getActiveFoster()
      .then((foster) => {
        setActiveFoster(foster)
        setLoadState('loaded')
      })
      .catch(() => {
        // Supabase not configured; treat as no active foster
        setActiveFoster(null)
        setLoadState('loaded')
      })
  }, [])

  useEffect(() => {
    fetchActiveFoster()
  }, [fetchActiveFoster])

  return (
    <div className="p-4 pt-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-gray-500">APA Foster Tracker</p>
        </div>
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
          </div>

          {/* Kitten list placeholder — populated in Phase 1.3 */}
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
            <p className="text-sm text-gray-400">
              {activeFoster.birth_date
                ? 'No kittens added yet — tap "Log Birth" to add kittens'
                : 'Waiting for birth — tap "Log Birth" when the litter arrives'}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
