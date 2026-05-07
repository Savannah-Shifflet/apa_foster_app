/**
 * Phase 1.4 — Litter Letter Assignment
 * Acceptance criteria:
 *   [AC-1] Litter letter assignment is accessible but not required immediately
 *   [AC-2] Once letter assigned, kitten name field enforces first letter matches (client-side validation)
 *   [AC-3] Litter letter + number visible on dashboard header for active foster
 *
 * All Supabase REST calls are intercepted via page.route() — no real DB needed.
 */
import { test, expect, type Page, type Route } from '@playwright/test'

// ─── Fixtures ────────────────────────────────────────────────────────────────

const FOSTERS_REST = '**/rest/v1/fosters**'
const KITTENS_REST = '**/rest/v1/kittens**'

const baseFoster = {
  id: 'test-foster-uuid',
  type: 'pregnant_cat',
  name: 'Luna',
  breed: 'Domestic shorthair',
  apa_number: 'APA-12345',
  age_estimate: '~1 year',
  gender: 'female',
  intake_date: '2025-05-06',
  birth_date: '2025-05-01',
  litter_letter: null,
  litter_number: null,
  status: 'active',
  notes: null,
  created_at: '2025-05-06T10:00:00Z',
}

const fosterWithLetter = {
  ...baseFoster,
  litter_letter: 'B',
  litter_number: 'B-24',
}

const mockKitten = {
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

const namedKitten = { ...mockKitten, name: 'Biscuit' }

// ─── Route helpers ────────────────────────────────────────────────────────────

async function setupRoutes(
  page: Page,
  {
    foster = baseFoster as object,
    kittens = [] as object[],
    patchFosterReturns = fosterWithLetter as object,
    patchKittenReturns = namedKitten as object,
    patchFosterSuccess = true,
    patchKittenSuccess = true,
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
      if (!patchFosterSuccess) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'DB error', code: '500' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(patchFosterReturns),
      })
    } else {
      await route.continue()
    }
  })

  await page.route(KITTENS_REST, async (route: Route) => {
    const method = route.request().method()
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(kittens),
      })
    } else if (method === 'PATCH') {
      if (!patchKittenSuccess) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Name save failed', code: '500' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(patchKittenReturns),
      })
    } else {
      await route.continue()
    }
  })
}

// ─── Tests: Assign Litter Letter button [AC-1] ───────────────────────────────

test.describe('Phase 1.4 — Assign Litter Letter button [AC-1]', () => {
  test('shows "Assign Litter Letter" button when birth_date set and no litter_letter', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await expect(page.getByTestId('assign-letter-button')).toBeVisible()
  })

  test('"Assign Litter Letter" is accessible alongside other actions [AC-1]', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    // Both add-kitten and assign-letter are accessible
    await expect(page.getByTestId('add-kitten-button')).toBeVisible()
    await expect(page.getByTestId('assign-letter-button')).toBeVisible()
  })

  test('does NOT show "Assign Litter Letter" when litter_letter already set', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter })
    await page.goto('/foster/active')

    await expect(page.getByTestId('assign-letter-button')).not.toBeVisible()
  })

  test('does NOT show "Assign Litter Letter" when birth_date is not set', async ({ page }) => {
    await setupRoutes(page, { foster: { ...baseFoster, birth_date: null } })
    await page.goto('/foster/active')

    await expect(page.getByTestId('assign-letter-button')).not.toBeVisible()
  })
})

// ─── Tests: Assign Litter Letter form ────────────────────────────────────────

test.describe('Phase 1.4 — Assign Litter Letter form', () => {
  test('tapping button shows the form with letter and number inputs', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await expect(page.getByRole('form', { name: /assign litter letter form/i })).toBeVisible()
    await expect(page.getByTestId('litter-letter-input')).toBeVisible()
    await expect(page.getByTestId('litter-number-input')).toBeVisible()
  })

  test('shows validation error when letter input is empty', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByRole('button', { name: /assign letter/i }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('alert')).toContainText(/single letter/i)
  })

  test('shows validation error for non-letter character (digit)', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByTestId('litter-letter-input').fill('5')
    await page.getByRole('button', { name: /assign letter/i }).click()

    await expect(page.getByRole('alert')).toContainText(/single letter/i)
  })

  test('letter input is uppercased automatically', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByTestId('litter-letter-input').fill('b')

    await expect(page.getByTestId('litter-letter-input')).toHaveValue('B')
  })

  test('successful assignment with no kittens returns to detail', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster, kittens: [] })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByTestId('litter-letter-input').fill('B')
    await page.getByTestId('litter-number-input').fill('B-24')
    await page.getByRole('button', { name: /assign letter/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('successful assignment with kittens goes to name-kittens step', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster, kittens: [mockKitten] })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByTestId('litter-letter-input').fill('B')
    await page.getByRole('button', { name: /assign letter/i }).click()

    await expect(page.getByRole('form', { name: /name kittens form/i })).toBeVisible()
  })

  test('shows error when server returns failure', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster, patchFosterSuccess: false })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByTestId('litter-letter-input').fill('B')
    await page.getByRole('button', { name: /assign letter/i }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    // Stays on form
    await expect(page.getByRole('form', { name: /assign litter letter form/i })).toBeVisible()
  })

  test('back button returns to detail without saving', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await page.getByTestId('assign-letter-button').click()
    await page.getByRole('button', { name: /go back/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
    await expect(page.getByTestId('assign-letter-button')).toBeVisible()
  })
})

// ─── Tests: Name Kittens [AC-2] ──────────────────────────────────────────────

test.describe('Phase 1.4 — Name Kittens [AC-2]', () => {
  async function goToNameKittens(page: Page) {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [mockKitten] })
    await page.goto('/foster/active')
    await page.getByTestId('name-kittens-button').click()
    await expect(page.getByRole('form', { name: /name kittens form/i })).toBeVisible()
  }

  test('shows "Name Kittens" button when litter_letter set and kittens unnamed', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [mockKitten] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('name-kittens-button')).toBeVisible()
  })

  test('"Name Kittens" button shows unnamed count', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [mockKitten] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('name-kittens-button')).toContainText('1 unnamed')
  })

  test('does NOT show "Name Kittens" button when all kittens are named', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [namedKitten] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('name-kittens-button')).not.toBeVisible()
  })

  test('name kittens form shows input per kitten', async ({ page }) => {
    await goToNameKittens(page)
    await expect(page.getByTestId(`kitten-name-input-${mockKitten.id}`)).toBeVisible()
  })

  test('name form shows correct letter requirement in heading [AC-2]', async ({ page }) => {
    await goToNameKittens(page)
    await expect(page.getByText(/"B"/i)).toBeVisible()
  })

  test('shows validation error when name does not start with litter letter [AC-2]', async ({ page }) => {
    await goToNameKittens(page)

    await page.getByTestId(`kitten-name-input-${mockKitten.id}`).fill('Snowball')
    await page.getByRole('button', { name: /save names/i }).click()

    await expect(page.getByRole('alert')).toContainText(/must start with "B"/i)
    // Stays on form
    await expect(page.getByRole('form', { name: /name kittens form/i })).toBeVisible()
  })

  test('does not validate empty name fields (blank = name later) [AC-2]', async ({ page }) => {
    await goToNameKittens(page)

    // Leave field blank and save — should succeed (go back to detail)
    await page.getByRole('button', { name: /save names/i }).click()
    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('accepts valid name starting with litter letter [AC-2]', async ({ page }) => {
    await goToNameKittens(page)

    await page.getByTestId(`kitten-name-input-${mockKitten.id}`).fill('Biscuit')
    await page.getByRole('button', { name: /save names/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('accepts lowercase name with matching first letter [AC-2]', async ({ page }) => {
    await goToNameKittens(page)

    await page.getByTestId(`kitten-name-input-${mockKitten.id}`).fill('biscuit')
    await page.getByRole('button', { name: /save names/i }).click()

    // Case-insensitive — 'b' matches litter letter 'B'
    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })

  test('"Skip for Now" returns to detail without saving', async ({ page }) => {
    await goToNameKittens(page)

    await page.getByRole('button', { name: /skip for now/i }).click()
    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
    // Name Kittens button still shows (kittens still unnamed)
    await expect(page.getByTestId('name-kittens-button')).toBeVisible()
  })

  test('shows error when kitten name patch fails', async ({ page }) => {
    await setupRoutes(page, {
      foster: fosterWithLetter,
      kittens: [mockKitten],
      patchKittenSuccess: false,
    })
    await page.goto('/foster/active')
    await page.getByTestId('name-kittens-button').click()

    await page.getByTestId(`kitten-name-input-${mockKitten.id}`).fill('Biscuit')
    await page.getByRole('button', { name: /save names/i }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('form', { name: /name kittens form/i })).toBeVisible()
  })

  test('back button from name-kittens returns to detail', async ({ page }) => {
    await goToNameKittens(page)
    await page.getByRole('button', { name: /go back/i }).click()

    await expect(page.getByTestId('detail-foster-name')).toBeVisible()
  })
})

// ─── Tests: Litter letter + number on detail page and dashboard [AC-3] ───────

test.describe('Phase 1.4 — Litter letter + number visibility [AC-3]', () => {
  test('litter number badge visible on foster detail page [AC-3]', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('litter-number-badge')).toBeVisible()
    await expect(page.getByTestId('litter-number-badge')).toHaveText('B-24')
  })

  test('litter letter displayed in foster info section [AC-3]', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('litter-letter-display')).toBeVisible()
    await expect(page.getByTestId('litter-letter-display')).toHaveText('B')
  })

  test('litter number badge visible on dashboard when assigned [AC-3]', async ({ page }) => {
    // Dashboard uses litter_number to render its badge
    await page.route(FOSTERS_REST, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([fosterWithLetter]),
      })
    })
    await page.route(KITTENS_REST, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    })
    await page.goto('/dashboard')

    // Dashboard already renders litter_number as a badge
    await expect(page.getByText('B-24')).toBeVisible()
  })

  test('no litter number badge on detail page before assignment', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')

    await expect(page.getByTestId('litter-number-badge')).not.toBeVisible()
  })
})

// ─── Tests: Regression (Phase 1.3 flows unaffected) ──────────────────────────

test.describe('Phase 1.4 — Regression: earlier phases unaffected', () => {
  test('add-kitten flow still works when litter_letter is set', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [] })
    await page.goto('/foster/active')

    await expect(page.getByTestId('add-kitten-button')).toBeVisible()
    await page.getByTestId('add-kitten-button').click()
    await expect(page.getByRole('heading', { name: /add kitten/i })).toBeVisible()
  })

  test('bottom nav shows all 4 tabs on assign-letter step', async ({ page }) => {
    await setupRoutes(page, { foster: baseFoster })
    await page.goto('/foster/active')
    await page.getByTestId('assign-letter-button').click()

    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /kittens/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /timeline/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /reports/i })).toBeVisible()
  })

  test('bottom nav shows all 4 tabs on name-kittens step', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [mockKitten] })
    await page.goto('/foster/active')
    await page.getByTestId('name-kittens-button').click()

    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /kittens/i })).toBeVisible()
  })

  test('kittens tab still loads correctly', async ({ page }) => {
    await setupRoutes(page, { foster: fosterWithLetter, kittens: [namedKitten] })
    await page.goto('/kittens')

    await expect(page.getByRole('heading', { name: /kittens/i })).toBeVisible()
    await expect(page.getByText('Biscuit')).toBeVisible()
  })
})
