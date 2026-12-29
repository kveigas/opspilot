import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function check(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  expect((await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
}

for (const width of [360, 1280]) {
  test(`a visitor can rate the demo set and export the votes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#/rate');
    await page.getByRole('button', { name: 'Skip the practice' }).click();
    for (let index = 1; index <= 13; index += 1) {
      await expect(page.getByText(`Comparison ${index} of 13`)).toBeVisible();
      await page.keyboard.press('b');
      await page.keyboard.press('k');
      if (index === 1) await check(page);
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('heading', { name: 'You would get more training before starting' })).toBeVisible();
    await check(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download votes (CSV)' }).click();
    expect((await download).suggestedFilename()).toBe('rater-studio-votes.csv');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'You would get more training before starting' })).toBeVisible();
  });
}
