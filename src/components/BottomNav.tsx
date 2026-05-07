import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Cat, CalendarDays, FileText } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/kittens', label: 'Kittens', icon: Cat },
  { to: '/timeline', label: 'Timeline', icon: CalendarDays },
  { to: '/reports', label: 'Reports', icon: FileText },
] as const

/**
 * Fixed bottom navigation bar.
 * - 44px minimum tap target on every item (WCAG 2.5.5)
 * - Respects safe-area-inset-bottom for notched devices
 * - Active state uses violet accent to match theme color
 */
export default function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="flex items-stretch h-16">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className={({ isActive }) =>
              [
                'flex flex-1 flex-col items-center justify-center gap-0.5',
                'min-h-[44px] min-w-[44px]', // Minimum tap target
                'text-xs font-medium transition-colors duration-150',
                isActive
                  ? 'text-violet-600'
                  : 'text-gray-500 active:text-gray-900',
              ].join(' ')
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={22}
                  strokeWidth={isActive ? 2.5 : 1.75}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
