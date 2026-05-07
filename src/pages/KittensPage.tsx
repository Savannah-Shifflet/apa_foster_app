import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { getActiveFoster } from '../lib/fosters'
import { getKittensForFoster } from '../lib/kittens'
import KittenCard from '../components/KittenCard'
import type { Foster, Kitten } from '../types/database'

type LoadState = 'loading' | 'loaded'

export default function KittensPage() {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [foster, setFoster] = useState<Foster | null>(null)
  const [kittens, setKittens] = useState<Kitten[]>([])

  useEffect(() => {
    async function load() {
      try {
        const f = await getActiveFoster()
        setFoster(f)
        if (f) {
          const k = await getKittensForFoster(f.id)
          setKittens(k)
        }
      } catch {
        // treat as no active foster
      } finally {
        setLoadState('loaded')
      }
    }
    void load()
  }, [])

  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Kittens</h1>
        {foster && (
          <p className="mt-0.5 text-sm text-gray-500">
            Litter from <span className="font-medium">{foster.name}</span>
          </p>
        )}
      </header>

      {/* Loading */}
      {loadState === 'loading' && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center" aria-label="Loading">
          <p className="text-sm text-gray-400">Loading…</p>
        </div>
      )}

      {/* No active foster */}
      {loadState === 'loaded' && !foster && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <p className="text-gray-500 text-sm">No active foster.</p>
          <p className="mt-1 text-gray-400 text-xs">
            Log a birth from the Dashboard to add kittens.
          </p>
        </div>
      )}

      {/* Foster with no birth date yet */}
      {loadState === 'loaded' && foster && !foster.birth_date && (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
          <p className="text-sm text-gray-400">Waiting for birth.</p>
          <Link
            to="/foster/active"
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-600"
          >
            Log Birth
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Kittens list */}
      {loadState === 'loaded' && foster && foster.birth_date && kittens.length === 0 && (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
          <p className="text-sm text-gray-400">No kittens added yet.</p>
          <Link
            to="/foster/active"
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-600"
          >
            Add Kittens
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {loadState === 'loaded' && kittens.length > 0 && (
        <>
          <div className="space-y-2" data-testid="kittens-page-list">
            {kittens.map((k) => (
              <KittenCard key={k.id} kitten={k} />
            ))}
          </div>
          <Link
            to="/foster/active"
            className="mt-4 flex items-center justify-center gap-1 rounded-xl border border-violet-300 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 active:bg-violet-100"
          >
            Manage Litter
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </>
      )}
    </div>
  )
}
