import { describe, it, expect } from 'vitest'
import {
  buildBirthAlertEmail,
  buildKittenSummaryEmail,
  wrapKittenSummaryHtml,
  buildWeeklyWeightEmail,
  wrapWeeklyWeightHtml,
} from './emailTemplates'
import type { Foster, Kitten } from '../types/database'
import type { LatestWeight } from './weightLogs'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const baseFoster: Foster = {
  id: 'foster-1',
  type: 'pregnant_cat',
  name: 'Luna',
  breed: 'Domestic shorthair',
  apa_number: 'APA-12345',
  age_estimate: '~1 year',
  gender: 'female',
  intake_date: '2025-05-01',
  birth_date: '2025-05-07',
  litter_letter: null,
  litter_number: null,
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

// ─── buildBirthAlertEmail ─────────────────────────────────────────────────────

describe('buildBirthAlertEmail — subject', () => {
  it('includes the foster name in the subject', () => {
    const { subject } = buildBirthAlertEmail(baseFoster)
    expect(subject).toContain('Luna')
  })

  it('has "Birth Alert" in the subject', () => {
    const { subject } = buildBirthAlertEmail(baseFoster)
    expect(subject).toMatch(/birth alert/i)
  })

  it('returns a non-empty subject string', () => {
    const { subject } = buildBirthAlertEmail(baseFoster)
    expect(typeof subject).toBe('string')
    expect(subject.length).toBeGreaterThan(0)
  })
})

describe('buildBirthAlertEmail — html body', () => {
  it('contains the foster name', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    expect(html).toContain('Luna')
  })

  it('contains "Birth Alert" heading', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    expect(html).toMatch(/birth alert/i)
  })

  it('contains the birth date when set', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    // birth_date '2025-05-07' → formatted date contains "2025" and "May"
    expect(html).toContain('2025')
    expect(html).toMatch(/may/i)
  })

  it('uses "today" when birth_date is null', () => {
    const { html } = buildBirthAlertEmail({ ...baseFoster, birth_date: null })
    expect(html).toContain('today')
  })

  it('contains the APA number when set', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    expect(html).toContain('APA-12345')
  })

  it('does not include the APA row when apa_number is null', () => {
    const { html } = buildBirthAlertEmail({ ...baseFoster, apa_number: null })
    expect(html).not.toContain('APA #')
  })

  it('HTML-escapes special characters in the foster name', () => {
    const { html } = buildBirthAlertEmail({ ...baseFoster, name: '<script>alert(1)</script>' })
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('HTML-escapes special characters in the APA number', () => {
    const { html } = buildBirthAlertEmail({ ...baseFoster, apa_number: '<test>' })
    expect(html).not.toContain('<test>')
    expect(html).toContain('&lt;test&gt;')
  })

  it('returns a valid HTML string starting with <!DOCTYPE html>', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    expect(html).toMatch(/^<!DOCTYPE html>/i)
  })

  it('includes foster type label for pregnant_cat', () => {
    const { html } = buildBirthAlertEmail(baseFoster)
    expect(html).toContain('Pregnant cat')
  })

  it('includes foster type label for nursing_mom', () => {
    const { html } = buildBirthAlertEmail({ ...baseFoster, type: 'nursing_mom' })
    expect(html).toContain('Nursing mom')
  })
})

// ─── buildKittenSummaryEmail ──────────────────────────────────────────────────

const fosterWithLetter: Foster = {
  ...baseFoster,
  litter_letter: 'B',
  litter_number: 'B-24',
}

const baseKitten: Kitten = {
  id: 'kitten-1',
  foster_id: 'foster-1',
  placeholder_name: 'Kitten 1',
  name: 'Biscuit',
  apa_number: null,
  gender: 'female',
  color_markings: 'Orange tabby',
  birth_date: '2025-05-07',
  status: 'active',
  notes: null,
  created_at: '2025-05-07T00:00:00Z',
}

const baseWeights = new Map([['kitten-1', 95]])

describe('buildKittenSummaryEmail — subject', () => {
  it('includes the foster name in the subject', () => {
    const { subject } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(subject).toContain('Luna')
  })

  it('has "Kitten Summary" in the subject', () => {
    const { subject } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(subject).toMatch(/kitten summary/i)
  })
})

describe('buildKittenSummaryEmail — editableText', () => {
  it('contains the foster name in the header line', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('Luna')
  })

  it('includes the litter letter label', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('B litter')
  })

  it('uses generic "litter" label when litter_letter is null', () => {
    const { editableText } = buildKittenSummaryEmail(baseFoster, [baseKitten], baseWeights)
    expect(editableText).toContain('litter')
    expect(editableText).not.toContain('B litter')
  })

  it('contains the kitten name', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('Biscuit')
  })

  it('falls back to placeholder_name when name is null', () => {
    const { editableText } = buildKittenSummaryEmail(
      fosterWithLetter,
      [{ ...baseKitten, name: null }],
      baseWeights,
    )
    expect(editableText).toContain('Kitten 1')
  })

  it('contains the kitten gender', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('Female')
  })

  it('contains the color/markings', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('Orange tabby')
  })

  it('contains birth weight in grams when available', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(editableText).toContain('95g')
  })

  it('shows "not recorded" when birth weight is missing', () => {
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], new Map())
    expect(editableText).toContain('not recorded')
  })

  it('includes all kittens when multiple kittens present', () => {
    const kitten2: Kitten = { ...baseKitten, id: 'kitten-2', name: 'Butterscotch', color_markings: 'Cream' }
    const weights = new Map([['kitten-1', 95], ['kitten-2', 110]])
    const { editableText } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten, kitten2], weights)
    expect(editableText).toContain('Biscuit')
    expect(editableText).toContain('Butterscotch')
    expect(editableText).toContain('95g')
    expect(editableText).toContain('110g')
  })
})

describe('buildKittenSummaryEmail — html', () => {
  it('returns a valid HTML string starting with <!DOCTYPE html>', () => {
    const { html } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(html).toMatch(/^<!DOCTYPE html>/i)
  })

  it('contains "Kitten Summary" heading', () => {
    const { html } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(html).toMatch(/kitten summary/i)
  })

  it('contains the foster name', () => {
    const { html } = buildKittenSummaryEmail(fosterWithLetter, [baseKitten], baseWeights)
    expect(html).toContain('Luna')
  })
})

describe('wrapKittenSummaryHtml', () => {
  it('HTML-escapes special characters in the edited body', () => {
    const html = wrapKittenSummaryHtml(baseFoster, '<script>alert(1)</script>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('HTML-escapes special characters in the foster name', () => {
    const html = wrapKittenSummaryHtml({ ...baseFoster, name: '<Test>' }, 'body text')
    expect(html).not.toContain('<Test>')
    expect(html).toContain('&lt;Test&gt;')
  })

  it('returns a valid HTML string starting with <!DOCTYPE html>', () => {
    const html = wrapKittenSummaryHtml(baseFoster, 'body text')
    expect(html).toMatch(/^<!DOCTYPE html>/i)
  })
})

// ─── buildWeeklyWeightEmail ───────────────────────────────────────────────────

const TODAY = '2025-05-07'
const RECENT_AT = '2025-05-06T12:00:00Z'   // 1 day ago — fresh
const STALE_AT = '2025-04-25T12:00:00Z'    // >7 days ago — stale

const weeklyFoster: Foster = {
  ...baseFoster,
  litter_letter: 'B',
  litter_number: 'B-24',
}

const kittenA: Kitten = {
  id: 'k-a',
  foster_id: 'foster-1',
  name: 'Biscuit',
  placeholder_name: null,
  apa_number: null,
  gender: 'male',
  color_markings: 'orange',
  birth_date: '2025-04-01',
  status: 'active',
  notes: null,
  created_at: '2025-04-01T00:00:00Z',
}

const kittenB: Kitten = {
  ...kittenA,
  id: 'k-b',
  name: 'Mochi',
}

describe('buildWeeklyWeightEmail — subject', () => {
  it('includes the foster name in the subject', () => {
    const { subject } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], new Map(), new Map(), TODAY)
    expect(subject).toContain('Luna')
  })

  it('subject starts with "Friday Weight Report"', () => {
    const { subject } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], new Map(), new Map(), TODAY)
    expect(subject).toMatch(/^Friday Weight Report/)
  })
})

describe('buildWeeklyWeightEmail — editableText', () => {
  it('includes the foster name and litter label in the header line', () => {
    const { editableText } = buildWeeklyWeightEmail(
      weeklyFoster, [kittenA], new Map(), new Map(), TODAY,
    )
    expect(editableText).toContain("Luna's B litter")
  })

  it('includes kitten name and weight for a kitten with a fresh log', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: RECENT_AT }],
    ])
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, new Map(), TODAY)
    expect(editableText).toContain('Biscuit: 450g')
  })

  it('includes a ⚠ marker for a kitten whose log is stale (>7 days old)', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: STALE_AT }],
    ])
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, new Map(), TODAY)
    expect(editableText).toContain('⚠')
  })

  it('shows "No weight logged" for a kitten with no log at all', () => {
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], new Map(), new Map(), TODAY)
    expect(editableText).toContain('No weight logged')
  })

  it('includes optional note when provided', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: RECENT_AT }],
    ])
    const notes = new Map([['k-a', 'Doing great!']])
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, notes, TODAY)
    expect(editableText).toContain('Note: Doing great!')
  })

  it('does not include note line when note is empty string', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: RECENT_AT }],
    ])
    const notes = new Map([['k-a', '   ']])   // whitespace-only
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, notes, TODAY)
    expect(editableText).not.toContain('Note:')
  })

  it('includes all kittens in order', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: RECENT_AT }],
      ['k-b', { weight: 380, loggedAt: RECENT_AT }],
    ])
    const { editableText } = buildWeeklyWeightEmail(weeklyFoster, [kittenA, kittenB], weights, new Map(), TODAY)
    const posA = editableText.indexOf('Biscuit')
    const posB = editableText.indexOf('Mochi')
    expect(posA).toBeGreaterThan(-1)
    expect(posB).toBeGreaterThan(-1)
    expect(posA).toBeLessThan(posB)
  })
})

describe('buildWeeklyWeightEmail — staleKittenIds', () => {
  it('returns empty array when all kittens have fresh weights', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: RECENT_AT }],
    ])
    const { staleKittenIds } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, new Map(), TODAY)
    expect(staleKittenIds).toHaveLength(0)
  })

  it('includes kitten id when log is stale', () => {
    const weights: Map<string, LatestWeight> = new Map([
      ['k-a', { weight: 450, loggedAt: STALE_AT }],
    ])
    const { staleKittenIds } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], weights, new Map(), TODAY)
    expect(staleKittenIds).toContain('k-a')
  })

  it('includes kitten id when no log exists', () => {
    const { staleKittenIds } = buildWeeklyWeightEmail(weeklyFoster, [kittenA], new Map(), new Map(), TODAY)
    expect(staleKittenIds).toContain('k-a')
  })
})

describe('wrapWeeklyWeightHtml', () => {
  it('returns a valid HTML string starting with <!DOCTYPE html>', () => {
    const html = wrapWeeklyWeightHtml(weeklyFoster, 'body text')
    expect(html).toMatch(/^<!DOCTYPE html>/i)
  })

  it('HTML-escapes special characters in the foster name', () => {
    const html = wrapWeeklyWeightHtml({ ...weeklyFoster, name: '<Test>' }, 'body text')
    expect(html).not.toContain('<Test>')
    expect(html).toContain('&lt;Test&gt;')
  })

  it('HTML-escapes special characters in the edited body text', () => {
    const html = wrapWeeklyWeightHtml(weeklyFoster, 'Biscuit: 450g & doing <great>')
    expect(html).toContain('&amp;')
    expect(html).toContain('&lt;great&gt;')
  })
})
