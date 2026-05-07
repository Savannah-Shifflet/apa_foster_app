import { supabase } from './supabase'
import type { EmailLog, EmailType } from '../types/database'

export interface CreateEmailLogInput {
  foster_id: string
  type: EmailType
  subject: string
  body: string
}

/** Inserts a new email log entry and returns it. */
export async function createEmailLog(input: CreateEmailLogInput): Promise<EmailLog> {
  const { data, error } = await supabase
    .from('email_logs')
    .insert({ ...input, sent_at: new Date().toISOString() })
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Returns all email logs for a foster, newest first.
 * Empty array if none exist yet.
 */
export async function getEmailLogsForFoster(fosterId: string): Promise<EmailLog[]> {
  const { data, error } = await supabase
    .from('email_logs')
    .select('*')
    .eq('foster_id', fosterId)
    .order('sent_at', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}
