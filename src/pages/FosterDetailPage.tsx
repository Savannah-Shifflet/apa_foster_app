import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, PlusCircle } from 'lucide-react'
import { getActiveFoster, setFosterBirthDate } from '../lib/fosters'
import { getKittensForFoster, createKitten } from '../lib/kittens'
import KittenCard from '../components/KittenCard'
import type { Foster, Kitten } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep =
  | 'loading'
  | 'detail'          // Default: foster info + kitten list
  | 'set-birth-date'  // Inline birth-date form (shown when Log Birth tapped, no birth_date set)
  | 'add-kitten'      // Kitten intake form
  | 'saving'          // Async in-flight

interface KittenFormState {
  gender: 'female' | 'male' | 'unknown' | ''
  color_markings: string
  apa_number: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayISO(): string {
  return new Date().toISOString().split('T')[0]
}

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function inputClass(hasError = false): string {
  return [
    'w-full rounded-lg border px-3 py-2.5 text-sm text-gray-900 bg-white',
    'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300',
  ].join(' ')
}

const EMPTY_KITTEN_FORM: KittenFormState = { gender: '', color_markings: '', apa_number: '' }

// ─── Page ────────────────────────────────────────────────────────────────────

export default function FosterDetailPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<PageStep>('loading')
  const [foster, setFoster] = useState<Foster | null>(null)
  const [kittens, setKittens] = useState<Kitten[]>([])
  const [birthDateInput, setBirthDateInput] = useState(todayISO())
  const [kittenForm, setKittenForm] = useState<KittenFormState>(EMPTY_KITTEN_FORM)
  const [error, setError] = useState<string | null>(null)
  const [lastSavedKittenName, setLastSavedKittenName] = useState<string | null>(null)

  // Load active foster + its kittens on mount
  useEffect(() => {
    async function load() {
      try {
        const f = await getActiveFoster()
        if (!f) {
          navigate('/dashboard', { replace: true })
          return
        }
        setFoster(f)
        const k = await getKittensForFoster(f.id)
        setKittens(k)
        setStep('detail')
      } catch {
        navigate('/dashboard', { replace: true })
      }
    }
    void load()
  }, [navigate])

  // Auto-update birthDateInput to today when re-entering the birth date step
  function handleLogBirthTap() {
    setError(null)
    setBirthDateInput(todayISO())
    if (foster?.birth_date) {
      // Birth already recorded — go straight to add-kitten
      setKittenForm(EMPTY_KITTEN_FORM)
      setLastSavedKittenName(null)
      setStep('add-kitten')
    } else {
      setStep('set-birth-date')
    }
  }

  function handleAddKittenTap() {
    setError(null)
    setKittenForm(EMPTY_KITTEN_FORM)
    setLastSavedKittenName(null)
    setStep('add-kitten')
  }

  async function handleConfirmBirthDate() {
    if (!foster || !birthDateInput) return
    setStep('saving')
    setError(null)
    try {
      const updated = await setFosterBirthDate(foster.id, birthDateInput)
      setFoster(updated)
      setKittenForm(EMPTY_KITTEN_FORM)
      setLastSavedKittenName(null)
      setStep('add-kitten')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save birth date.')
      setStep('set-birth-date')
    }
  }

  async function handleSaveKitten(addAnother: boolean) {
    if (!foster) return
    setStep('saving')
    setError(null)

    const placeholderName = `Kitten ${kittens.length + 1}`

    try {
      const kitten = await createKitten({
        foster_id: foster.id,
        placeholder_name: placeholderName,
        gender: kittenForm.gender || null,
        color_markings: kittenForm.color_markings.trim() || null,
        apa_number: kittenForm.apa_number.trim() || null,
        birth_date: foster.birth_date ?? null,
      })

      setKittens((prev) => [...prev, kitten])
      setLastSavedKittenName(placeholderName)

      if (addAnother) {
        setKittenForm(EMPTY_KITTEN_FORM)
        setStep('add-kitten')
      } else {
        setStep('detail')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save kitten.')
      setStep('add-kitten')
    }
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (step === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]" aria-label="Loading">
        <p className="text-sm text-gray-400">Loading…</p>
      </div>
    )
  }

  if (!foster) return null

  // ── Set Birth Date ───────────────────────────────────────────────────────────
  if (step === 'set-birth-date' || (step === 'saving' && !foster.birth_date)) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => { setError(null); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Log Birth</h1>
        <p className="text-sm text-gray-500 mb-6">
          Record when <span className="font-medium">{foster.name}</span> gave birth.
        </p>

        <div className="mb-6">
          <label htmlFor="birth-date-input" className="block text-sm font-medium text-gray-700 mb-1.5">
            Birth date
          </label>
          <input
            id="birth-date-input"
            type="date"
            value={birthDateInput}
            onChange={(e) => setBirthDateInput(e.target.value)}
            className={inputClass()}
          />
        </div>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>
        )}

        <button
          onClick={handleConfirmBirthDate}
          disabled={!birthDateInput || step === 'saving'}
          className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
        >
          {step === 'saving' ? 'Saving…' : 'Confirm Birth Date'}
        </button>
      </div>
    )
  }

  // ── Add Kitten ───────────────────────────────────────────────────────────────
  if (step === 'add-kitten' || (step === 'saving' && foster.birth_date)) {
    const nextPlaceholder = `Kitten ${kittens.length + 1}`

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Add Kitten</h1>
        <p className="text-sm text-gray-500 mb-2">
          Adding{' '}
          <span className="font-medium text-violet-700" data-testid="placeholder-name">
            {nextPlaceholder}
          </span>
          {' '}— name will be assigned after litter letter is received.
        </p>

        {/* Success toast from previous save */}
        {lastSavedKittenName && (
          <div
            role="status"
            aria-label="Kitten saved"
            className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-700"
          >
            ✓ {lastSavedKittenName} saved
            <span className="text-green-500 ml-1">
              ({kittens.length} kitten{kittens.length !== 1 ? 's' : ''} total)
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>
        )}

        <form
          aria-label="Add kitten form"
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4"
        >
          {/* Gender */}
          <div>
            <label htmlFor="kitten-gender" className="block text-sm font-medium text-gray-700 mb-1.5">
              Gender
            </label>
            <select
              id="kitten-gender"
              value={kittenForm.gender}
              onChange={(e) =>
                setKittenForm((p) => ({
                  ...p,
                  gender: e.target.value as KittenFormState['gender'],
                }))
              }
              className={inputClass()}
            >
              <option value="">Unknown / not yet determined</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          {/* Color / markings */}
          <div>
            <label htmlFor="kitten-color" className="block text-sm font-medium text-gray-700 mb-1.5">
              Color / markings
            </label>
            <input
              id="kitten-color"
              type="text"
              value={kittenForm.color_markings}
              onChange={(e) => setKittenForm((p) => ({ ...p, color_markings: e.target.value }))}
              placeholder="e.g. Orange tabby, white chest"
              className={inputClass()}
            />
          </div>

          {/* APA number (optional) */}
          <div>
            <label htmlFor="kitten-apa" className="block text-sm font-medium text-gray-700 mb-1.5">
              APA number{' '}
              <span className="font-normal text-gray-400 text-xs">Optional — add later if not yet assigned</span>
            </label>
            <input
              id="kitten-apa"
              type="text"
              value={kittenForm.apa_number}
              onChange={(e) => setKittenForm((p) => ({ ...p, apa_number: e.target.value }))}
              placeholder="e.g. APA-99001"
              className={inputClass()}
            />
          </div>

          {/* Buttons */}
          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleSaveKitten(true)}
              disabled={step === 'saving'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
            >
              {step === 'saving' ? 'Saving…' : 'Save & Add Another'}
            </button>
            <button
              type="button"
              onClick={() => handleSaveKitten(false)}
              disabled={step === 'saving'}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
            >
              Save & Done
            </button>
          </div>
        </form>
      </div>
    )
  }

  // ── Detail View ──────────────────────────────────────────────────────────────
  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      <BackButton onBack={() => navigate('/dashboard')} />

      <h1 className="text-2xl font-bold text-gray-900 mb-4">Foster Details</h1>

      {/* Foster info card */}
      <section
        aria-label={`Foster: ${foster.name}`}
        className="rounded-xl border border-violet-200 bg-violet-50 p-5 mb-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-gray-900" data-testid="detail-foster-name">
              {foster.name}
            </p>
            {foster.breed && (
              <p className="text-xs text-gray-500 mt-0.5">{foster.breed}</p>
            )}
          </div>
          {foster.litter_number && (
            <span className="rounded-full bg-violet-600 px-3 py-1 text-xs font-bold text-white shrink-0">
              {foster.litter_number}
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-gray-600">
          <div>
            <span className="text-gray-400">Intake</span>
            <p className="font-medium">{formatDate(foster.intake_date)}</p>
          </div>
          {foster.birth_date && (
            <div>
              <span className="text-gray-400">Born</span>
              <p className="font-medium">{formatDate(foster.birth_date)}</p>
            </div>
          )}
          {foster.apa_number && (
            <div>
              <span className="text-gray-400">APA #</span>
              <p className="font-medium">{foster.apa_number}</p>
            </div>
          )}
          {foster.age_estimate && (
            <div>
              <span className="text-gray-400">Age</span>
              <p className="font-medium">{foster.age_estimate}</p>
            </div>
          )}
        </div>
      </section>

      {/* Birth / Litter actions */}
      {!foster.birth_date ? (
        <button
          onClick={handleLogBirthTap}
          className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700 mb-4"
          data-testid="log-birth-button"
        >
          Log Birth
        </button>
      ) : (
        <button
          onClick={handleAddKittenTap}
          className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-violet-300 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 active:bg-violet-100 mb-4"
          data-testid="add-kitten-button"
        >
          <PlusCircle size={16} aria-hidden="true" />
          Add Kitten
        </button>
      )}

      {/* Kitten list */}
      <section aria-label="Kittens in this litter">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-700">
            Kittens
            {kittens.length > 0 && (
              <span className="ml-1.5 text-gray-400 font-normal">({kittens.length})</span>
            )}
          </h2>
        </div>

        {kittens.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-center">
            <p className="text-sm text-gray-400">
              {foster.birth_date
                ? 'No kittens added yet — tap "Add Kitten" above'
                : 'Tap "Log Birth" to begin recording the litter'}
            </p>
          </div>
        ) : (
          <div className="space-y-2" data-testid="kitten-list">
            {kittens.map((k) => (
              <KittenCard key={k.id} kitten={k} />
            ))}
          </div>
        )}
      </section>
    </div>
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
