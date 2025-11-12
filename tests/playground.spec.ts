import { test, expect } from '@playwright/test';

test.describe('playground experience', () => {
  test('playground page layout loads', async ({ page }) => {
    await page.goto('/playground');
    await expect(page.getByRole('heading', { level: 1, name: /prompt playground/i })).toBeVisible();
    await expect(page.getByText(/compose/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /generate/i })).toBeVisible();
  });
});
