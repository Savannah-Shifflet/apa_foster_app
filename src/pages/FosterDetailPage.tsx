import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChevronLeft, PlusCircle, Tag, Pencil, Trash2 } from 'lucide-react'
import { getActiveFoster, setFosterBirthDate, assignLitterLetter, updateFoster, deleteFoster } from '../lib/fosters'
import { getKittensForFoster, createKitten, updateKittenName } from '../lib/kittens'
import KittenCard from '../components/KittenCard'
import type { Foster, Kitten } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep =
  | 'loading'
  | 'detail'          // Default: foster info + kitten list
  | 'set-birth-date'  // Inline birth-date form
  | 'add-kitten'      // Kitten intake form
  | 'assign-letter'   // Litter letter + number form
  | 'name-kittens'    // Name each kitten after letter is assigned
  | 'edit-foster'     // Edit foster details
  | 'confirm-delete'  // Delete confirmation
  | 'saving'          // Async in-flight

interface EditFosterFormState {
  name: string
  breed: string
  apa_number: string
  age_estimate: string
  gender: 'female' | 'male' | ''
  intake_date: string
  birth_date: string
}

type EditFosterErrors = Partial<Record<'name' | 'intake_date', string>>

interface KittenFormState {
  gender: 'female' | 'male' | 'unknown' | ''
  color_markings: string
  apa_number: string
}

interface LetterFormState {
  litter_letter: string
  litter_number: string
}

type KittenNameMap = Record<string, string>
type KittenNameErrorMap = Record<string, string | null>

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
const EMPTY_LETTER_FORM: LetterFormState = { litter_letter: '', litter_number: '' }

// ─── Page ────────────────────────────────────────────────────────────────────

export default function FosterDetailPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [step, setStep] = useState<PageStep>('loading')
  const [prevStep, setPrevStep] = useState<PageStep>('detail')
  const [foster, setFoster] = useState<Foster | null>(null)
  const [kittens, setKittens] = useState<Kitten[]>([])

  // Birth date step
  const [birthDateInput, setBirthDateInput] = useState(todayISO())

  // Add kitten step
  const [kittenForm, setKittenForm] = useState<KittenFormState>(EMPTY_KITTEN_FORM)
  const [lastSavedKittenName, setLastSavedKittenName] = useState<string | null>(null)

  // Assign letter step
  const [letterForm, setLetterForm] = useState<LetterFormState>(EMPTY_LETTER_FORM)
  const [letterError, setLetterError] = useState<string | null>(null)

  // Name kittens step
  const [kittenNames, setKittenNames] = useState<KittenNameMap>({})
  const [nameErrors, setNameErrors] = useState<KittenNameErrorMap>({})

  // Edit foster step
  const [editForm, setEditForm] = useState<EditFosterFormState>({
    name: '', breed: '', apa_number: '', age_estimate: '', gender: '', intake_date: '', birth_date: '',
  })
  const [editErrors, setEditErrors] = useState<EditFosterErrors>({})

  // Shared
  const [error, setError] = useState<string | null>(null)

  // ── Load on mount ────────────────────────────────────────────────────────────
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
        // ?edit=1 query param → open edit form directly
        const params = new URLSearchParams(location.search)
        if (params.get('edit') === '1') {
          openEditForm(f)
        } else {
          setStep('detail')
        }
      } catch {
        navigate('/dashboard', { replace: true })
      }
    }
    void load()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate])

  // ── Handlers ─────────────────────────────────────────────────────────────────

  function goTo(next: PageStep, from: PageStep = 'detail') {
    setError(null)
    setPrevStep(from)
    setStep(next)
  }

  function openEditForm(f: Foster) {
    setEditForm({
      name: f.name,
      breed: f.breed ?? '',
      apa_number: f.apa_number ?? '',
      age_estimate: f.age_estimate ?? '',
      gender: f.gender ?? '',
      intake_date: f.intake_date,
      birth_date: f.birth_date ?? '',
    })
    setEditErrors({})
    setError(null)
    setStep('edit-foster')
  }

  function handleLogBirthTap() {
    setBirthDateInput(todayISO())
    goTo('set-birth-date')
  }

  function handleAddKittenTap() {
    setKittenForm(EMPTY_KITTEN_FORM)
    setLastSavedKittenName(null)
    goTo('add-kitten')
  }

  function handleAssignLetterTap() {
    setLetterForm(EMPTY_LETTER_FORM)
    setLetterError(null)
    goTo('assign-letter')
  }

  function handleNameKittensTap() {
    // Pre-fill with existing names
    const initial: KittenNameMap = {}
    kittens.forEach((k) => {
      initial[k.id] = k.name ?? ''
    })
    setKittenNames(initial)
    setNameErrors({})
    goTo('name-kittens')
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

  async function handleAssignLetter() {
    if (!foster) return
    const letter = letterForm.litter_letter.trim()
    if (!letter || !/^[A-Za-z]$/.test(letter)) {
      setLetterError('Enter a single letter (A–Z).')
      return
    }
    setLetterError(null)
    setStep('saving')
    setError(null)
    try {
      const updated = await assignLitterLetter(
        foster.id,
        letter,
        letterForm.litter_number.trim(),
      )
      setFoster(updated)
      // If there are kittens, go straight to naming
      if (kittens.length > 0) {
        const initial: KittenNameMap = {}
        kittens.forEach((k) => { initial[k.id] = k.name ?? '' })
        setKittenNames(initial)
        setNameErrors({})
        setStep('name-kittens')
      } else {
        setStep('detail')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign litter letter.')
      setStep('assign-letter')
    }
  }

  async function handleSaveFosterEdit() {
    if (!foster) return
    const errors: EditFosterErrors = {}
    if (!editForm.name.trim()) errors.name = 'Name is required.'
    if (!editForm.intake_date) errors.intake_date = 'Intake date is required.'
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors)
      return
    }
    setStep('saving')
    setError(null)
    try {
      const updated = await updateFoster(foster.id, {
        name: editForm.name.trim(),
        breed: editForm.breed.trim() || null,
        apa_number: editForm.apa_number.trim() || null,
        age_estimate: editForm.age_estimate.trim() || null,
        gender: editForm.gender || null,
        intake_date: editForm.intake_date,
        birth_date: editForm.birth_date || null,
      })
      setFoster(updated)
      setStep('detail')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.')
      setStep('edit-foster')
    }
  }

  async function handleDeleteFoster() {
    if (!foster) return
    setStep('saving')
    setError(null)
    try {
      await deleteFoster(foster.id)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete foster.')
      setStep('confirm-delete')
    }
  }

  async function handleSaveNames() {
    if (!foster?.litter_letter) return
    const letter = foster.litter_letter.toUpperCase()

    // Validate: any non-empty name must start with the assigned letter
    const errors: KittenNameErrorMap = {}
    let hasError = false
    kittens.forEach((k) => {
      const val = (kittenNames[k.id] ?? '').trim()
      if (val && val[0].toUpperCase() !== letter) {
        errors[k.id] = `Name must start with "${letter}".`
        hasError = true
      }
    })

    if (hasError) {
      setNameErrors(errors)
      return
    }

    setStep('saving')
    setError(null)
    try {
      const updates = kittens
        .filter((k) => (kittenNames[k.id] ?? '').trim())
        .map((k) => updateKittenName(k.id, kittenNames[k.id].trim()))

      const saved = await Promise.all(updates)

      // Merge updated kittens back into state
      setKittens((prev) =>
        prev.map((k) => {
          const updated = saved.find((s) => s.id === k.id)
          return updated ?? k
        }),
      )
      setStep('detail')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save kitten names.')
      setStep('name-kittens')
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

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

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
  if (step === 'add-kitten' || (step === 'saving' && foster.birth_date && !foster.litter_letter && prevStep === 'add-kitten')) {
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

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

        <form aria-label="Add kitten form" onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <div>
            <label htmlFor="kitten-gender" className="block text-sm font-medium text-gray-700 mb-1.5">
              Gender
            </label>
            <select
              id="kitten-gender"
              value={kittenForm.gender}
              onChange={(e) =>
                setKittenForm((p) => ({ ...p, gender: e.target.value as KittenFormState['gender'] }))
              }
              className={inputClass()}
            >
              <option value="">Unknown / not yet determined</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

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

  // ── Assign Litter Letter ─────────────────────────────────────────────────────
  if (step === 'assign-letter' || (step === 'saving' && prevStep === 'assign-letter')) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setLetterError(null); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Assign Litter Letter</h1>
        <p className="text-sm text-gray-500 mb-6">
          Your APA mentor assigns this letter after birth. It becomes the first letter of each kitten's name.
        </p>

        <form
          aria-label="Assign litter letter form"
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4"
        >
          {/* Litter letter */}
          <div>
            <label htmlFor="litter-letter-input" className="block text-sm font-medium text-gray-700 mb-1.5">
              Litter letter{' '}
              <span className="font-normal text-gray-400 text-xs">One letter, e.g. B</span>
            </label>
            <input
              id="litter-letter-input"
              type="text"
              inputMode="text"
              maxLength={1}
              value={letterForm.litter_letter}
              onChange={(e) => {
                setLetterError(null)
                setLetterForm((p) => ({ ...p, litter_letter: e.target.value.toUpperCase() }))
              }}
              placeholder="B"
              data-testid="litter-letter-input"
              className={inputClass(!!letterError)}
            />
            {letterError && (
              <p role="alert" className="mt-1 text-xs text-red-600">{letterError}</p>
            )}
          </div>

          {/* Litter number */}
          <div>
            <label htmlFor="litter-number-input" className="block text-sm font-medium text-gray-700 mb-1.5">
              Litter number{' '}
              <span className="font-normal text-gray-400 text-xs">Optional — e.g. B-24</span>
            </label>
            <input
              id="litter-number-input"
              type="text"
              value={letterForm.litter_number}
              onChange={(e) => setLetterForm((p) => ({ ...p, litter_number: e.target.value }))}
              placeholder="e.g. B-24"
              data-testid="litter-number-input"
              className={inputClass()}
            />
          </div>

          {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

          <button
            type="button"
            onClick={handleAssignLetter}
            disabled={step === 'saving'}
            className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
          >
            {step === 'saving' ? 'Saving…' : 'Assign Letter'}
          </button>
        </form>
      </div>
    )
  }

  // ── Name Kittens ─────────────────────────────────────────────────────────────
  if (step === 'name-kittens' || (step === 'saving' && prevStep === 'name-kittens')) {
    const letter = foster.litter_letter?.toUpperCase() ?? ''

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setNameErrors({}); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Name Kittens</h1>
        <p className="text-sm text-gray-500 mb-6">
          Each name must start with{' '}
          <span className="font-bold text-violet-700">"{letter}"</span>.
          Leave blank to name later.
        </p>

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

        <form
          aria-label="Name kittens form"
          onSubmit={(e) => e.preventDefault()}
          className="space-y-4"
        >
          {kittens.map((kitten) => {
            const fieldError = nameErrors[kitten.id]
            const displayLabel = kitten.name ?? kitten.placeholder_name ?? 'Unnamed'
            return (
              <div key={kitten.id}>
                <label
                  htmlFor={`kitten-name-${kitten.id}`}
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  {displayLabel}
                  {kitten.color_markings && (
                    <span className="ml-1.5 font-normal text-gray-400 text-xs">
                      ({kitten.color_markings})
                    </span>
                  )}
                </label>
                <input
                  id={`kitten-name-${kitten.id}`}
                  type="text"
                  value={kittenNames[kitten.id] ?? ''}
                  onChange={(e) => {
                    setNameErrors((prev) => ({ ...prev, [kitten.id]: null }))
                    setKittenNames((prev) => ({ ...prev, [kitten.id]: e.target.value }))
                  }}
                  placeholder={`${letter}...`}
                  data-testid={`kitten-name-input-${kitten.id}`}
                  className={inputClass(!!fieldError)}
                />
                {fieldError && (
                  <p role="alert" className="mt-1 text-xs text-red-600">{fieldError}</p>
                )}
              </div>
            )
          })}

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveNames}
              disabled={step === 'saving'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
            >
              {step === 'saving' ? 'Saving…' : 'Save Names'}
            </button>
            <button
              type="button"
              onClick={() => { setError(null); setNameErrors({}); setStep('detail') }}
              disabled={step === 'saving'}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
            >
              Skip for Now
            </button>
          </div>
        </form>
      </div>
    )
  }

  // ── Edit Foster ──────────────────────────────────────────────────────────────
  if (step === 'edit-foster' || (step === 'saving' && prevStep === 'edit-foster')) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setEditErrors({}); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Foster</h1>

        <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <div>
            <label htmlFor="edit-name" className="block text-sm font-medium text-gray-700 mb-1.5">
              Name <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-name"
              type="text"
              value={editForm.name}
              onChange={(e) => { setEditErrors((p) => ({ ...p, name: undefined })); setEditForm((p) => ({ ...p, name: e.target.value })) }}
              className={inputClass(!!editErrors.name)}
            />
            {editErrors.name && <p role="alert" className="mt-1 text-xs text-red-600">{editErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="edit-apa" className="block text-sm font-medium text-gray-700 mb-1.5">APA number</label>
            <input id="edit-apa" type="text" value={editForm.apa_number} onChange={(e) => setEditForm((p) => ({ ...p, apa_number: e.target.value }))} className={inputClass()} />
          </div>

          <div>
            <label htmlFor="edit-breed" className="block text-sm font-medium text-gray-700 mb-1.5">Breed</label>
            <input id="edit-breed" type="text" value={editForm.breed} onChange={(e) => setEditForm((p) => ({ ...p, breed: e.target.value }))} className={inputClass()} />
          </div>

          <div>
            <label htmlFor="edit-age" className="block text-sm font-medium text-gray-700 mb-1.5">Age estimate</label>
            <input id="edit-age" type="text" value={editForm.age_estimate} onChange={(e) => setEditForm((p) => ({ ...p, age_estimate: e.target.value }))} className={inputClass()} />
          </div>

          <div>
            <label htmlFor="edit-gender" className="block text-sm font-medium text-gray-700 mb-1.5">Gender</label>
            <select id="edit-gender" value={editForm.gender} onChange={(e) => setEditForm((p) => ({ ...p, gender: e.target.value as EditFosterFormState['gender'] }))} className={inputClass()}>
              <option value="">Unknown / not specified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>

          <div>
            <label htmlFor="edit-intake" className="block text-sm font-medium text-gray-700 mb-1.5">
              Intake date <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-intake"
              type="date"
              value={editForm.intake_date}
              onChange={(e) => { setEditErrors((p) => ({ ...p, intake_date: undefined })); setEditForm((p) => ({ ...p, intake_date: e.target.value })) }}
              className={inputClass(!!editErrors.intake_date)}
            />
            {editErrors.intake_date && <p role="alert" className="mt-1 text-xs text-red-600">{editErrors.intake_date}</p>}
          </div>

          <div>
            <label htmlFor="edit-birth" className="block text-sm font-medium text-gray-700 mb-1.5">Birth date</label>
            <input id="edit-birth" type="date" value={editForm.birth_date} onChange={(e) => setEditForm((p) => ({ ...p, birth_date: e.target.value }))} className={inputClass()} />
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveFosterEdit}
              disabled={step === 'saving'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
            >
              {step === 'saving' ? 'Saving…' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => { setError(null); setEditErrors({}); setStep('detail') }}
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

  // ── Confirm Delete ───────────────────────────────────────────────────────────
  if (step === 'confirm-delete' || (step === 'saving' && prevStep === 'confirm-delete')) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => { setError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Delete Foster</h1>

        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="font-semibold text-red-900 text-sm">This cannot be undone</p>
          <p className="mt-1 text-red-800 text-sm">
            Deleting <span className="font-medium">{foster.name}</span> will permanently remove this foster record and all associated kittens.
          </p>
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={() => { setPrevStep('confirm-delete'); void handleDeleteFoster() }}
            disabled={step === 'saving'}
            className="w-full rounded-xl bg-red-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-red-700"
          >
            {step === 'saving' ? 'Deleting…' : `Delete ${foster.name}`}
          </button>
          <button
            onClick={() => { setError(null); setStep('detail') }}
            disabled={step === 'saving'}
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  // ── Detail View ──────────────────────────────────────────────────────────────
  const unnamedKittens = kittens.filter((k) => !k.name)
  const hasKittenAccess = foster.birth_date || foster.type === 'nursing_mom'

  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      <BackButton onBack={() => navigate('/dashboard')} />

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Foster Details</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEditForm(foster)}
            aria-label="Edit foster"
            className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 active:bg-gray-50"
          >
            <Pencil size={13} aria-hidden="true" />
            Edit
          </button>
          <button
            onClick={() => { setError(null); setPrevStep('detail'); setStep('confirm-delete') }}
            aria-label="Delete foster"
            className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 active:bg-red-100"
          >
            <Trash2 size={13} aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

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
            <span
              className="rounded-full bg-violet-600 px-3 py-1 text-xs font-bold text-white shrink-0"
              data-testid="litter-number-badge"
            >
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
          {foster.litter_letter && (
            <div>
              <span className="text-gray-400">Litter letter</span>
              <p className="font-medium" data-testid="litter-letter-display">
                {foster.litter_letter}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Primary actions */}
      <div className="flex flex-col gap-3 mb-4">
        {/* Log Birth (pregnant cats only, when no birth date set) */}
        {foster.type === 'pregnant_cat' && !foster.birth_date && (
          <button
            onClick={handleLogBirthTap}
            className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
            data-testid="log-birth-button"
          >
            Log Birth
          </button>
        )}

        {/* Add Kitten — shown once birth date is set (or always for nursing_mom) */}
        {hasKittenAccess && (
          <button
            onClick={handleAddKittenTap}
            className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-violet-300 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 active:bg-violet-100"
            data-testid="add-kitten-button"
          >
            <PlusCircle size={16} aria-hidden="true" />
            Add Kitten
          </button>
        )}

        {/* Assign Litter Letter — shown when birth_date set (or nursing_mom), litter_letter not yet assigned */}
        {hasKittenAccess && !foster.litter_letter && (
          <button
            onClick={handleAssignLetterTap}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 active:bg-gray-50"
            data-testid="assign-letter-button"
          >
            <Tag size={16} aria-hidden="true" />
            Assign Litter Letter
          </button>
        )}

        {/* Name Kittens — shown when litter_letter is assigned and some kittens are still unnamed */}
        {foster.litter_letter && unnamedKittens.length > 0 && (
          <button
            onClick={handleNameKittensTap}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 active:bg-violet-100"
            data-testid="name-kittens-button"
          >
            <Tag size={16} aria-hidden="true" />
            Name Kittens
            <span className="ml-1 rounded-full bg-violet-200 px-2 py-0.5 text-xs">
              {unnamedKittens.length} unnamed
            </span>
          </button>
        )}
      </div>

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
              {hasKittenAccess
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
