import { AlertTriangle, X } from 'lucide-react'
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
  /** Optional action button rendered on the right (e.g. "Log Feeding"). */
  action?: React.ReactNode
  /** When provided, the name/badge area becomes a tap target for this action. */
  onCardClick?: () => void
  /** Show the weight-alert banner ("No weight gain in 24h"). */
  hasWeightAlert?: boolean
  /** Called when the user taps the dismiss button on the alert banner. */
  onDismissAlert?: () => void
  /** Hours of weight stagnation — drives alert tier (24h vs 48h). */
  stagnationHours?: number | null
}

/**
 * Compact kitten summary card.
 * Displays: display name, gender badge, color/markings, and (optionally)
 * a dismissible weight-alert banner.
 *
 * When `onCardClick` is provided, the badge+name area renders as a <button>
 * and the `action` slot sits as a sibling — never nested inside another button.
 */
export default function KittenCard({
  kitten,
  action,
  onCardClick,
  hasWeightAlert = false,
  onDismissAlert,
  stagnationHours,
}: KittenCardProps) {
  const displayName = kittenDisplayName(kitten)
  const isPlaceholder = !kitten.name
  const gender = (kitten.gender ?? 'unknown') as KittenGender

  const badgeAndName = (
    <>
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
    </>
  )

  return (
    <div
      className="rounded-xl border border-gray-200 bg-white px-4 py-3"
      aria-label={`Kitten: ${displayName}`}
    >
      {/* Main row: badge+name (clickable area) + action slot */}
      <div className="flex items-center gap-3">
        {onCardClick ? (
          // Clickable area is a proper <button> — action slot is a sibling, never nested
          <button
            type="button"
            onClick={onCardClick}
            className="flex-1 min-w-0 flex items-center gap-3 text-left"
          >
            {badgeAndName}
          </button>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-3">
            {badgeAndName}
          </div>
        )}

        {/* Optional action slot (Phase 2+) */}
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {/* Weight alert banner */}
      {hasWeightAlert && (
        <div
          className={[
            'mt-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5',
            (stagnationHours ?? 0) >= 48
              ? 'bg-red-50 border-red-200'
              : 'bg-amber-50 border-amber-200',
          ].join(' ')}
          data-testid="weight-alert-banner"
          role="alert"
        >
          <div className="flex-1 min-w-0">
            <span
              className={[
                'flex items-center gap-1.5 text-xs font-medium',
                (stagnationHours ?? 0) >= 48 ? 'text-red-800' : 'text-amber-800',
              ].join(' ')}
            >
              <AlertTriangle size={12} aria-hidden="true" />
              {(stagnationHours ?? 0) >= 48
                ? 'No gain 48h — fill out Medical Request Form'
                : 'No weight gain in 24h — consider force feeding'}
            </span>
          </div>
          {onDismissAlert && (
            <button
              type="button"
              onClick={onDismissAlert}
              aria-label="Dismiss weight alert"
              className={[
                'shrink-0 rounded p-0.5 active:bg-opacity-20',
                (stagnationHours ?? 0) >= 48
                  ? 'text-red-600 hover:bg-red-100 active:bg-red-200'
                  : 'text-amber-600 hover:bg-amber-100 active:bg-amber-200',
              ].join(' ')}
            >
              <X size={12} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
