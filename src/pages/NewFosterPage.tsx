import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Cat, Baby } from 'lucide-react'
import { getActiveFoster, createFoster, archiveFoster } from '../lib/fosters'
import type { Foster } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep = 'checking' | 'archive-prompt' | 'form' | 'submitting'

interface FormState {
  type: 'pregnant_cat' | 'nursing_mom' | 'bottle_baby' | ''
  name: string
  breed: string
  apa_number: string
  age_estimate: string
  gender: 'female' | 'male' | ''
  intake_date: string
  birth_date: string
}

type FormErrors = Partial<Record<'type' | 'name' | 'intake_date' | 'birth_date', string>>

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayISO(): string {
  return new Date().toISOString().split('T')[0]
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {}
  if (!form.type) errors.type = 'Select a foster type to continue.'
  if (!form.name.trim()) errors.name = 'Name is required.'
  if (!form.intake_date) errors.intake_date = 'Intake date is required.'
  if (form.type === 'nursing_mom' && !form.birth_date) {
    errors.birth_date = 'Birth date is required for a nursing mom.'
  }
  return errors
}

function inputClass(hasError: boolean): string {
  return [
    'w-full rounded-lg border px-3 py-2.5 text-sm text-gray-900 bg-white',
    'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300',
  ].join(' ')
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function NewFosterPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<PageStep>('checking')
  const [activeFoster, setActiveFoster] = useState<Foster | null>(null)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [form, setForm] = useState<FormState>({
    type: '',
    name: '',
    breed: '',
    apa_number: '',
    age_estimate: '',
    gender: '',
    intake_date: todayISO(),
    birth_date: '',
  })

  // Check for existing active foster on mount
  useEffect(() => {
    getActiveFoster()
      .then((foster) => {
        if (foster) {
          setActiveFoster(foster)
          setStep('archive-prompt')
        } else {
          setStep('form')
        }
      })
      .catch(() => {
        // Supabase not configured or unavailable — still allow form
        setStep('form')
      })
  }, [])

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  async function handleArchiveAndContinue() {
    if (!activeFoster) return
    try {
      await archiveFoster(activeFoster.id)
      setActiveFoster(null)
      setStep('form')
    } catch {
      setSubmitError(`Failed to archive ${activeFoster.name}. Please try again.`)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const validation = validate(form)
    if (Object.keys(validation).length > 0) {
      setErrors(validation)
      return
    }

    setStep('submitting')
    setSubmitError(null)

    try {
      await createFoster({
        type: form.type as 'pregnant_cat' | 'nursing_mom' | 'bottle_baby',
        name: form.name.trim(),
        breed: form.breed.trim() || null,
        apa_number: form.apa_number.trim() || null,
        age_estimate: form.age_estimate.trim() || null,
        gender: form.gender || null,
        intake_date: form.intake_date,
        birth_date: form.birth_date || null,
      })
      navigate('/dashboard')
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.',
      )
      setStep('form')
    }
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (step === 'checking') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]" aria-label="Loading">
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    )
  }

  // ── Archive Prompt ───────────────────────────────────────────────────────────
  if ((step === 'archive-prompt' || step === 'checking') && activeFoster) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => navigate('/dashboard')} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">New Foster</h1>

        <div
          role="status"
          aria-label="Active foster warning"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5"
        >
          <p className="font-semibold text-amber-900 text-sm">You already have an active foster</p>
          <p className="mt-1 text-amber-800 text-sm">
            <span className="font-medium">{activeFoster.name}</span> is currently active. Only one
            active foster is allowed at a time.
          </p>
          <p className="mt-3 text-amber-800 text-sm">
            Archive <span className="font-medium">{activeFoster.name}</span> to continue. Archived
            records are kept and accessible in Past Fosters.
          </p>
        </div>

        {submitError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {submitError}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={handleArchiveAndContinue}
            className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
          >
            Archive {activeFoster.name} &amp; Continue
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  // ── New Foster Form ──────────────────────────────────────────────────────────
  return (
    <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
      <BackButton onBack={() => navigate('/dashboard')} />
      <h1 className="text-2xl font-bold text-gray-900 mb-6">New Foster</h1>

      <form onSubmit={handleSubmit} noValidate aria-label="New foster form">
        {/* ── Foster Type ─────────────────────────────────────────────────── */}
        <fieldset className="mb-6">
          <legend className="text-sm font-semibold text-gray-700 mb-2">
            Foster type <span className="text-red-500" aria-hidden="true">*</span>
          </legend>
          <div className="grid grid-cols-3 gap-3">
            <FosterTypeCard
              id="type-pregnant-cat"
              value="pregnant_cat"
              selected={form.type === 'pregnant_cat'}
              onSelect={() => setField('type', 'pregnant_cat')}
              icon={<Cat size={24} aria-hidden="true" />}
              label="Pregnant Mom"
              hint="Expecting"
            />
            <FosterTypeCard
              id="type-nursing-mom"
              value="nursing_mom"
              selected={form.type === 'nursing_mom'}
              onSelect={() => setField('type', 'nursing_mom')}
              icon={<Cat size={24} aria-hidden="true" />}
              label="Nursing Mom"
              hint="With kittens"
            />
            <FosterTypeCard
              id="type-bottle-baby"
              value="bottle_baby"
              selected={form.type === 'bottle_baby'}
              onSelect={() => setField('type', 'bottle_baby')}
              icon={<Baby size={24} aria-hidden="true" />}
              label="Bottle Baby"
              hint="Orphan"
            />
          </div>
          {errors.type && (
            <p id="type-error" role="alert" className="mt-1.5 text-xs text-red-600">
              {errors.type}
            </p>
          )}
        </fieldset>

        {/* ── Name ────────────────────────────────────────────────────────── */}
        <FormField label="Name" htmlFor="foster-name" required error={errors.name}>
          <input
            id="foster-name"
            type="text"
            value={form.name}
            onChange={(e) => setField('name', e.target.value)}
            placeholder="e.g. Luna"
            aria-required="true"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'foster-name-error' : undefined}
            className={inputClass(!!errors.name)}
          />
        </FormField>

        {/* ── APA Number ──────────────────────────────────────────────────── */}
        <FormField label="APA number" htmlFor="apa-number">
          <input
            id="apa-number"
            type="text"
            value={form.apa_number}
            onChange={(e) => setField('apa_number', e.target.value)}
            placeholder="e.g. APA-12345"
            className={inputClass(false)}
          />
        </FormField>

        {/* ── Breed ───────────────────────────────────────────────────────── */}
        <FormField label="Breed" htmlFor="breed">
          <input
            id="breed"
            type="text"
            value={form.breed}
            onChange={(e) => setField('breed', e.target.value)}
            placeholder="e.g. Domestic shorthair"
            className={inputClass(false)}
          />
        </FormField>

        {/* ── Age Estimate ────────────────────────────────────────────────── */}
        <FormField label="Age estimate" htmlFor="age-estimate">
          <input
            id="age-estimate"
            type="text"
            value={form.age_estimate}
            onChange={(e) => setField('age_estimate', e.target.value)}
            placeholder="e.g. ~1 year"
            className={inputClass(false)}
          />
        </FormField>

        {/* ── Gender ──────────────────────────────────────────────────────── */}
        <FormField label="Gender" htmlFor="gender">
          <select
            id="gender"
            value={form.gender}
            onChange={(e) => setField('gender', e.target.value as 'female' | 'male' | '')}
            className={inputClass(false)}
          >
            <option value="">Unknown / not specified</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
          </select>
        </FormField>

        {/* ── Intake Date ─────────────────────────────────────────────────── */}
        <FormField
          label="Intake date"
          htmlFor="intake-date"
          required
          error={errors.intake_date}
        >
          <input
            id="intake-date"
            type="date"
            value={form.intake_date}
            onChange={(e) => setField('intake_date', e.target.value)}
            aria-required="true"
            aria-invalid={!!errors.intake_date}
            className={inputClass(!!errors.intake_date)}
          />
        </FormField>

        {/* ── Birth Date ──────────────────────────────────────────────────── */}
        <FormField
          label="Birth date"
          htmlFor="birth-date"
          required={form.type === 'nursing_mom'}
          hint={form.type === 'nursing_mom' ? undefined : 'Optional — add now or after birth occurs'}
          error={errors.birth_date}
        >
          <input
            id="birth-date"
            type="date"
            value={form.birth_date}
            onChange={(e) => setField('birth_date', e.target.value)}
            aria-required={form.type === 'nursing_mom'}
            aria-invalid={!!errors.birth_date}
            className={inputClass(!!errors.birth_date)}
          />
        </FormField>

        {/* ── Submit error ─────────────────────────────────────────────────── */}
        {submitError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {submitError}
          </div>
        )}

        {/* ── Submit button ────────────────────────────────────────────────── */}
        <button
          type="submit"
          disabled={step === 'submitting'}
          className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700 mt-2"
        >
          {step === 'submitting' ? 'Saving…' : 'Save Foster'}
        </button>
      </form>
    </div>
  )
}

// ─── Sub-components ──────────────────────────────────────────────────────────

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

interface FormFieldProps {
  label: string
  htmlFor: string
  required?: boolean
  hint?: string
  error?: string
  children: React.ReactNode
}

function FormField({ label, htmlFor, required, hint, error, children }: FormFieldProps) {
  return (
    <div className="mb-4">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
        {required && (
          <span className="text-red-500 ml-0.5" aria-hidden="true">
            *
          </span>
        )}
        {hint && <span className="ml-1 font-normal text-gray-400 text-xs">{hint}</span>}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

interface FosterTypeCardProps {
  id: string
  value: string
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  label: string
  hint?: string
}

function FosterTypeCard({ id, value, selected, onSelect, icon, label, hint }: FosterTypeCardProps) {
  return (
    <label
      htmlFor={id}
      className={[
        'flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 cursor-pointer text-center',
        'min-h-[44px] transition-colors duration-150',
        selected
          ? 'border-violet-500 bg-violet-50 text-violet-700'
          : 'border-gray-200 bg-white text-gray-600 active:bg-gray-50',
      ].join(' ')}
    >
      <input
        id={id}
        type="radio"
        name="foster-type"
        value={value}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
        aria-label={label}
      />
      <span className={selected ? 'text-violet-600' : 'text-gray-400'}>{icon}</span>
      <span className="text-xs font-medium leading-tight">{label}</span>
      {hint && (
        <span className={`text-[10px] leading-tight ${selected ? 'text-violet-500' : 'text-gray-400'}`}>
          {hint}
        </span>
      )}
    </label>
  )
}
