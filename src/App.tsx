import { useState, useEffect, useRef } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import PinPrompt from './components/PinPrompt'
import DashboardPage from './pages/DashboardPage'
import KittensPage from './pages/KittensPage'
import KittenDetailPage from './pages/KittenDetailPage'
import NewFosterPage from './pages/NewFosterPage'
import FosterDetailPage from './pages/FosterDetailPage'
import TimelinePage from './pages/TimelinePage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'
import { isPinEnabled } from './lib/settings'
import { startReminderScheduler } from './lib/reminderScheduler'

/** Lock the app after this many milliseconds in the background. */
const LOCK_AFTER_MS = 5 * 60 * 1000

export default function App() {
  const [locked, setLocked] = useState(() => isPinEnabled())
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const stopScheduler = startReminderScheduler()
    return stopScheduler
  }, [])

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
      } else if (document.visibilityState === 'visible') {
        if (
          isPinEnabled() &&
          hiddenAt.current !== null &&
          Date.now() - hiddenAt.current >= LOCK_AFTER_MS
        ) {
          setLocked(true)
        }
        hiddenAt.current = null
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  return (
    <BrowserRouter>
      {locked && <PinPrompt onUnlock={() => setLocked(false)} />}
      {/*
        Layout:
        - main fills the viewport, padding-bottom accounts for the fixed BottomNav
          plus the safe-area-inset-bottom (notched devices)
        - BottomNav is fixed to the bottom and sits above the safe area
      */}
      <div className="flex flex-col min-h-screen bg-gray-50">
        <main
          className="flex-1 overflow-y-auto"
          style={{
            paddingBottom: 'calc(4rem + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/foster/new" element={<NewFosterPage />} />
            <Route path="/foster/active" element={<FosterDetailPage />} />
            <Route path="/kittens" element={<KittensPage />} />
            <Route path="/kittens/:id" element={<KittenDetailPage />} />
            <Route path="/timeline" element={<TimelinePage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </BrowserRouter>
  )
}
