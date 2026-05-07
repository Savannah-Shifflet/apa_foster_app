/**
 * Reports — Phase 1 stub.
 * Will show: Friday weight report generator, kitten summary email,
 * marketing materials reminder. Fully implemented in Phase 5.
 */
export default function ReportsPage() {
  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
      </header>

      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
        <p className="text-gray-500 text-sm">No reports available yet.</p>
        <p className="mt-1 text-gray-400 text-xs">
          Reports generate once kittens have weight entries.
        </p>
      </div>
    </div>
  )
}
