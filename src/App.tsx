import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import DashboardPage from './pages/DashboardPage'
import KittensPage from './pages/KittensPage'
import NewFosterPage from './pages/NewFosterPage'
import FosterDetailPage from './pages/FosterDetailPage'
import TimelinePage from './pages/TimelinePage'
import ReportsPage from './pages/ReportsPage'

export default function App() {
  return (
    <BrowserRouter>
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
            <Route path="/timeline" element={<TimelinePage />} />
            <Route path="/reports" element={<ReportsPage />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </BrowserRouter>
  )
}
