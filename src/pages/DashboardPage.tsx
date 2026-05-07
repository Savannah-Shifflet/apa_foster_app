/**
 * Dashboard — Phase 1 stub.
 * Will show: active foster summary, kitten cards, weight alerts,
 * marketing materials banner. All wired in Phase 1.2+.
 */
export default function DashboardPage() {
  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">APA Foster Tracker</p>
      </header>

      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
        <p className="text-gray-500 text-sm">No active foster.</p>
        <p className="mt-1 text-gray-400 text-xs">
          Tap "New Foster" to get started.
        </p>
      </div>
    </div>
  )
}
