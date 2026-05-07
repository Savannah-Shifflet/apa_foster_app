import type { Kitten, KittenGender } from '../types/database'

// ─── Display helpers ──────────────────────────────────────────────────────────

const GENDER_LABEL: Record<KittenGender, string> = {
  female: 'F',
  male: 'M',
  unknown: '?',
}

const GENDER_CLASS: Record<KittenGender, string> = {
  female: 'bg-pink-100 text-pink-700',
  male: 'bg-blue-100 text-blue-700',
  unknown: 'bg-gray-100 text-gray-500',
}

export function kittenDisplayName(kitten: Kitten): string {
  return kitten.name ?? kitten.placeholder_name ?? 'Unnamed'
}

// ─── Component ────────────────────────────────────────────────────────────────

interface KittenCardProps {
  kitten: Kitten
  /** Optional action button rendered on the right (e.g. "Log Feeding" in Phase 2) */
  action?: React.ReactNode
}

/**
 * Compact kitten summary card.
 * Displays: display name, gender badge, color/markings.
 * Used on Dashboard, Kittens tab, and Foster Detail page.
 */
export default function KittenCard({ kitten, action }: KittenCardProps) {
  const displayName = kittenDisplayName(kitten)
  const isPlaceholder = !kitten.name
  const gender = (kitten.gender ?? 'unknown') as KittenGender

  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3"
      aria-label={`Kitten: ${displayName}`}
    >
      {/* Gender badge */}
      <span
        className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${GENDER_CLASS[gender]}`}
        aria-label={`Gender: ${gender}`}
      >
        {GENDER_LABEL[gender]}
      </span>

      {/* Name + color */}
      <div className="flex-1 min-w-0">
        <p
          className={`text-sm font-medium truncate ${isPlaceholder ? 'text-gray-400 italic' : 'text-gray-900'}`}
          data-testid="kitten-name"
        >
          {displayName}
        </p>
        {kitten.color_markings && (
          <p className="text-xs text-gray-500 truncate mt-0.5">{kitten.color_markings}</p>
        )}
      </div>

      {/* Optional action slot (Phase 2+) */}
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
