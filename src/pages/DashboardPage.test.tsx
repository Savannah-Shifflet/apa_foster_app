import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import DashboardPage from './DashboardPage'

describe('DashboardPage', () => {
  it('renders the page heading', () => {
    render(<DashboardPage />)
    expect(screen.getByRole('heading', { name: /dashboard/i })).toBeInTheDocument()
  })

  it('shows empty state when no active foster', () => {
    render(<DashboardPage />)
    expect(screen.getByText(/no active foster/i)).toBeInTheDocument()
  })
})
