// Shared TypeScript types mirroring the Supabase database schema.
// These are hand-written for now. In a future enhancement, generate
// them automatically from the Supabase type generator.

export type FosterType = 'pregnant_cat' | 'nursing_mom' | 'bottle_baby' | 'dog' | 'cat'
export type FosterStatus = 'active' | 'archived'
export type Gender = 'female' | 'male'
export type KittenGender = 'female' | 'male' | 'unknown'
export type KittenStatus = 'active' | 'adopted' | 'deceased'
export type FeedingType = 'nursing' | 'bottle' | 'gruel' | 'syringe' | 'weight_only'
export type AnimalType = 'kitten' | 'foster'
export type MedicalEventType =
  | 'fvrcp'
  | 'dewormer'
  | 'felv_test'
  | 'flea_prevention'
  | 'microchip'
  | 'wellness_exam'
  | 'rabies'
  | 'spay_neuter'
  | 'marketing_materials'
  | 'other'
export type EmailType = 'birth_alert' | 'kitten_summary' | 'weekly_weight' | 'mentor_note'

export interface Foster {
  id: string
  type: FosterType
  name: string
  breed: string | null
  apa_number: string | null
  age_estimate: string | null
  gender: Gender | null
  intake_date: string // ISO date string
  birth_date: string | null // ISO date string
  litter_letter: string | null
  litter_number: string | null
  status: FosterStatus
  notes: string | null
  created_at: string // ISO timestamp
}

export interface Kitten {
  id: string
  foster_id: string
  placeholder_name: string | null // "Kitten 1", "Kitten 2" etc.
  name: string | null // Final name starting with litter letter
  apa_number: string | null
  gender: KittenGender | null
  color_markings: string | null
  birth_date: string | null // ISO date string
  status: KittenStatus
  notes: string | null
  created_at: string // ISO timestamp
}

export interface WeightFeedingLog {
  id: string
  kitten_id: string
  logged_at: string // ISO timestamp (date + time)
  pre_weight_g: number
  post_weight_g: number | null
  feeding_type: FeedingType
  notes: string | null
}

export interface MedicalEvent {
  id: string
  animal_id: string // FK to kittens.id or fosters.id
  animal_type: AnimalType
  event_type: MedicalEventType
  due_date: string | null // ISO date string
  completed_date: string | null // ISO date string
  notes: string | null
}

export interface EmailLog {
  id: string
  foster_id: string
  type: EmailType
  sent_at: string // ISO timestamp
  subject: string
  body: string // Snapshot of what was sent
}
