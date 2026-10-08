import { test, expect } from '@playwright/test';
test('portal preview supports navigation, decision actions and safe CSV projection', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a sample workspace' }).click();
  await expect(page.getByText('The space to see what matters.')).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/portal-desktop.png', fullPage: true });
  await page.getByRole('button', { name: /Review the open pipeline/ }).click();
  await page.getByRole('button', { name: 'Mark acted', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Preview action recorded');
  await page.getByRole('navigation').getByRole('button', { name: 'Connections' }).click();
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'synthetic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'source_record_id,occurred_at,amount_minor,email\nrec_demo,2026-10-08T00:00:00.000Z,1234,private@example.test',
    ),
  });
  await expect(page.locator('pre')).toContainText('1234');
  await expect(page.locator('pre')).not.toContainText('private@example.test');
  await page.getByRole('button', { name: 'Import records', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Import completed');
  expect(errors).toEqual([]);
});
test('console preview requires approval before manual release', async ({ page }) => {
  await page.goto('http://127.0.0.1:5174');
  await page.getByRole('button', { name: 'Explore a sample workspace' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Drafts & approvals' }).click();
  await page.getByRole('button', { name: 'New draft' }).click();
  await page.getByLabel('Recipient label', { exact: true }).fill('Workspace owner');
  await page.getByLabel('Subject', { exact: true }).fill('Weekly review');
  await page
    .getByLabel('Draft text', { exact: true })
    .fill('Please review the current business records.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Request Founder review' }).click();
  await expect(page.getByRole('button', { name: 'Simulate manual release' })).toBeDisabled();
  await page.getByRole('button', { name: 'Simulate Founder approval' }).click();
  await page.getByRole('button', { name: 'Simulate manual release' }).click();
  await expect(page.getByRole('dialog')).toContainText('Released text is ready for manual use.');
  await page.screenshot({ path: 'docs/screenshots/console-release.png', fullPage: true });
});
test('mobile layout has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a sample workspace' }).click();
  await expect(page.getByText('The space to see what matters.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: 'docs/screenshots/portal-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Reports' }).click();
  await expect(page.getByRole('heading', { name: 'A record of the work.' })).toBeVisible();
});
