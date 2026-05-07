import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChevronLeft, PlusCircle, Tag, Pencil, Trash2 } from 'lucide-react'
import { getActiveFoster, setFosterBirthDate, assignLitterLetter, updateFoster, deleteFoster, archiveFoster, updateFosterNotes } from '../lib/fosters'
import { getKittensForFoster, createKitten, updateKittenName } from '../lib/kittens'
import { getMedicalEventsForAnimal, getMilestoneStatus, markMilestoneComplete, calculateMomMilestones } from '../lib/medicalEvents'
import { getWeightAlertStatus, getEarliestWeightsForKittens, purgeOldWeightLogs } from '../lib/weightLogs'
import type { AlertStatus } from '../lib/weightLogs'
import { isAlertDismissed, dismissAlert } from '../lib/alertState'
import { buildBirthAlertEmail, buildKittenSummaryEmail, wrapKittenSummaryHtml } from '../lib/emailTemplates'
import { sendEmail } from '../lib/sendEmail'
import { getMentorEmail } from '../lib/settings'
import KittenCard from '../components/KittenCard'
import LogFeedingModal from '../components/LogFeedingModal'
import type { Foster, Kitten } from '../types/database'

// ─── Types ────────────────────────────────────────────────────────────────────

type PageStep =
  | 'loading'
  | 'detail'                // Default: foster info + kitten list
  | 'set-birth-date'        // Inline birth-date form
  | 'birth-alert-preview'   // Phase 3.2: Preview birth-alert email before sending
  | 'kitten-summary-preview' // Phase 3.3: Preview kitten summary email before sending
  | 'add-kitten'            // Kitten intake form
  | 'assign-letter'         // Litter letter + number form
  | 'name-kittens'          // Name each kitten after letter is assigned
  | 'edit-kitten-name'      // Edit a single kitten's name
  | 'edit-foster'           // Edit foster details
  | 'confirm-delete'        // Delete confirmation
  | 'confirm-archive'       // Archive confirmation (Phase 6.2)
  | 'log-feeding'           // Phase 2.1: Log feeding/weight for a kitten
  | 'edit-foster-notes'     // Phase 8.2: Edit foster notes
  | 'saving'                // Async in-flight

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
  name: string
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

const EMPTY_KITTEN_FORM: KittenFormState = { gender: '', color_markings: '', apa_number: '', name: '' }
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

  // Edit single kitten name step
  const [selectedKitten, setSelectedKitten] = useState<Kitten | null>(null)
  const [editKittenNameInput, setEditKittenNameInput] = useState('')
  const [editKittenNameError, setEditKittenNameError] = useState<string | null>(null)

  // Edit foster step
  const [editForm, setEditForm] = useState<EditFosterFormState>({
    name: '', breed: '', apa_number: '', age_estimate: '', gender: '', intake_date: '', birth_date: '',
  })
  const [editErrors, setEditErrors] = useState<EditFosterErrors>({})

  // Weight alert state
  const [alertStatus, setAlertStatus] = useState<Map<string, AlertStatus>>(new Map())
  const [dismissedKittens, setDismissedKittens] = useState<Set<string>>(new Set())

  // Birth alert email state (Phase 3.2)
  const [emailSendState, setEmailSendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [emailSendError, setEmailSendError] = useState<string | null>(null)

  // Kitten summary email state (Phase 3.3)
  const [summaryBody, setSummaryBody] = useState('')
  const [kittenBirthWeights, setKittenBirthWeights] = useState<Map<string, number>>(new Map())
  const [ksSendState, setKsSendState] = useState<'idle' | 'loading' | 'sending' | 'sent' | 'error'>('idle')
  const [ksSendError, setKsSendError] = useState<string | null>(null)

  // Shared
  const [error, setError] = useState<string | null>(null)

  // Foster notes (Phase 8.2)
  const [fosterNotesInput, setFosterNotesInput] = useState('')
  const [fosterNotesSaveError, setFosterNotesSaveError] = useState<string | null>(null)
  const [momMilestoneEvents, setMomMilestoneEvents] = useState<import('../types/database').MedicalEvent[]>([])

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
        void loadAlertStatus(k)
        if (f.birth_date) {
          try {
            const momEvents = await getMedicalEventsForAnimal(f.id, 'foster')
            setMomMilestoneEvents(momEvents)
          } catch {
            // non-critical
          }
        }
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

  async function loadAlertStatus(kittenList: Kitten[]) {
    if (kittenList.length === 0) return
    try {
      const status = await getWeightAlertStatus(kittenList.map((k) => k.id))
      setAlertStatus(status)
    } catch {
      // non-critical — don't surface to user
    }
  }

  function hasWeightAlert(kittenId: string): boolean {
    const status = alertStatus.get(kittenId)
    if (!status?.isAlerted || !status.latestLogId) return false
    if (dismissedKittens.has(kittenId)) return false
    return !isAlertDismissed(kittenId, status.latestLogId)
  }

  function getStagnationHoursForKitten(kittenId: string): number | null {
    return alertStatus.get(kittenId)?.stagnationHours ?? null
  }

  function handleDismissAlertForKitten(kittenId: string) {
    const logId = alertStatus.get(kittenId)?.latestLogId
    if (logId) dismissAlert(kittenId, logId)
    setDismissedKittens((prev) => new Set([...prev, kittenId]))
  }

  function goToAddKitten() {
    setKittenForm(EMPTY_KITTEN_FORM)
    setLastSavedKittenName(null)
    setEmailSendState('idle')
    setEmailSendError(null)
    setStep('add-kitten')
  }

  async function handleSendBirthAlert() {
    if (!foster) return
    const { subject, html } = buildBirthAlertEmail(foster)
    const to = getMentorEmail()
    setEmailSendState('sending')
    setEmailSendError(null)
    try {
      await sendEmail({ to, subject, html, type: 'birth_alert', fosterId: foster.id })
      setEmailSendState('sent')
    } catch (err) {
      setEmailSendError(err instanceof Error ? err.message : 'Failed to send email.')
      setEmailSendState('error')
    }
  }

  async function handleSendKittenSummaryTap() {
    if (!foster) return
    setKsSendState('loading')
    setKsSendError(null)
    try {
      const weights = await getEarliestWeightsForKittens(kittens.map((k) => k.id))
      setKittenBirthWeights(weights)
      const { editableText } = buildKittenSummaryEmail(foster, kittens, weights)
      setSummaryBody(editableText)
      setKsSendState('idle')
      setStep('kitten-summary-preview')
    } catch {
      setKsSendState('idle')
    }
  }

  async function handleSendKittenSummary() {
    if (!foster) return
    const subject = `Kitten Summary — ${foster.name}`
    const html = wrapKittenSummaryHtml(foster, summaryBody)
    const to = getMentorEmail()
    setKsSendState('sending')
    setKsSendError(null)
    try {
      await sendEmail({ to, subject, html, type: 'kitten_summary', fosterId: foster.id })
      setKsSendState('sent')
    } catch (err) {
      setKsSendError(err instanceof Error ? err.message : 'Failed to send email.')
      setKsSendState('error')
    }
  }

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
      setEmailSendState('idle')
      setEmailSendError(null)
      setStep('birth-alert-preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save birth date.')
      setStep('set-birth-date')
    }
  }

  async function handleSaveKitten(addAnother: boolean) {
    if (!foster) return

    const trimmedName = kittenForm.name.trim()
    const letter = foster.litter_letter?.toUpperCase()
    if (letter && trimmedName && !trimmedName.toUpperCase().startsWith(letter)) {
      setError(`Name must start with "${letter}".`)
      return
    }

    setStep('saving')
    setError(null)

    const placeholderName = `Kitten ${kittens.length + 1}`

    try {
      const kitten = await createKitten({
        foster_id: foster.id,
        placeholder_name: placeholderName,
        name: trimmedName || null,
        gender: kittenForm.gender || null,
        color_markings: kittenForm.color_markings.trim() || null,
        apa_number: kittenForm.apa_number.trim() || null,
        birth_date: foster.birth_date ?? null,
      })

      setKittens((prev) => [...prev, kitten])
      setLastSavedKittenName(trimmedName || placeholderName)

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

  function handleEditKittenNameTap(kitten: Kitten) {
    setSelectedKitten(kitten)
    setEditKittenNameInput(kitten.name ?? '')
    setEditKittenNameError(null)
    goTo('edit-kitten-name')
  }

  function handleLogFeedingTap(kitten: Kitten) {
    setSelectedKitten(kitten)
    setError(null)
    setPrevStep('detail')
    setStep('log-feeding')
  }

  async function handleSaveKittenName() {
    if (!selectedKitten || !foster) return
    const trimmed = editKittenNameInput.trim()
    const letter = foster.litter_letter?.toUpperCase()
    if (letter && trimmed && !trimmed.toUpperCase().startsWith(letter)) {
      setEditKittenNameError(`Name must start with "${letter}".`)
      return
    }
    setStep('saving')
    setError(null)
    try {
      const updated = await updateKittenName(selectedKitten.id, trimmed || null)
      setKittens((prev) => prev.map((k) => (k.id === updated.id ? updated : k)))
      setStep('detail')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save name.')
      setStep('edit-kitten-name')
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

  async function handleArchiveFoster() {
    if (!foster) return
    setStep('saving')
    setError(null)
    try {
      await archiveFoster(foster.id)
      const kittenIds = kittens.map((k) => k.id)
      await purgeOldWeightLogs(kittenIds, 90)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive foster.')
      setStep('confirm-archive')
    }
  }

  async function handleSaveFosterNotes() {
    if (!foster) return
    setStep('saving')
    setFosterNotesSaveError(null)
    try {
      const updated = await updateFosterNotes(foster.id, fosterNotesInput || null)
      setFoster(updated)
      setStep('detail')
    } catch (err) {
      setFosterNotesSaveError(err instanceof Error ? err.message : 'Failed to save notes.')
      setStep('edit-foster-notes')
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

  // ── Birth Alert Email Preview ────────────────────────────────────────────────
  if (step === 'birth-alert-preview') {
    const { subject, html } = buildBirthAlertEmail(foster)
    const mentorEmail = getMentorEmail()

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => setStep('set-birth-date')} />
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Send Birth Alert</h1>
        <p className="text-sm text-gray-500 mb-5">
          Preview the email before sending to your mentor.
        </p>

        {/* Recipient */}
        <p className="text-xs text-gray-500 mb-3">
          <span className="font-medium">To:</span>{' '}
          <span data-testid="email-preview-to">{mentorEmail}</span>
        </p>

        {/* Subject */}
        <div className="mb-3">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-0.5">Subject</p>
          <p className="text-sm font-semibold text-gray-900" data-testid="email-preview-subject">
            {subject}
          </p>
        </div>

        {/* Rendered HTML preview */}
        <div
          className="rounded-xl border border-gray-200 bg-white p-4 text-sm mb-5 max-h-72 overflow-y-auto"
          data-testid="email-preview-body"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: html }}
        />

        {/* Send state: sent */}
        {emailSendState === 'sent' ? (
          <div>
            <p
              role="status"
              className="mb-4 text-sm font-medium text-green-700"
              data-testid="email-sent-status"
            >
              ✓ Email sent to {mentorEmail}.
            </p>
            <button
              type="button"
              onClick={goToAddKitten}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
              data-testid="continue-to-kittens-button"
            >
              Continue — Add Kittens
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {emailSendError && (
              <p role="alert" className="text-sm text-red-600" data-testid="email-send-error">
                {emailSendError}
              </p>
            )}
            <button
              type="button"
              onClick={handleSendBirthAlert}
              disabled={emailSendState === 'sending'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
              data-testid="send-email-button"
            >
              {emailSendState === 'sending' ? 'Sending…' : 'Send Email'}
            </button>
            <button
              type="button"
              onClick={goToAddKitten}
              disabled={emailSendState === 'sending'}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
              data-testid="skip-email-button"
            >
              Skip for Now
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── Kitten Summary Email Preview ─────────────────────────────────────────────
  if (step === 'kitten-summary-preview') {
    const mentorEmail = getMentorEmail()
    const subject = `Kitten Summary — ${foster.name}`

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setKsSendState('idle'); setKsSendError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Send Kitten Summary</h1>
        <p className="text-sm text-gray-500 mb-5">
          Preview and edit the email before sending to your mentor.
        </p>

        {/* Recipient */}
        <p className="text-xs text-gray-500 mb-3">
          <span className="font-medium">To:</span>{' '}
          <span data-testid="ks-email-preview-to">{mentorEmail}</span>
        </p>

        {/* Subject */}
        <div className="mb-3">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-0.5">Subject</p>
          <p className="text-sm font-semibold text-gray-900" data-testid="ks-email-preview-subject">
            {subject}
          </p>
        </div>

        {/* Editable body */}
        <div className="mb-5">
          <label htmlFor="ks-body-textarea" className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
            Body <span className="font-normal normal-case">(editable)</span>
          </label>
          <textarea
            id="ks-body-textarea"
            value={summaryBody}
            onChange={(e) => setSummaryBody(e.target.value)}
            rows={12}
            data-testid="ks-email-body-textarea"
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 font-mono focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
          />
        </div>

        {/* Send state: sent */}
        {ksSendState === 'sent' ? (
          <div>
            <p
              role="status"
              className="mb-4 text-sm font-medium text-green-700"
              data-testid="ks-email-sent-status"
            >
              ✓ Email sent to {mentorEmail}.
            </p>
            <button
              type="button"
              onClick={() => { setKsSendState('idle'); setStep('detail') }}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
              data-testid="ks-done-button"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {ksSendError && (
              <p role="alert" className="text-sm text-red-600" data-testid="ks-email-send-error">
                {ksSendError}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleSendKittenSummary()}
              disabled={ksSendState === 'sending'}
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
              data-testid="ks-send-button"
            >
              {ksSendState === 'sending' ? 'Sending…' : 'Send Email'}
            </button>
            <button
              type="button"
              onClick={() => { setKsSendState('idle'); setKsSendError(null); setStep('detail') }}
              disabled={ksSendState === 'sending'}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
              data-testid="ks-cancel-button"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── Add Kitten ───────────────────────────────────────────────────────────────
  if (step === 'add-kitten' || (step === 'saving' && prevStep === 'add-kitten')) {
    const nextPlaceholder = `Kitten ${kittens.length + 1}`
    const letter = foster.litter_letter?.toUpperCase()

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Add Kitten</h1>
        <p className="text-sm text-gray-500 mb-2">
          {letter ? (
            <>Adding kitten #{kittens.length + 1} — name must start with{' '}
              <span className="font-bold text-violet-700">"{letter}"</span>
              {' '}or leave blank to name later.</>
          ) : (
            <>Adding{' '}
              <span className="font-medium text-violet-700" data-testid="placeholder-name">
                {nextPlaceholder}
              </span>
              {' '}— you can name it later by tapping on it.</>
          )}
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
          {letter && (
            <div>
              <label htmlFor="kitten-name" className="block text-sm font-medium text-gray-700 mb-1.5">
                Name{' '}
                <span className="font-normal text-gray-400 text-xs">Optional — must start with "{letter}"</span>
              </label>
              <input
                id="kitten-name"
                type="text"
                value={kittenForm.name}
                onChange={(e) => setKittenForm((p) => ({ ...p, name: e.target.value }))}
                placeholder={`${letter}...`}
                className={inputClass()}
              />
            </div>
          )}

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

  // ── Edit Single Kitten Name ──────────────────────────────────────────────────
  if (step === 'edit-kitten-name' || (step === 'saving' && prevStep === 'edit-kitten-name')) {
    const letter = foster.litter_letter?.toUpperCase()
    const colorNote = selectedKitten?.color_markings

    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setError(null); setEditKittenNameError(null); setStep('detail') }} />

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Name Kitten</h1>
        {colorNote && (
          <p className="text-sm text-gray-500 mb-6">{colorNote}</p>
        )}

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

        <form aria-label="Edit kitten name form" onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <div>
            <label htmlFor="edit-kitten-name-input" className="block text-sm font-medium text-gray-700 mb-1.5">
              Name
              {letter && (
                <span className="ml-1.5 font-normal text-gray-400 text-xs">Must start with "{letter}"</span>
              )}
            </label>
            <input
              id="edit-kitten-name-input"
              type="text"
              value={editKittenNameInput}
              onChange={(e) => {
                setEditKittenNameError(null)
                setEditKittenNameInput(e.target.value)
              }}
              placeholder={letter ? `${letter}...` : 'e.g. Mochi'}
              className={inputClass(!!editKittenNameError)}
              autoFocus
            />
            {editKittenNameError && (
              <p role="alert" className="mt-1 text-xs text-red-600">{editKittenNameError}</p>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveKittenName}
            disabled={step === 'saving' || !editKittenNameInput.trim()}
            className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-violet-700"
          >
            {step === 'saving' ? 'Saving…' : 'Save Name'}
          </button>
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

  // ── Confirm Archive ──────────────────────────────────────────────────────────
  if (step === 'confirm-archive' || (step === 'saving' && prevStep === 'confirm-archive')) {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto">
        <BackButton onBack={() => { setError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Archive Foster</h1>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <p className="font-semibold text-amber-900 text-sm">Archive this foster record?</p>
          <p className="mt-1 text-amber-800 text-sm">
            <span className="font-medium">{foster.name}</span> will be moved to past fosters.
            Weight logs older than 90 days will be purged to save space. This can be reviewed later.
          </p>
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={() => { setPrevStep('confirm-archive'); void handleArchiveFoster() }}
            disabled={step === 'saving'}
            data-testid="confirm-archive-button"
            className="w-full rounded-xl bg-amber-500 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:bg-amber-600"
          >
            {step === 'saving' ? 'Archiving…' : `Archive ${foster.name}`}
          </button>
          <button
            onClick={() => { setError(null); setStep('detail') }}
            disabled={step === 'saving'}
            data-testid="cancel-archive-button"
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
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

  // ── Log Feeding ──────────────────────────────────────────────────────────────
  if (step === 'log-feeding' && selectedKitten) {
    return (
      <LogFeedingModal
        kitten={selectedKitten}
        onSaved={() => { void loadAlertStatus(kittens); setStep('detail') }}
        onClose={() => setStep('detail')}
      />
    )
  }

  // ── Edit Foster Notes ────────────────────────────────────────────────────────
  if (step === 'edit-foster-notes') {
    return (
      <div className="p-4 pt-6 max-w-lg mx-auto pb-10">
        <BackButton onBack={() => { setFosterNotesSaveError(null); setStep('detail') }} />
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Foster Notes</h1>

        <div className="space-y-4">
          <div>
            <label htmlFor="foster-notes-textarea" className="block text-sm font-medium text-gray-700 mb-1.5">
              Notes
            </label>
            <textarea
              id="foster-notes-textarea"
              value={fosterNotesInput}
              onChange={(e) => setFosterNotesInput(e.target.value)}
              rows={6}
              placeholder="Care observations, vet notes, behavior…"
              data-testid="foster-notes-textarea"
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent resize-none"
            />
          </div>

          {fosterNotesSaveError && (
            <p role="alert" className="text-sm text-red-600">{fosterNotesSaveError}</p>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={handleSaveFosterNotes}
              data-testid="save-foster-notes-button"
              className="w-full rounded-xl bg-violet-600 px-4 py-3.5 text-sm font-semibold text-white active:bg-violet-700"
            >
              Save Notes
            </button>
            <button
              type="button"
              onClick={() => { setFosterNotesSaveError(null); setStep('detail') }}
              data-testid="cancel-foster-notes-button"
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3.5 text-sm font-semibold text-gray-700"
            >
              Cancel
            </button>
          </div>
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
            onClick={() => { setError(null); setPrevStep('detail'); setStep('confirm-archive') }}
            aria-label="Archive foster"
            data-testid="archive-foster-button"
            className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 active:bg-amber-100"
          >
            Archive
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

        {/* Send Kitten Summary — shown when litter letter assigned and at least one kitten is named */}
        {foster.litter_letter && kittens.some((k) => k.name) && (
          <button
            onClick={() => void handleSendKittenSummaryTap()}
            disabled={ksSendState === 'loading'}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 active:bg-gray-50 disabled:opacity-50"
            data-testid="send-kitten-summary-button"
          >
            {ksSendState === 'loading' ? 'Loading…' : 'Send Kitten Summary'}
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
              <KittenCard
                key={k.id}
                kitten={k}
                onCardClick={() => navigate(`/kittens/${k.id}`)}
                hasWeightAlert={hasWeightAlert(k.id)}
                onDismissAlert={() => handleDismissAlertForKitten(k.id)}
                stagnationHours={getStagnationHoursForKitten(k.id)}
                action={
                  <button
                    type="button"
                    onClick={() => handleLogFeedingTap(k)}
                    className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white active:bg-violet-700 min-h-[44px]"
                    aria-label={`Log feeding for ${k.name ?? k.placeholder_name ?? 'kitten'}`}
                    data-testid={`log-feeding-btn-${k.id}`}
                  >
                    Log
                  </button>
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Mom's Care section — shown once birth date is set */}
      {foster.birth_date && (
        <section aria-label="Mom's care" className="mt-6" data-testid="mom-care-section">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Mom's Care</h2>

          {/* Notes */}
          <div className="rounded-xl border border-gray-200 bg-white p-4 mb-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Notes</h3>
              <button
                type="button"
                onClick={() => { setFosterNotesInput(foster.notes ?? ''); setFosterNotesSaveError(null); setStep('edit-foster-notes') }}
                data-testid="edit-foster-notes-button"
                className="flex items-center gap-1 text-xs font-semibold text-gray-600 active:text-gray-900"
              >
                <Pencil size={12} aria-hidden="true" />
                Edit
              </button>
            </div>
            {foster.notes ? (
              <p className="text-sm text-gray-700 whitespace-pre-wrap" data-testid="foster-notes-display">
                {foster.notes}
              </p>
            ) : (
              <p className="text-sm text-gray-400 italic" data-testid="foster-notes-empty">
                No notes yet
              </p>
            )}
          </div>

          {/* Milestones */}
          <div className="space-y-2" data-testid="mom-milestone-list">
            {calculateMomMilestones(foster.birth_date).map((milestone) => {
              const today = new Date().toISOString().split('T')[0]
              const status = getMilestoneStatus(milestone, momMilestoneEvents, today)
              return (
                <MomMilestoneCard
                  key={milestone.key}
                  milestone={milestone}
                  status={status}
                  fosterId={foster.id}
                  onMarkDone={async () => {
                    try {
                      await markMilestoneComplete(foster.id, 'foster', milestone.eventType, milestone.dueDate)
                      const updated = await getMedicalEventsForAnimal(foster.id, 'foster')
                      setMomMilestoneEvents(updated)
                    } catch {
                      // non-critical
                    }
                  }}
                />
              )
            })}
          </div>
        </section>
      )}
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

// ─── MomMilestoneCard ─────────────────────────────────────────────────────────

const MOM_STATUS_CONFIG: Record<
  import('../lib/medicalEvents').MilestoneStatus,
  { label: string; borderClass: string; badgeClass: string }
> = {
  complete:  { label: 'Complete',  borderClass: 'border-green-200 bg-green-50',  badgeClass: 'bg-green-100 text-green-700' },
  overdue:   { label: 'Overdue',   borderClass: 'border-red-200 bg-red-50',      badgeClass: 'bg-red-100 text-red-700' },
  'due-soon':{ label: 'Due soon',  borderClass: 'border-amber-200 bg-amber-50',  badgeClass: 'bg-amber-100 text-amber-700' },
  upcoming:  { label: 'Upcoming',  borderClass: 'border-gray-200 bg-white',      badgeClass: 'bg-gray-100 text-gray-500' },
}

function MomMilestoneCard({
  milestone,
  status,
  onMarkDone,
}: {
  milestone: import('../lib/medicalEvents').CalculatedMilestone
  status: import('../lib/medicalEvents').MilestoneStatus
  fosterId: string
  onMarkDone: () => void
}) {
  const cfg = MOM_STATUS_CONFIG[status]
  const dueDateFormatted = new Date(milestone.dueDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div
      className={`rounded-xl border px-4 py-3 ${cfg.borderClass}`}
      data-testid={`mom-milestone-${milestone.key}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900">{milestone.label}</p>
          <p className="text-xs text-gray-500 mt-0.5">{milestone.description}</p>
          <p className="text-xs text-gray-400 mt-1">{dueDateFormatted}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${cfg.badgeClass}`}>
          {cfg.label}
        </span>
      </div>
      {status !== 'complete' && (
        <button
          type="button"
          onClick={onMarkDone}
          data-testid={`mark-mom-done-${milestone.key}`}
          className="mt-3 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 active:bg-gray-50"
        >
          Mark Done
        </button>
      )}
    </div>
  )
}
