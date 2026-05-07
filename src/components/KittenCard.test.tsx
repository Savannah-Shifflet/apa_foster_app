import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import KittenCard, { kittenDisplayName } from './KittenCard'
import type { Kitten } from '../types/database'

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const baseKitten: Kitten = {
  id: 'kitten-1',
  foster_id: 'foster-1',
  placeholder_name: 'Kitten 1',
  name: null,
  apa_number: null,
  gender: 'female',
  color_markings: 'Orange tabby, white chest',
  birth_date: '2025-05-01',
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

// ─── kittenDisplayName helper ─────────────────────────────────────────────────

describe('kittenDisplayName', () => {
  it('returns assigned name when present', () => {
    expect(kittenDisplayName({ ...baseKitten, name: 'Luna' })).toBe('Luna')
  })

  it('returns placeholder_name when no assigned name', () => {
    expect(kittenDisplayName({ ...baseKitten, name: null })).toBe('Kitten 1')
  })

  it('returns "Unnamed" when both are null', () => {
    expect(kittenDisplayName({ ...baseKitten, name: null, placeholder_name: null })).toBe('Unnamed')
  })
})

// ─── KittenCard rendering ─────────────────────────────────────────────────────

describe('KittenCard', () => {
  it('shows placeholder name in italic style when no assigned name', () => {
    render(<KittenCard kitten={baseKitten} />)
    const nameEl = screen.getByTestId('kitten-name')
    expect(nameEl).toHaveTextContent('Kitten 1')
    expect(nameEl).toHaveClass('italic')
  })

  it('shows assigned name without italic style', () => {
    render(<KittenCard kitten={{ ...baseKitten, name: 'Sunny' }} />)
    const nameEl = screen.getByTestId('kitten-name')
    expect(nameEl).toHaveTextContent('Sunny')
    expect(nameEl).not.toHaveClass('italic')
  })

  it('renders color markings when present', () => {
    render(<KittenCard kitten={baseKitten} />)
    expect(screen.getByText('Orange tabby, white chest')).toBeInTheDocument()
  })

  it('does not render color row when color_markings is null', () => {
    render(<KittenCard kitten={{ ...baseKitten, color_markings: null }} />)
    expect(screen.queryByText('Orange tabby, white chest')).not.toBeInTheDocument()
  })

  it('renders female gender badge', () => {
    render(<KittenCard kitten={{ ...baseKitten, gender: 'female' }} />)
    const badge = screen.getByLabelText('Gender: female')
    expect(badge).toHaveTextContent('F')
    expect(badge).toHaveClass('bg-pink-100')
  })

  it('renders male gender badge', () => {
    render(<KittenCard kitten={{ ...baseKitten, gender: 'male' }} />)
    const badge = screen.getByLabelText('Gender: male')
    expect(badge).toHaveTextContent('M')
    expect(badge).toHaveClass('bg-blue-100')
  })

  it('renders unknown gender badge when gender is null', () => {
    render(<KittenCard kitten={{ ...baseKitten, gender: null }} />)
    const badge = screen.getByLabelText('Gender: unknown')
    expect(badge).toHaveTextContent('?')
    expect(badge).toHaveClass('bg-gray-100')
  })

  it('renders unknown gender badge when gender is "unknown"', () => {
    render(<KittenCard kitten={{ ...baseKitten, gender: 'unknown' }} />)
    const badge = screen.getByLabelText('Gender: unknown')
    expect(badge).toHaveTextContent('?')
  })

  it('renders optional action slot when provided', () => {
    render(<KittenCard kitten={baseKitten} action={<button>Log Feeding</button>} />)
    expect(screen.getByRole('button', { name: /log feeding/i })).toBeInTheDocument()
  })

  it('does not render action slot when not provided', () => {
    render(<KittenCard kitten={baseKitten} />)
    expect(screen.queryByRole('button', { name: /log feeding/i })).not.toBeInTheDocument()
  })

  it('has accessible aria-label with kitten name', () => {
    render(<KittenCard kitten={baseKitten} />)
    expect(screen.getByRole('generic', { name: 'Kitten: Kitten 1' })).toBeInTheDocument()
  })
})
