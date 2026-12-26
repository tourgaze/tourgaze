import { test, expect } from '@playwright/test'

test('interface language: choose German, keep it, go back to automatic', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Language', exact: true }).click()
  const choice = page.getByLabel('Interface language')
  await expect(choice).toHaveValue('')

  await choice.selectOption('de')   // reloads the page
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page.getByPlaceholder('Touren, Orte, Tags suchen…')).toBeVisible()

  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible()

  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sprache', exact: true }).click()
  await page.getByLabel('Sprache der Oberfläche').selectOption('')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test.describe('German browser', () => {
  test.use({ locale: 'de-AT' })
  test('shows German without any setting', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible()
  })
})

test.describe('Kurdish browser', () => {
  test.use({ locale: 'ku-TR' })
  test('shows Kurmanji, with names the browser does not have', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ku')
    await expect(page.getByRole('heading', { name: 'Dîmena giştî' })).toBeVisible()

    await page.goto('/settings')
    await page.getByRole('button', { name: 'Ziman', exact: true }).click()
    await expect(page.getByLabel('Zimanê navrûyê').locator('option')).toContainText(['Kurdî (Kurmancî)'])

    await page.goto('/tours')
    await expect(page.getByText(/\b\d{2} (rbn|sbt|adr|nsn|gln|hzr|trm|tbx|îln|cot|mjd|brf)\b/).first()).toBeVisible()
  })
})

test.describe('browser in a language TourGaze does not have', () => {
  test.use({ locale: 'is-IS' })
  test('falls back to English', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  })
})
