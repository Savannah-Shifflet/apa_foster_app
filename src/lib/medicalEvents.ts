import { supabase } from './supabase'
import type { MedicalEvent, MedicalEventType, AnimalType } from '../types/database'

export type { MedicalEvent }

// ─── Milestone Calculator (pure — no Supabase) ────────────────────────────────

export interface CalculatedMilestone {
  /** Stable key for UI/completion matching: "{eventType}-{weekNumber}" */
  key: string
  label: string
  description: string
  dueDate: string       // ISO date string (YYYY-MM-DD)
  eventType: MedicalEventType
  weekNumber: number    // 0 = at birth/intake
}

export type MilestoneStatus = 'complete' | 'overdue' | 'due-soon' | 'upcoming'

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

/**
 * Returns the standard APA kitten milestone schedule calculated from the birth date.
 * Pure function — no side effects.
 */
export function calculateMilestones(birthDate: string): CalculatedMilestone[] {
  return [
    {
      key: 'fvrcp-0',
      label: 'FVRCP #1',
      description: 'First FVRCP vaccine — given at intake',
      dueDate: birthDate,
      eventType: 'fvrcp',
      weekNumber: 0,
    },
    {
      key: 'dewormer-2',
      label: 'Dewormer #1',
      description: 'First dewormer dose — repeat every 2 weeks',
      dueDate: addDays(birthDate, 14),
      eventType: 'dewormer',
      weekNumber: 2,
    },
    {
      key: 'wellness-4',
      label: '4-Week Check',
      description: 'Schedule in advance · Dewormer #2 · Transition to gruel',
      dueDate: addDays(birthDate, 28),
      eventType: 'wellness_exam',
      weekNumber: 4,
    },
    {
      key: 'wellness-6',
      label: '6-Week Exam',
      description:
        'FeLV test · Microchip · Flea prevention · Dewormer #3 · FVRCP booster · Spay/neuter eligible at ≥680g',
      dueDate: addDays(birthDate, 42),
      eventType: 'wellness_exam',
      weekNumber: 6,
    },
    {
      key: 'other-8',
      label: 'Graduation',
      description: 'Graduation to Cat Program — adoption appointments open',
      dueDate: addDays(birthDate, 56),
      eventType: 'other',
      weekNumber: 8,
    },
    {
      key: 'rabies-12',
      label: 'Rabies Vaccine',
      description: 'Eligible at 12 weeks or once ≥3 lb (1.36 kg)',
      dueDate: addDays(birthDate, 84),
      eventType: 'rabies',
      weekNumber: 12,
    },
  ]
}

/**
 * Returns the display status of a milestone given the already-loaded events and today's date.
 * Pure function — no side effects.
 *
 * @param today ISO date string (YYYY-MM-DD)
 */
export function getMilestoneStatus(
  milestone: CalculatedMilestone,
  events: MedicalEvent[],
  today: string,
): MilestoneStatus {
  const isComplete = events.some(
    (e) =>
      e.event_type === milestone.eventType &&
      e.due_date === milestone.dueDate &&
      e.completed_date !== null,
  )
  if (isComplete) return 'complete'

  const daysUntilDue =
    (new Date(milestone.dueDate + 'T00:00:00').getTime() -
      new Date(today + 'T00:00:00').getTime()) /
    (1000 * 60 * 60 * 24)

  if (daysUntilDue < 0) return 'overdue'
  if (daysUntilDue <= 7) return 'due-soon'
  return 'upcoming'
}

/**
 * Returns the date (ISO YYYY-MM-DD) when marketing materials become due —
 * 6 weeks (42 days) after the given birth date.
 * Pure function — no side effects.
 */
export function getMarketingMaterialsDueDate(birthDate: string): string {
  return addDays(birthDate, 42)
}

/**
 * Returns the milestone schedule for the foster mom — currently just
 * spay/neuter eligibility once kittens graduate (birth date + 56 days / 8 weeks).
 * Pure function — no side effects.
 */
export function calculateMomMilestones(birthDate: string): CalculatedMilestone[] {
  return [
    {
      key: 'spay-neuter-8',
      label: 'Spay/Neuter Eligible',
      description: 'Mom is eligible for spay/neuter once kittens graduate at 8 weeks',
      dueDate: addDays(birthDate, 56),
      eventType: 'spay_neuter',
      weekNumber: 8,
    },
  ]
}

// ─── Supabase CRUD ────────────────────────────────────────────────────────────

/** Returns all medical events for a given animal, ordered by due_date ascending. */
export async function getMedicalEventsForAnimal(
  animalId: string,
  animalType: AnimalType,
): Promise<MedicalEvent[]> {
  const { data, error } = await supabase
    .from('medical_events')
    .select('*')
    .eq('animal_id', animalId)
    .eq('animal_type', animalType)
    .order('due_date', { ascending: true })

  if (error) throw new Error(error.message)
  return (data ?? []) as MedicalEvent[]
}

/**
 * Returns medical events for multiple animals in a single query, keyed by animalId.
 * Missing map entries → no events for that animal.
 */
export async function getMedicalEventsForAnimals(
  animalIds: string[],
  animalType: AnimalType,
): Promise<Map<string, MedicalEvent[]>> {
  if (animalIds.length === 0) return new Map()

  const { data, error } = await supabase
    .from('medical_events')
    .select('*')
    .in('animal_id', animalIds)
    .eq('animal_type', animalType)
    .order('due_date', { ascending: true })

  if (error) throw new Error(error.message)
  const events = (data ?? []) as MedicalEvent[]

  const result = new Map<string, MedicalEvent[]>()
  for (const animalId of animalIds) {
    result.set(animalId, events.filter((e) => e.animal_id === animalId))
  }
  return result
}

/**
 * Marks a calculated milestone as complete by inserting a medical_events row.
 * Uses today's date as completed_date.
 */
export async function markMilestoneComplete(
  animalId: string,
  animalType: AnimalType,
  eventType: MedicalEventType,
  dueDate: string,
): Promise<MedicalEvent> {
  const completedDate = new Date().toISOString().split('T')[0]

  const { data, error } = await supabase
    .from('medical_events')
    .insert({
      animal_id: animalId,
      animal_type: animalType,
      event_type: eventType,
      due_date: dueDate,
      completed_date: completedDate,
    })
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as MedicalEvent
}

// ─── Marketing Materials ──────────────────────────────────────────────────────

/**
 * Returns true if marketing materials have already been marked submitted
 * for the given foster (stored as a completed `marketing_materials` event
 * with `animal_type = 'foster'`).
 */
export async function isMarketingMaterialsSubmitted(fosterId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('medical_events')
    .select('id')
    .eq('animal_id', fosterId)
    .eq('animal_type', 'foster')
    .eq('event_type', 'marketing_materials')
    .not('completed_date', 'is', null)
    .limit(1)

  if (error) throw new Error(error.message)
  return ((data ?? []) as { id: string }[]).length > 0
}

/**
 * Records that marketing materials have been submitted by inserting a
 * completed `marketing_materials` event on the foster record.
 * `dueDate` should be the 6-week date (computed via getMarketingMaterialsDueDate).
 */
export async function markMarketingMaterialsSubmitted(
  fosterId: string,
  dueDate: string,
): Promise<MedicalEvent> {
  const completedDate = new Date().toISOString().split('T')[0]

  const { data, error } = await supabase
    .from('medical_events')
    .insert({
      animal_id: fosterId,
      animal_type: 'foster',
      event_type: 'marketing_materials',
      due_date: dueDate,
      completed_date: completedDate,
    })
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as MedicalEvent
}
