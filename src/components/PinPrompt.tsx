import { useState } from 'react'
import { verifyPin } from '../lib/settings'

interface PinPromptProps {
  onUnlock: () => void
}

export default function PinPrompt({ onUnlock }: PinPromptProps) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (verifyPin(pin)) {
      onUnlock()
    } else {
      setError(true)
      setPin('')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/90 p-6"
      data-testid="pin-prompt"
    >
      <div className="w-full max-w-xs rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-gray-900 text-center mb-1">Enter PIN</h2>
        <p className="text-sm text-gray-500 text-center mb-5">
          Enter your 4-digit PIN to unlock
        </p>

        <form onSubmit={handleSubmit}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              setError(false)
            }}
            placeholder="••••"
            autoFocus
            data-testid="pin-input"
            className={[
              'w-full rounded-lg border px-4 py-3 text-center text-2xl tracking-widest',
              'focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent',
              error ? 'border-red-400 bg-red-50' : 'border-gray-300',
            ].join(' ')}
          />
          {error && (
            <p
              role="alert"
              className="mt-2 text-center text-xs text-red-600"
              data-testid="pin-error"
            >
              Incorrect PIN. Try again.
            </p>
          )}
          <button
            type="submit"
            disabled={pin.length < 4}
            data-testid="pin-submit"
            className="mt-4 w-full rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white disabled:opacity-40 active:bg-violet-700"
          >
            Unlock
          </button>
        </form>
      </div>
    </div>
  )
}
