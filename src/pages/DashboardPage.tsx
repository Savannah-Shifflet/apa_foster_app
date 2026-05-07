import { useState, useEffect, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { PlusCircle, Cat, Baby, ChevronRight, Pencil } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import KittenCard from '../components/KittenCard'
import type { Foster, FosterType, Kitten } from '../types/database'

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

  const fetchData = useCallback(() => {
    setLoadState('loading')
    getActiveFoster()
      .then(async (foster) => {
        setActiveFoster(foster)
        if (foster) {
          try {
            const k = await getKittensForFoster(foster.id)
            setKittens(k)
          } catch {
            setKittens([])
          }
        } else {
          setKittens([])
        }
        setLoadState('loaded')
      })
      .catch(() => {
        setActiveFoster(null)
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
        </div>
      )}
    </div>
  )
}
