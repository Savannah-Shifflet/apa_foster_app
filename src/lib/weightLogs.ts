import { supabase } from './supabase'
import type { WeightFeedingLog, FeedingType } from '../types/database'

export interface CreateWeightLogInput {
  kitten_id: string
  logged_at: string       // datetime-local string, e.g. "2025-05-07T14:30"
  pre_weight_g: number
  post_weight_g: number | null
  feeding_type: FeedingType
  notes: string | null
}

/** Inserts a new weight/feeding log entry and returns it. */
export async function createWeightLog(input: CreateWeightLogInput): Promise<WeightFeedingLog> {
  const { data, error } = await supabase
    .from('weight_feeding_logs')
    .insert(input)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Returns all weight/feeding logs for a kitten, newest first.
 * Empty array if none exist yet.
 */
export async function getWeightLogsForKitten(kittenId: string): Promise<WeightFeedingLog[]> {
  const { data, error } = await supabase
    .from('weight_feeding_logs')
    .select('*')
    .eq('kitten_id', kittenId)
    .order('logged_at', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}

// ─── Alert status (one Supabase query for all kittens) ───────────────────────

export interface AlertStatus {
  isAlerted: boolean
  /** ID of the latest log that triggered the alert (used as dismiss key). */
  latestLogId: string | null
  /** Hours since last weight gain, or null if no prior log. */
  stagnationHours: number | null
}

/**
 * Checks whether any kitten in `kittenIds` has a weight-alert condition
 * (no gain or loss vs. nearest prior entry within 36h).
 *
 * Uses a single query scoped to the last 72h — enough to cover two 36h windows
 * while keeping the payload small even for long-running fosters.
 *
 * Returns a Map keyed by kittenId. Missing entries → not alerted.
 */
export async function getWeightAlertStatus(
  kittenIds: string[],
): Promise<Map<string, AlertStatus>> {
  if (kittenIds.length === 0) return new Map()

  const since = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString()

  const { data, error } = await supabase
    .from('weight_feeding_logs')
    .select('*')
    .in('kitten_id', kittenIds)
    .gte('logged_at', since)
    .order('logged_at', { ascending: false })

  if (error) throw new Error(error.message)
  const logs = (data ?? []) as WeightFeedingLog[]

  const result = new Map<string, AlertStatus>()
  for (const kittenId of kittenIds) {
    const kittenLogs = logs.filter((l) => l.kitten_id === kittenId)
    if (kittenLogs.length === 0) {
      result.set(kittenId, { isAlerted: false, latestLogId: null, stagnationHours: null })
    } else {
      result.set(kittenId, {
        isAlerted: isWeightFlagged(kittenLogs[0], kittenLogs),
        latestLogId: kittenLogs[0].id,
        stagnationHours: getWeightStagnationHours(kittenLogs[0], kittenLogs),
      })
    }
  }
  return result
}

// ─── Latest weights (most recent log per kitten) ─────────────────────────────

export interface LatestWeight {
  weight: number    // pre_weight_g of the most recent log
  loggedAt: string  // ISO timestamp of that log
}

/**
 * Returns a Map of kittenId → most recent `pre_weight_g` + `logged_at`.
 * Used to populate the Friday weight report.
 * Missing map entries mean no logs exist for that kitten.
 */
export async function getLatestWeightsForKittens(
  kittenIds: string[],
): Promise<Map<string, LatestWeight>> {
  if (kittenIds.length === 0) return new Map()

  const { data, error } = await supabase
    .from('weight_feeding_logs')
    .select('kitten_id, pre_weight_g, logged_at')
    .in('kitten_id', kittenIds)
    .order('logged_at', { ascending: false })

  if (error) throw new Error(error.message)
  const logs = (data ?? []) as Pick<WeightFeedingLog, 'kitten_id' | 'pre_weight_g' | 'logged_at'>[]

  const result = new Map<string, LatestWeight>()
  for (const log of logs) {
    if (!result.has(log.kitten_id)) {
      result.set(log.kitten_id, { weight: log.pre_weight_g, loggedAt: log.logged_at })
    }
  }
  return result
}

// ─── Earliest weights (birth weight per kitten) ───────────────────────────────

/**
 * Returns a Map of kittenId → earliest recorded pre_weight_g (i.e. the birth weight).
 * Used to populate birth weights in the kitten summary email.
 * Missing entries mean no logs exist for that kitten.
 */
export async function getEarliestWeightsForKittens(
  kittenIds: string[],
): Promise<Map<string, number>> {
  if (kittenIds.length === 0) return new Map()

  const { data, error } = await supabase
    .from('weight_feeding_logs')
    .select('kitten_id, pre_weight_g, logged_at')
    .in('kitten_id', kittenIds)
    .order('logged_at', { ascending: true })

  if (error) throw new Error(error.message)
  const logs = (data ?? []) as Pick<WeightFeedingLog, 'kitten_id' | 'pre_weight_g' | 'logged_at'>[]

  const result = new Map<string, number>()
  for (const log of logs) {
    if (!result.has(log.kitten_id)) {
      result.set(log.kitten_id, log.pre_weight_g)
    }
  }
  return result
}

// ─── Purge (on foster archive) ────────────────────────────────────────────────

/**
 * Deletes weight/feeding log entries older than `olderThanDays` days for the
 * given kittens. Called when archiving a foster to keep storage lean.
 * No-op if `kittenIds` is empty.
 */
export async function purgeOldWeightLogs(
  kittenIds: string[],
  olderThanDays: number,
): Promise<void> {
  if (kittenIds.length === 0) return
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000).toISOString()
  const { error } = await supabase
    .from('weight_feeding_logs')
    .delete()
    .in('kitten_id', kittenIds)
    .lt('logged_at', cutoff)

  if (error) throw new Error(error.message)
}

// ─── Pure display helpers (no Supabase calls) ─────────────────────────────────

/**
 * Returns the gram delta between `entry` and the nearest prior entry, or null
 * if there is no prior entry (i.e. this is the oldest log).
 */
export function getWeightDelta(
  entry: WeightFeedingLog,
  allLogs: WeightFeedingLog[],
): number | null {
  const entryTime = new Date(entry.logged_at).getTime()
  const prior = allLogs
    .filter((l) => new Date(l.logged_at).getTime() < entryTime)
    .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime())[0]
  if (!prior) return null
  return entry.pre_weight_g - prior.pre_weight_g
}

/**
 * Returns true when the kitten's pre-weight shows no gain (or an outright loss)
 * compared to the nearest prior log entry within a 36-hour look-back window.
 * Returns false when there is no prior entry in that window.
 */
export function isWeightFlagged(
  entry: WeightFeedingLog,
  allLogs: WeightFeedingLog[],
): boolean {
  const entryTime = new Date(entry.logged_at).getTime()
  const window36h = 36 * 60 * 60 * 1000
  const nearest = allLogs
    .filter((l) => {
      const t = new Date(l.logged_at).getTime()
      return t < entryTime && entryTime - t <= window36h
    })
    .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime())[0]
  if (!nearest) return false
  return entry.pre_weight_g <= nearest.pre_weight_g
}

/**
 * Returns the number of hours since the kitten last showed a weight gain,
 * by walking back through logs from the given entry.
 * Returns null if there is no prior entry to compare against.
 *
 * "No gain" means pre_weight_g <= the nearest prior pre_weight_g.
 */
export function getWeightStagnationHours(
  entry: WeightFeedingLog,
  allLogs: WeightFeedingLog[],
): number | null {
  const entryTime = new Date(entry.logged_at).getTime()
  // Find all prior logs, sorted newest-first
  const priorLogs = allLogs
    .filter((l) => new Date(l.logged_at).getTime() < entryTime)
    .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime())

  if (priorLogs.length === 0) return null

  const nearest = priorLogs[0]
  // If there IS a gain at this entry, stagnation is 0 (or not stagnant at all)
  if (entry.pre_weight_g > nearest.pre_weight_g) return 0

  // Walk back to find the last log that had a HIGHER weight than the one before it
  // i.e., find the most recent entry that was a gain, then measure from there
  // Simple approach: measure from the last known-higher-weight log
  // Walk through prior logs to find where the weight was last higher
  let stagnationStartTime = new Date(entry.logged_at).getTime()

  for (let i = 0; i < priorLogs.length; i++) {
    const current = priorLogs[i]
    const next = priorLogs[i + 1] // one step further back

    if (next === undefined) {
      // Current is the oldest log we have — stagnation may go back to here
      stagnationStartTime = new Date(current.logged_at).getTime()
      break
    }

    if (current.pre_weight_g > next.pre_weight_g) {
      // current was a gain vs its prior — stagnation started at the entry AFTER current
      // which is priorLogs[i-1] or entry itself
      stagnationStartTime = i === 0
        ? new Date(entry.logged_at).getTime()
        : new Date(priorLogs[i - 1].logged_at).getTime()
      break
    }
  }

  return Math.floor((entryTime - stagnationStartTime) / (60 * 60 * 1000))
}

/**
 * Returns the recommended force-feeding target in grams:
 * 4% of current body weight, rounded to the nearest gram.
 */
export function getForceFeedingTarget4Pct(weightG: number): number {
  return Math.round(weightG * 0.04)
}
