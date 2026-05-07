/**
 * Phase 1.2 — New Foster Flow
 * Acceptance criteria from ROADMAP.md:
 *   [AC-1] Foster can create a new foster record in under 60 seconds on mobile
 *   [AC-2] APA number field is present and saved
 *   [AC-3] Birth date is optional — foster can save record without it
 *   [AC-4] Foster type selection gates what tracking flows appear
 *   [AC-5] Only one active foster at a time (creation blocked if one exists)
 *
 * All Supabase REST calls are intercepted via page.route() — no real DB needed.
 */
import { test, expect, type Page, type Route } from '@playwright/test'

// ─── Shared mocks ────────────────────────────────────────────────────────────

const SUPABASE_REST = '**/rest/v1/fosters**'
const KITTENS_REST = '**/rest/v1/kittens**'

/** Return an empty kittens array for any GET — used by tests that visit /dashboard. */
async function mockKittensEmpty(page: Page) {
  await page.route(KITTENS_REST, async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  })
}

const mockFoster = {
  id: 'test-foster-uuid',
  type: 'pregnant_cat',
  name: 'Luna',
  breed: 'Domestic shorthair',
  apa_number: 'APA-12345',
  age_estimate: '~1 year',
  gender: 'female',
  intake_date: '2025-05-06',
  birth_date: null,
  litter_letter: null,
  litter_number: null,
  status: 'active',
  notes: null,
  created_at: '2025-05-06T10:00:00Z',
}

/** Intercept all Supabase REST calls to the fosters table. */
async function mockSupabase(
  page: Page,
  {
    activeFoster = null,
    createSuccess = true,
    archiveSuccess = true,
  }: {
    activeFoster?: object | null
    createSuccess?: boolean
    archiveSuccess?: boolean
  } = {},
) {
  await page.route(SUPABASE_REST, async (route: Route) => {
    const method = route.request().method()
    const url = route.request().url()

    if (method === 'GET') {
      // getActiveFoster — returns array (empty or with one item)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(activeFoster ? [activeFoster] : []),
      })
      return
    }

    if (method === 'POST') {
      // createFoster
      if (!createSuccess) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Internal server error', code: '500' }),
        })
        return
      }
      const body = route.request().postDataJSON() as object
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ...mockFoster, ...body }),
      })
      return
    }

    if (method === 'PATCH') {
      // archiveFoster
      if (!archiveSuccess) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Archive failed', code: '500' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ ...activeFoster, status: 'archived' }]),
      })
      return
    }

    // Fallback: pass through (shouldn't happen in tests)
    await route.continue()
  })
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function fillAndSubmitForm(page: Page, overrides: Record<string, string> = {}) {
  const fields = {
    type: 'pregnant_cat',
    name: 'Luna',
    apa_number: 'APA-12345',
    ...overrides,
  }

  // Click the visible label card (not the sr-only radio input) — matches real user tap
  if (fields.type === 'pregnant_cat') {
    await page.locator('label[for="type-pregnant-cat"]').click()
  } else {
    await page.locator('label[for="type-bottle-baby"]').click()
  }

  // Fill name
  await page.getByLabel(/^name/i).fill(fields.name)

  // APA number
  if (fields.apa_number) {
    await page.getByLabel(/apa number/i).fill(fields.apa_number)
  }

  if (fields.birth_date) {
    await page.getByLabel(/birth date/i).fill(fields.birth_date)
  }

  await page.getByRole('button', { name: /save foster/i }).click()
}

// ─── Tests: Navigation to New Foster ─────────────────────────────────────────

test.describe('Phase 1.2 — Getting to the New Foster form', () => {
  test('Dashboard shows "New Foster" button when no active foster', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/dashboard')

    await expect(page.getByRole('button', { name: /new foster/i })).toBeVisible()
  })

  test('"New Foster" button navigates to /foster/new', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/dashboard')

    await page.getByRole('button', { name: /new foster/i }).click()
    await expect(page).toHaveURL(/\/foster\/new/)
  })

  test('direct navigation to /foster/new works', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')

    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()
  })
})

// ─── Tests: Form Fields ───────────────────────────────────────────────────────

test.describe('Phase 1.2 — Form fields', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()
  })

  test('renders both foster type options', async ({ page }) => {
    await expect(page.getByLabel(/pregnant cat/i)).toBeVisible()
    await expect(page.getByLabel(/bottle baby/i)).toBeVisible()
  })

  test('APA number field is present [AC-2]', async ({ page }) => {
    await expect(page.getByLabel(/apa number/i)).toBeVisible()
  })

  test('birth date field is present and optional [AC-3]', async ({ page }) => {
    await expect(page.getByLabel(/birth date/i)).toBeVisible()
    // No required asterisk on the label — it's optional
    const label = page.locator('label', { hasText: /birth date/i })
    await expect(label).not.toContainText('*')
  })

  test('intake date defaults to today', async ({ page }) => {
    const today = new Date().toISOString().split('T')[0]
    await expect(page.getByLabel(/intake date/i)).toHaveValue(today)
  })

  test('selecting Pregnant Cat type highlights that card', async ({ page }) => {
    // Click the card label (visible tap target), not the sr-only radio input
    await page.locator('label[for="type-pregnant-cat"]').click()
    await expect(page.locator('label[for="type-pregnant-cat"]')).toHaveClass(/border-violet-500/)
  })

  test('selecting Bottle Baby type highlights that card [AC-4]', async ({ page }) => {
    await page.locator('label[for="type-bottle-baby"]').click()
    await expect(page.locator('label[for="type-bottle-baby"]')).toHaveClass(/border-violet-500/)
  })
})

// ─── Tests: Validation ────────────────────────────────────────────────────────

test.describe('Phase 1.2 — Validation', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()
  })

  test('shows type error when submitting without selecting a type', async ({ page }) => {
    await page.getByRole('button', { name: /save foster/i }).click()
    await expect(page.getByText(/select a foster type/i)).toBeVisible()
  })

  test('shows name-required error when name is empty', async ({ page }) => {
    await page.locator('label[for="type-pregnant-cat"]').click()
    await page.getByRole('button', { name: /save foster/i }).click()
    await expect(page.getByText(/name is required/i)).toBeVisible()
  })

  test('clears error when user corrects the field', async ({ page }) => {
    await page.getByRole('button', { name: /save foster/i }).click()
    await expect(page.getByText(/name is required/i)).toBeVisible()

    await page.getByLabel(/^name/i).fill('Luna')
    await expect(page.getByText(/name is required/i)).not.toBeVisible()
  })
})

// ─── Tests: Successful Submission ─────────────────────────────────────────────

test.describe('Phase 1.2 — Successful submission', () => {
  test('can submit form without birth date [AC-3]', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    await fillAndSubmitForm(page, { birth_date: '' })

    // Should navigate to dashboard (no birth_date error shown)
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('can submit with birth date filled in', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    await fillAndSubmitForm(page, { birth_date: '2025-05-01' })

    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('submitting redirects to /dashboard [AC-1]', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    const start = Date.now()
    await fillAndSubmitForm(page)
    await expect(page).toHaveURL(/\/dashboard/)

    // Form completion should be fast (well under 60s for automated flow)
    expect(Date.now() - start).toBeLessThan(10_000)
  })

  test('created foster appears on dashboard', async ({ page }) => {
    // After creation, dashboard fetches active foster and shows it
    await mockSupabase(page, { activeFoster: null })
    await mockKittensEmpty(page)
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    // After submission, re-mock GET to return the created foster
    await page.route(SUPABASE_REST, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(mockFoster),
        })
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([mockFoster]),
        })
      }
    })

    await fillAndSubmitForm(page)
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByTestId('active-foster-name')).toHaveText('Luna')
  })
})

// ─── Tests: One Active Foster Constraint [AC-5] ──────────────────────────────

test.describe('Phase 1.2 — One active foster at a time [AC-5]', () => {
  test('shows archive prompt when active foster exists', async ({ page }) => {
    await mockSupabase(page, { activeFoster: mockFoster })
    await page.goto('/foster/new')

    const warningCard = page.getByRole('status', { name: /active foster warning/i })
    await expect(warningCard).toBeVisible()
    // Foster name appears inside the warning card (name appears in multiple places on the page,
    // so scope the check to the card to avoid strict-mode violations)
    await expect(warningCard).toContainText('Luna')
  })

  test('archive-and-continue button archives current foster and shows form', async ({
    page,
  }) => {
    await mockSupabase(page, { activeFoster: mockFoster, archiveSuccess: true })
    await page.goto('/foster/new')

    await expect(page.getByRole('button', { name: /archive luna/i })).toBeVisible()
    await page.getByRole('button', { name: /archive luna/i }).click()

    // After archiving, the form should appear
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()
  })

  test('cancel button goes back to /dashboard', async ({ page }) => {
    await mockSupabase(page, { activeFoster: mockFoster })
    await mockKittensEmpty(page)
    await page.goto('/foster/new')

    await expect(page.getByRole('button', { name: /cancel/i })).toBeVisible()
    await page.getByRole('button', { name: /cancel/i }).click()

    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('dashboard does NOT show "New Foster" button when active foster exists', async ({
    page,
  }) => {
    await mockSupabase(page, { activeFoster: mockFoster })
    await mockKittensEmpty(page)
    await page.goto('/dashboard')

    // The active foster card should show instead
    await expect(page.getByTestId('active-foster-name')).toBeVisible()
    await expect(page.getByRole('button', { name: /new foster/i })).not.toBeVisible()
  })
})

// ─── Tests: Error Handling ────────────────────────────────────────────────────

test.describe('Phase 1.2 — Error handling', () => {
  test('shows error message when save fails', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null, createSuccess: false })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    await fillAndSubmitForm(page)

    await expect(page.getByRole('alert')).toBeVisible()
    // Should still be on the form (not navigated away)
    await expect(page).toHaveURL(/\/foster\/new/)
  })

  test('form stays interactive after a failed save', async ({ page }) => {
    await mockSupabase(page, { activeFoster: null, createSuccess: false })
    await page.goto('/foster/new')
    await expect(page.getByRole('form', { name: /new foster form/i })).toBeVisible()

    await fillAndSubmitForm(page)

    // Save button should be re-enabled after error
    await expect(page.getByRole('button', { name: /save foster/i })).toBeEnabled()
  })
})

// ─── Tests: Regression (Phase 1.1 still works) ───────────────────────────────

test.describe('Phase 1.2 — Regression: Phase 1.1 navigation still works', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page, { activeFoster: null })
  })

  test('bottom nav still shows all 4 tabs on New Foster page', async ({ page }) => {
    await page.goto('/foster/new')

    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /kittens/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /timeline/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /reports/i })).toBeVisible()
  })

  test('dashboard still loads correctly after creating a foster', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible()
  })
})
