import { test, expect } from '@playwright/test';

test.describe('auth forms', () => {
  test('sign in form submits', async ({ page }) => {
    await page.goto('/signin');
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
    await page.getByLabel('Username').fill('demo');
    await page.getByLabel('Password').fill('demo');
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('/signin') && response.request().method() === 'POST'),
      page.getByRole('button', { name: /sign in/i }).click(),
    ]);
  });

  test('sign up form submits', async ({ page }) => {
    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: /join crofai/i })).toBeVisible();
    await page.getByLabel('Username').fill('demo');
    await page.getByLabel('Password').fill('demo');
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('/signup') && response.request().method() === 'POST'),
      page.getByRole('button', { name: /create account/i }).click(),
    ]);
  });
});
