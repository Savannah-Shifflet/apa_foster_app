import { supabase } from './supabase'
import type { Kitten } from '../types/database'

export interface CreateKittenInput {
  foster_id: string
  placeholder_name: string // "Kitten 1", "Kitten 2", etc.
  name?: string | null // Set immediately when litter letter is already assigned
  gender: 'female' | 'male' | 'unknown' | null
  color_markings: string | null
  apa_number: string | null
  birth_date: string | null // inherited from foster birth_date
}

/** Returns a single kitten by its ID. Throws if not found. */
export async function getKittenById(id: string): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .select('*')
    .eq('id', id)
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Returns all kittens for a foster, ordered by creation time.
 * Empty array if none exist yet.
 */
export async function getKittensForFoster(fosterId: string): Promise<Kitten[]> {
  const { data, error } = await supabase
    .from('kittens')
    .select('*')
    .eq('foster_id', fosterId)
    .order('created_at', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

/** Updates the assigned name for a kitten. Pass null or empty string to clear. Returns the updated row. */
export async function updateKittenName(id: string, name: string | null): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .update({ name: name?.trim() || null })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Sets a kitten's status to 'adopted'. Returns the updated row. */
export async function markKittenAdopted(id: string): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .update({ status: 'adopted' })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Updates the notes field for a kitten. Pass null to clear. Returns the updated row. */
export async function updateKittenNotes(id: string, notes: string | null): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .update({ notes: notes?.trim() || null })
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Inserts a new kitten record and returns it. */
export async function createKitten(input: CreateKittenInput): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .insert(input)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}
