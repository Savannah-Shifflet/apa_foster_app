/**
 * Kittens — Phase 1 stub.
 * Will show: per-kitten cards with weight/feeding log action.
 * Fully implemented in Phase 1.3 (Kitten Intake) and Phase 2 (Tracking).
 */
export default function KittensPage() {
  return (
    <div className="p-4 pt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Kittens</h1>
      </header>

      <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
        <p className="text-gray-500 text-sm">No kittens yet.</p>
        <p className="mt-1 text-gray-400 text-xs">
          Log a birth from the Dashboard to add kittens.
        </p>
      </div>
    </div>
  )
}
