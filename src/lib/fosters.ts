import { supabase } from './supabase'
import type { Foster } from '../types/database'

export interface CreateFosterInput {
  type: 'pregnant_cat' | 'nursing_mom' | 'bottle_baby'
  name: string
  breed: string | null
  apa_number: string | null
  age_estimate: string | null
  gender: 'female' | 'male' | null
  intake_date: string // YYYY-MM-DD
  birth_date: string | null // YYYY-MM-DD
}

export interface UpdateFosterInput {
  name?: string
  breed?: string | null
  apa_number?: string | null
  age_estimate?: string | null
  gender?: 'female' | 'male' | null
  intake_date?: string
  birth_date?: string | null
}

/** Returns the single active foster, or null if none exists. */
export async function getActiveFoster(): Promise<Foster | null> {
  const { data, error } = await supabase
    .from('fosters')
    .select('*')
    .eq('status', 'active')
    .limit(1)

  if (error) throw new Error(error.message)
  return data?.[0] ?? null
}

/** Inserts a new foster record. Returns the created row. */
export async function createFoster(input: CreateFosterInput): Promise<Foster> {
  const { data, error } = await supabase
    .from('fosters')
    .insert(input)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Sets a foster's status to 'archived'. */
export async function archiveFoster(id: string): Promise<void> {
  const { error } = await supabase
    .from('fosters')
    .update({ status: 'archived' })
    .eq('id', id)

  if (error) throw new Error(error.message)
}

/**
 * Saves the litter letter and litter number assigned by the APA mentor.
 * Returns the updated foster row.
 */
export async function assignLitterLetter(
  id: string,
  litterLetter: string,
  litterNumber: string,
): Promise<Foster> {
  const { data, error } = await supabase
    .from('fosters')
    .update({ litter_letter: litterLetter.toUpperCase(), litter_number: litterNumber })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Records the birth date on a foster, transitioning it to active-litter state.
 * Returns the updated foster row.
 */
export async function setFosterBirthDate(id: string, birthDate: string): Promise<Foster> {
  const { data, error } = await supabase
    .from('fosters')
    .update({ birth_date: birthDate })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Updates editable fields on a foster. Returns the updated foster row. */
export async function updateFoster(id: string, input: UpdateFosterInput): Promise<Foster> {
  const { data, error } = await supabase
    .from('fosters')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Returns all archived fosters, ordered by creation date descending. */
export async function getArchivedFosters(): Promise<Foster[]> {
  const { data, error } = await supabase
    .from('fosters')
    .select('*')
    .eq('status', 'archived')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as Foster[]
}

/** Permanently deletes a foster record and its associated kittens. */
export async function deleteFoster(id: string): Promise<void> {
  const { error } = await supabase
    .from('fosters')
    .delete()
    .eq('id', id)

  if (error) throw new Error(error.message)
}

/** Updates the notes field for a foster. Pass null to clear. Returns the updated row. */
export async function updateFosterNotes(id: string, notes: string | null): Promise<Foster> {
  const { data, error } = await supabase
    .from('fosters')
    .update({ notes: notes?.trim() || null })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}
