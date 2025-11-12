import { test, expect } from '@playwright/test';

test.describe('marketing pages', () => {
  test('home page hero renders', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /inference/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /get started/i })).toBeVisible();
  });

  test('pricing page shows plans', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByText('Pricing built for every stage')).toBeVisible();
    await expect(page.getByRole('button', { name: /start for free/i })).toBeVisible();
  });
});
