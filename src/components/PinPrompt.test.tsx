import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import PinPrompt from './PinPrompt'

vi.mock('../lib/settings', () => ({
  verifyPin: vi.fn(),
}))

import { verifyPin } from '../lib/settings'

afterEach(() => vi.clearAllMocks())

function renderPrompt(onUnlock = vi.fn()) {
  return render(<PinPrompt onUnlock={onUnlock} />)
}

describe('PinPrompt — rendering', () => {
  it('renders the prompt overlay', () => {
    renderPrompt()
    expect(screen.getByTestId('pin-prompt')).toBeInTheDocument()
  })

  it('shows the "Enter PIN" heading', () => {
    renderPrompt()
    expect(screen.getByRole('heading', { name: /enter pin/i })).toBeInTheDocument()
  })

  it('submit button is disabled initially (no digits entered)', () => {
    renderPrompt()
    expect(screen.getByTestId('pin-submit')).toBeDisabled()
  })

  it('submit button is disabled when fewer than 4 digits entered', async () => {
    const user = userEvent.setup()
    renderPrompt()
    await user.type(screen.getByTestId('pin-input'), '123')
    expect(screen.getByTestId('pin-submit')).toBeDisabled()
  })

  it('submit button is enabled when 4 digits are entered', async () => {
    const user = userEvent.setup()
    renderPrompt()
    await user.type(screen.getByTestId('pin-input'), '1234')
    expect(screen.getByTestId('pin-submit')).toBeEnabled()
  })
})

describe('PinPrompt — correct PIN', () => {
  it('calls onUnlock when the correct PIN is entered', async () => {
    vi.mocked(verifyPin).mockReturnValue(true)
    const onUnlock = vi.fn()
    const user = userEvent.setup()
    renderPrompt(onUnlock)

    await user.type(screen.getByTestId('pin-input'), '1234')
    await user.click(screen.getByTestId('pin-submit'))

    expect(onUnlock).toHaveBeenCalledOnce()
  })
})

describe('PinPrompt — incorrect PIN', () => {
  it('shows error message on wrong PIN', async () => {
    vi.mocked(verifyPin).mockReturnValue(false)
    const user = userEvent.setup()
    renderPrompt()

    await user.type(screen.getByTestId('pin-input'), '0000')
    await user.click(screen.getByTestId('pin-submit'))

    expect(screen.getByTestId('pin-error')).toHaveTextContent(/incorrect/i)
  })

  it('does not call onUnlock on wrong PIN', async () => {
    vi.mocked(verifyPin).mockReturnValue(false)
    const onUnlock = vi.fn()
    const user = userEvent.setup()
    renderPrompt(onUnlock)

    await user.type(screen.getByTestId('pin-input'), '0000')
    await user.click(screen.getByTestId('pin-submit'))

    expect(onUnlock).not.toHaveBeenCalled()
  })

  it('clears the input and error when user starts retyping', async () => {
    vi.mocked(verifyPin).mockReturnValue(false)
    const user = userEvent.setup()
    renderPrompt()

    await user.type(screen.getByTestId('pin-input'), '0000')
    await user.click(screen.getByTestId('pin-submit'))
    expect(screen.getByTestId('pin-error')).toBeInTheDocument()

    await user.type(screen.getByTestId('pin-input'), '1')
    expect(screen.queryByTestId('pin-error')).not.toBeInTheDocument()
  })
})
