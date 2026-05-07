import { supabase } from './supabase'
import type { Foster } from '../types/database'

export interface CreateFosterInput {
  type: 'pregnant_cat' | 'bottle_baby'
  name: string
  breed: string | null
  apa_number: string | null
  age_estimate: string | null
  gender: 'female' | 'male' | null
  intake_date: string // YYYY-MM-DD
  birth_date: string | null // YYYY-MM-DD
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
