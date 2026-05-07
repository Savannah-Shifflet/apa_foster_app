/**
 * Timeline — Phase 1 stub.
 * Will show: auto-calculated medical milestones, APA clinic links,
 * mark-as-complete actions. Fully implemented in Phase 4.
 */
export default function TimelinePage() {
  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Timeline</h1>
      </header>

      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
        <p className="text-gray-500 text-sm">No milestones yet.</p>
        <p className="mt-1 text-gray-400 text-xs">
          Milestones auto-calculate once a birth date is set.
        </p>
      </div>
    </div>
  )
}
