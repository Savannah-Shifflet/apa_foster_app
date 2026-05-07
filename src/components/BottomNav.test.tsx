import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import BottomNav from './BottomNav'

function renderNav(initialPath = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <BottomNav />
    </MemoryRouter>,
  )
}

describe('BottomNav', () => {
  it('renders all 4 navigation labels', () => {
    renderNav()
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('Kittens')).toBeInTheDocument()
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Reports')).toBeInTheDocument()
  })

  it('renders exactly 4 navigation links', () => {
    renderNav()
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(4)
  })

  it('each link points to the correct route', () => {
    renderNav()
    expect(screen.getByRole('link', { name: /dashboard/i })).toHaveAttribute('href', '/dashboard')
    expect(screen.getByRole('link', { name: /kittens/i })).toHaveAttribute('href', '/kittens')
    expect(screen.getByRole('link', { name: /timeline/i })).toHaveAttribute('href', '/timeline')
    expect(screen.getByRole('link', { name: /reports/i })).toHaveAttribute('href', '/reports')
  })

  it('has accessible aria-label on nav element', () => {
    renderNav()
    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument()
  })

  it('applies active styles to the current route link', () => {
    renderNav('/kittens')
    const kittensLink = screen.getByRole('link', { name: /kittens/i })
    expect(kittensLink.className).toContain('text-violet-600')
  })

  it('applies inactive styles to non-current route links', () => {
    renderNav('/kittens')
    const dashboardLink = screen.getByRole('link', { name: /dashboard/i })
    expect(dashboardLink.className).toContain('text-gray-500')
    expect(dashboardLink.className).not.toContain('text-violet-600')
  })
})
