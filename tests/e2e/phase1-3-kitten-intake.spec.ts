/**
 * Phase 1.3 — Kitten Intake
 * Acceptance criteria:
 *   [AC-1] Foster parent can log birth date from detail page
 *   [AC-2] Each kitten gets an auto-generated placeholder name (Kitten 1, Kitten 2, …)
 *   [AC-3] Kitten form captures gender, color/markings, APA number (all optional except placeholder)
 *   [AC-4] "Save & Add Another" allows adding multiple kittens in sequence
 *   [AC-5] Kittens appear on Detail page, Dashboard, and Kittens tab after saving
 *   [AC-6] Error state is shown when save fails; form stays interactive
 *
 * All Supabase REST calls are intercepted via page.route() — no real DB needed.
 */
import { test, expect, type Page, type Route } from '@playwright/test'

// ─── Fixtures ────────────────────────────────────────────────────────────────

const FOSTERS_REST = '**/rest/v1/fosters**'
const KITTENS_REST = '**/rest/v1/kittens**'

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

const mockFosterWithBirth = {
  ...mockFoster,
  birth_date: '2025-05-01',
}

const mockKitten1 = {
  id: 'kitten-1',
  foster_id: 'test-foster-uuid',
  placeholder_name: 'Kitten 1',
  name: null,
  apa_number: null,
  gender: 'female',
  color_markings: 'Orange tabby',
  birth_date: '2025-05-01',
  status: 'active',
  notes: null,
  created_at: '2025-05-01T00:00:00Z',
}

const mockKitten2 = {
  ...mockKitten1,
  id: 'kitten-2',
  placeholder_name: 'Kitten 2',
  gender: 'male',
  color_markings: 'Black and white',
}

// ─── Mock helpers ─────────────────────────────────────────────────────────────

async function mockFostersRoute(
  page: Page,
  foster: object | null,
  {
    patchReturns = null as object | null,
  } = {},
) {
  await page.route(FOSTERS_REST, async (route: Route) => {
    const method = route.request().method()
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(foster ? [foster] : []),
      })
    } else if (method === 'PATCH') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(patchReturns ?? foster),
      })
    } else {
      await route.continue()
    }
  })
}

async function mockKittensRoute(
  page: Page,
  {
    existingKittens = [] as object[],
    createReturns = null as object | null,
    createSuccess = true,
  } = {},
) {
  await page.route(KITTENS_REST, async (route: Route) => {
    const method = route.request().method()
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(existingKittens),
      })
    } else if (method === 'POST') {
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
        body: JSON.stringify(createReturns ?? { ...mockKitten1, ...body }),
      })
    } else {
      await route.continue()
    }
  })
}

// ─── Tests: Foster Detail page ────────────────────────────────────────────────

test.describe('Phase 1.3 — Foster Detail page', () => {
  test('navigates to /foster/active via Dashboard "View Details" link', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/dashboard')

    await page.getByTestId('view-details-link').click()
    await expect(page).toHaveURL(/\/foster\/active/)
  })

  test('redirects to /dashboard if no active foster on detail page', async ({ page }) => {
    await mockFostersRoute(page, null)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('shows foster name on detail page', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page.getByTestId('detail-foster-name')).toHaveText('Luna')
  })

  test('shows "Log Birth" button when birth_date is not set [AC-1]', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page.getByTestId('log-birth-button')).toBeVisible()
  })

  test('shows "Add Kitten" button when birth_date is already set', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page.getByTestId('add-kitten-button')).toBeVisible()
  })

  test('shows empty kitten state with correct message when no birth date', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page.getByText(/tap "log birth"/i)).toBeVisible()
  })

  test('kitten list renders existing kittens [AC-5]', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { existingKittens: [mockKitten1] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('kitten-list')).toBeVisible()
    await expect(page.getByText('Kitten 1')).toBeVisible()
  })
})

// ─── Tests: Log Birth flow [AC-1] ─────────────────────────────────────────────

test.describe('Phase 1.3 — Log Birth flow [AC-1]', () => {
  test('tapping "Log Birth" shows birth date form', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await page.getByTestId('log-birth-button').click()
    await expect(page.getByText('Log Birth')).toBeVisible()
    await expect(page.getByLabel(/birth date/i)).toBeVisible()
  })

  test('birth date input defaults to today', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await page.getByTestId('log-birth-button').click()
    const today = new Date().toISOString().split('T')[0]
    await expect(page.getByLabel(/birth date/i)).toHaveValue(today)
  })

  test('confirming birth date transitions to Add Kitten form', async ({ page }) => {
    await mockFostersRoute(page, mockFoster, { patchReturns: mockFosterWithBirth })
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await page.getByTestId('log-birth-button').click()
    await page.getByRole('button', { name: /confirm birth date/i }).click()

    await expect(page.getByRole('heading', { name: /add kitten/i })).toBeVisible()
  })

  test('back button from birth date form returns to detail', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await page.getByTestId('log-birth-button').click()
    await page.getByRole('button', { name: /go back/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })
})

// ─── Tests: Add Kitten flow [AC-2, AC-3, AC-4] ───────────────────────────────

test.describe('Phase 1.3 — Add Kitten form [AC-2, AC-3, AC-4]', () => {
  async function goToAddKitten(page: Page) {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { createReturns: mockKitten1 })
    await page.goto('/foster/active')
    await page.getByTestId('add-kitten-button').click()
    await expect(page.getByRole('heading', { name: /add kitten/i })).toBeVisible()
  }

  test('shows placeholder name "Kitten 1" for first kitten [AC-2]', async ({ page }) => {
    await goToAddKitten(page)
    await expect(page.getByTestId('placeholder-name')).toHaveText('Kitten 1')
  })

  test('gender field is present [AC-3]', async ({ page }) => {
    await goToAddKitten(page)
    await expect(page.getByLabel(/gender/i)).toBeVisible()
  })

  test('color / markings field is present [AC-3]', async ({ page }) => {
    await goToAddKitten(page)
    await expect(page.getByLabel(/color \/ markings/i)).toBeVisible()
  })

  test('APA number field is present [AC-3]', async ({ page }) => {
    await goToAddKitten(page)
    await expect(page.getByLabel(/apa number/i)).toBeVisible()
  })

  test('"Save & Done" returns to detail view', async ({ page }) => {
    await goToAddKitten(page)
    await page.getByRole('button', { name: /save & done/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('"Save & Add Another" stays on form and shows success toast [AC-4]', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    // First save returns kitten-1, second GET returns [kitten-1]
    let saveCount = 0
    await page.route(KITTENS_REST, async (route) => {
      const method = route.request().method()
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(saveCount > 0 ? [mockKitten1] : []),
        })
      } else if (method === 'POST') {
        saveCount++
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(mockKitten1),
        })
      } else {
        await route.continue()
      }
    })

    await page.goto('/foster/active')
    await page.getByTestId('add-kitten-button').click()
    await page.getByRole('button', { name: /save & add another/i }).click()

    await expect(page.getByRole('status', { name: /kitten saved/i })).toBeVisible()
    // Placeholder bumps to Kitten 2
    await expect(page.getByTestId('placeholder-name')).toHaveText('Kitten 2')
  })

  test('all form fields are optional — can save with no data [AC-3]', async ({ page }) => {
    await goToAddKitten(page)
    // No field filling — straight save
    await page.getByRole('button', { name: /save & done/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('back button from add-kitten returns to detail', async ({ page }) => {
    await goToAddKitten(page)
    await page.getByRole('button', { name: /go back/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })
})

// ─── Tests: Error handling [AC-6] ────────────────────────────────────────────

test.describe('Phase 1.3 — Error handling [AC-6]', () => {
  test('shows error when kitten save fails', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { createSuccess: false })
    await page.goto('/foster/active')

    await page.getByTestId('add-kitten-button').click()
    await page.getByRole('button', { name: /save & done/i }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    // Should still be on add-kitten form
    await expect(page.getByRole('heading', { name: /add kitten/i })).toBeVisible()
  })

  test('save buttons re-enable after error [AC-6]', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { createSuccess: false })
    await page.goto('/foster/active')

    await page.getByTestId('add-kitten-button').click()
    await page.getByRole('button', { name: /save & done/i }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('button', { name: /save & done/i })).toBeEnabled()
    await expect(page.getByRole('button', { name: /save & add another/i })).toBeEnabled()
  })
})

// ─── Tests: Dashboard kitten summary [AC-5] ───────────────────────────────────

test.describe('Phase 1.3 — Dashboard shows kittens [AC-5]', () => {
  test('shows kitten cards on dashboard when kittens exist', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { existingKittens: [mockKitten1] })
    await page.goto('/dashboard')

    await expect(page.getByTestId('dashboard-kitten-list')).toBeVisible()
    await expect(page.getByText('Kitten 1')).toBeVisible()
  })

  test('shows empty kitten state when no kittens', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/dashboard')

    await expect(page.getByTestId('dashboard-kitten-list')).not.toBeVisible()
  })

  test('"View Details" link on dashboard navigates to /foster/active', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/dashboard')

    await page.getByTestId('view-details-link').click()
    await expect(page).toHaveURL(/\/foster\/active/)
  })
})

// ─── Tests: Kittens tab [AC-5] ────────────────────────────────────────────────

test.describe('Phase 1.3 — Kittens tab [AC-5]', () => {
  test('shows kittens on Kittens tab when foster has kittens', async ({ page }) => {
    await mockFostersRoute(page, mockFosterWithBirth)
    await mockKittensRoute(page, { existingKittens: [mockKitten1, mockKitten2] })
    await page.goto('/kittens')

    await expect(page.getByTestId('kittens-page-list')).toBeVisible()
    await expect(page.getByText('Kitten 1')).toBeVisible()
    await expect(page.getByText('Kitten 2')).toBeVisible()
  })

  test('shows waiting-for-birth message when no birth date', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/kittens')

    await expect(page.getByText(/waiting for birth/i)).toBeVisible()
  })

  test('shows no-active-foster state when no foster', async ({ page }) => {
    await mockFostersRoute(page, null)
    await page.goto('/kittens')

    await expect(page.getByText(/no active foster/i)).toBeVisible()
  })
})

// ─── Tests: Regression (Phase 1.2 still works) ───────────────────────────────

test.describe('Phase 1.3 — Regression: Phase 1.2 flows unaffected', () => {
  test('new foster flow still navigates to /dashboard after submission', async ({ page }) => {
    const mockNewFoster = { ...mockFoster, id: 'new-uuid', name: 'Bella' }
    await page.route('**/rest/v1/fosters**', async (route) => {
      const method = route.request().method()
      if (method === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      } else if (method === 'POST') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(mockNewFoster) })
      } else {
        await route.continue()
      }
    })

    await page.goto('/foster/new')
    await page.locator('label[for="type-pregnant-cat"]').click()
    await page.getByLabel(/^name/i).fill('Bella')
    await page.getByRole('button', { name: /save foster/i }).click()

    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('bottom nav shows all 4 tabs on foster detail page', async ({ page }) => {
    await mockFostersRoute(page, mockFoster)
    await mockKittensRoute(page)
    await page.goto('/foster/active')

    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /kittens/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /timeline/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /reports/i })).toBeVisible()
  })
})
