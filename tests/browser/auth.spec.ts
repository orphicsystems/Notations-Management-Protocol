import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('local passkey enrollment, login, disclosure, CSV upload and metric read work in D1', async ({
  page,
  context,
}) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto('/');
  const invitation = (await readFile('.wrangler/local-invitation.txt', 'utf8')).trim();
  await page.getByLabel('Invitation code', { exact: true }).fill(invitation);
  await page.getByRole('button', { name: 'Use invitation', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Sign in with a passkey');
  await page.getByRole('button', { name: /^Sign in with a passkey/ }).click();
  await expect(page.getByText('Connected workspace', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Refresh/ })).toBeEnabled();
  await page.getByRole('navigation').getByRole('button', { name: 'Connections' }).click();
  const consent = page.getByRole('button', {
    name: 'Accept for this synthetic workspace',
    exact: true,
  });
  if (await consent.isVisible()) await consent.click();
  if (!(await page.getByLabel('CSV file', { exact: true }).isVisible()))
    await page.getByRole('button', { name: /Add CSV connection/ }).click();
  await expect(page.getByLabel('CSV file', { exact: true })).toBeVisible();
  const at = new Date().toISOString();
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'synthetic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'source_record_id,occurred_at,amount_minor\nbrowser_payment_1,' + at + ',123400',
    ),
  });
  await page.getByRole('button', { name: 'Import records', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Import completed');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: /Overview/ })
    .click();
  await expect(page.locator('.money-value')).toHaveText('$1,234');
  await expect(page.locator('.sidebar > .brand')).toBeInViewport();
  const csrf = (await context.cookies()).find((c) => c.name === '__Host-hl_csrf')!;
  const headers = { origin: 'http://localhost:5173', 'x-csrf-token': csrf.value };
  const money = await page.request.post('/api/tools/getMoneyNumber', { headers, data: {} });
  expect(money.status()).toBe(200);
  expect(await money.json()).toMatchObject({
    ok: true,
    data: { metric: { value: 123400, status: 'OK' } },
  });
  const forged = await page.request.post('/api/tools/getMoneyNumber', {
    headers,
    data: { tenant_id: 'ten_demo_b' },
  });
  expect(forged.status()).toBe(422);
  const unknown = await page.request.post('/api/tools/explainDecision', {
    headers,
    data: { decision_id: 'dec_synthetic_missing' },
  });
  expect(unknown.status()).toBe(404);
  expect(await unknown.json()).toMatchObject({ code: 'UNKNOWN_ID' });
  await expect(page.getByRole('button', { name: /Refresh/ })).toBeEnabled();
  await page.screenshot({ path: 'docs/screenshots/portal-local-d1.png', fullPage: true });
});
