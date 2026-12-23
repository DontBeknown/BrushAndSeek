import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
export async function configureTeams(page: Page) {
  await page.getByRole('button', { name: 'More Seekers', exact: true }).click();
  await expect(page.getByTestId('team-summary')).toContainText('2 Seekers');
  for (const n of [2, 3, 4]) {
    await page
      .getByRole('button', { name: 'More Hiders', exact: true })
      .click();
    await expect(page.getByTestId('team-summary')).toContainText(n + ' Hiders');
  }
}
