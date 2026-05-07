import { supabase } from './supabase'
import type { Kitten } from '../types/database'

export interface CreateKittenInput {
  foster_id: string
  placeholder_name: string // "Kitten 1", "Kitten 2", etc.
  gender: 'female' | 'male' | 'unknown' | null
  color_markings: string | null
  apa_number: string | null
  birth_date: string | null // inherited from foster birth_date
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

/** Updates the assigned name for a kitten. Returns the updated row. */
export async function updateKittenName(id: string, name: string): Promise<Kitten> {
  const { data, error } = await supabase
    .from('kittens')
    .update({ name })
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
