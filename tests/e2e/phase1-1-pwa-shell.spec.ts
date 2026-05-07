/**
 * Phase 1.1 — PWA Shell
 * Acceptance criteria from ROADMAP.md:
 *   [AC-1] App can be added to iPhone/Android home screen and opens full-screen
 *   [AC-2] App shell loads instantly on repeat visit (cached)
 *   [AC-3] Navigation works on mobile with thumb-friendly tap targets (min 44px)
 *
 * Note: AC-1 (add-to-home-screen) and AC-2 (service worker caching) cannot be
 * directly automated in Playwright — they are verified by the manifest structure
 * and PWA audit. AC-3 is fully automated below.
 */
import { test, expect } from '@playwright/test'

// ─── App Shell Basics ────────────────────────────────────────────────────────

test.describe('Phase 1.1 — App Shell', () => {
  test('app loads without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    await page.goto('/')
    await page.waitForLoadState('networkidle')

    expect(errors).toHaveLength(0)
  })

  test('redirects / to /dashboard', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('dashboard page heading is visible', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  })
})

// ─── Bottom Navigation — Structure ───────────────────────────────────────────

test.describe('Phase 1.1 — Bottom Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard')
  })

  test('renders all 4 nav tabs', async ({ page }) => {
    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /kittens/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /timeline/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /reports/i })).toBeVisible()
  })

  test('nav has accessible aria-label', async ({ page }) => {
    await expect(page.getByRole('navigation', { name: /main navigation/i })).toBeVisible()
  })

  // AC-3: Minimum 44×44px tap targets (WCAG 2.5.5)
  test('all nav items meet 44px minimum tap target [AC-3]', async ({ page }) => {
    const navLinks = page.locator('nav[aria-label="Main navigation"] a')
    const count = await navLinks.count()
    expect(count).toBe(4)

    for (let i = 0; i < count; i++) {
      const box = await navLinks.nth(i).boundingBox()
      expect(box, `Nav item ${i} should have a bounding box`).not.toBeNull()
      expect(box!.height, `Nav item ${i} height should be ≥ 44px`).toBeGreaterThanOrEqual(44)
      expect(box!.width, `Nav item ${i} width should be ≥ 44px`).toBeGreaterThanOrEqual(44)
    }
  })
})

// ─── Bottom Navigation — Routing ─────────────────────────────────────────────

test.describe('Phase 1.1 — Navigation routing', () => {
  test('navigates to /kittens', async ({ page }) => {
    await page.goto('/dashboard')
    await page.getByRole('link', { name: /kittens/i }).click()
    await expect(page).toHaveURL(/\/kittens/)
    await expect(page.getByRole('heading', { name: 'Kittens' })).toBeVisible()
  })

  test('navigates to /timeline', async ({ page }) => {
    await page.goto('/dashboard')
    await page.getByRole('link', { name: /timeline/i }).click()
    await expect(page).toHaveURL(/\/timeline/)
    await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible()
  })

  test('navigates to /reports', async ({ page }) => {
    await page.goto('/dashboard')
    await page.getByRole('link', { name: /reports/i }).click()
    await expect(page).toHaveURL(/\/reports/)
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  })

  test('navigates back to /dashboard', async ({ page }) => {
    await page.goto('/reports')
    await page.getByRole('link', { name: /dashboard/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('active nav item is visually distinct from inactive items', async ({ page }) => {
    await page.goto('/kittens')
    const kittensLink = page.getByRole('link', { name: /kittens/i })
    const dashboardLink = page.getByRole('link', { name: /dashboard/i })

    // Active link should have violet color class; inactive should not
    await expect(kittensLink).toHaveClass(/text-violet-600/)
    await expect(dashboardLink).not.toHaveClass(/text-violet-600/)
  })
})

// ─── PWA Manifest [AC-1] ─────────────────────────────────────────────────────

test.describe('Phase 1.1 — PWA Manifest [AC-1]', () => {
  test('manifest.webmanifest is accessible', async ({ page }) => {
    const response = await page.request.get('/manifest.webmanifest')
    expect(response.ok()).toBeTruthy()
    expect(response.headers()['content-type']).toMatch(/json/)
  })

  test('manifest has required PWA fields', async ({ page }) => {
    const response = await page.request.get('/manifest.webmanifest')
    const manifest = await response.json() as Record<string, unknown>

    expect(manifest['name']).toBeTruthy()
    expect(manifest['short_name']).toBeTruthy()
    expect(manifest['display']).toBe('standalone')
    expect(manifest['theme_color']).toBeTruthy()
    expect(manifest['start_url']).toBeTruthy()
    expect(Array.isArray(manifest['icons'])).toBe(true)
    expect((manifest['icons'] as unknown[]).length).toBeGreaterThan(0)
  })

  test('HTML has viewport meta with width=device-width', async ({ page }) => {
    await page.goto('/')
    const content = await page.locator('meta[name="viewport"]').getAttribute('content')
    expect(content).toContain('width=device-width')
  })

  test('HTML has theme-color meta tag', async ({ page }) => {
    await page.goto('/')
    const themeColor = await page.locator('meta[name="theme-color"]').getAttribute('content')
    expect(themeColor).toBeTruthy()
  })

  test('HTML links to manifest', async ({ page }) => {
    await page.goto('/')
    // vite-plugin-pwa injects a second manifest link in dev — use first() to handle both envs
    const href = await page.locator('link[rel="manifest"]').first().getAttribute('href')
    expect(href).toBeTruthy()
  })

  test('HTML has apple-mobile-web-app-capable meta (iOS PWA) [AC-1]', async ({ page }) => {
    await page.goto('/')
    const capable = await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute('content')
    expect(capable).toBe('yes')
  })
})

// ─── Regression: unknown routes ───────────────────────────────────────────────

test.describe('Phase 1.1 — Regression: routing edge cases', () => {
  test('unknown route falls back without crashing', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))

    // React Router will render nothing matched — no crash
    await page.goto('/does-not-exist')
    expect(errors).toHaveLength(0)
  })
})
