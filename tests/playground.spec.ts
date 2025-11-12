import { test, expect } from '@playwright/test';

test.describe('playground experience', () => {
  test('playground page layout loads', async ({ page }) => {
    await page.goto('/playground');
    await expect(page.getByRole('heading', { name: /playground/i })).toBeVisible();
    await expect(page.getByText(/write a prompt/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /send prompt/i })).toBeVisible();
  });
});
