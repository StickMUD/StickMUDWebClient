import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

// A stand-in for the game: accepts the connection and keeps what it is sent.
async function fakeGame(page: Page) {
    const dialed: WebSocketRoute[] = [];
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.routeWebSocket(/.*/, socket => { dialed.push(socket); });
    await page.goto('/');
    return { dialed, errors };
}

test('the sign-in page loads without errors', async ({ page }) => {
    const { dialed, errors } = await fakeGame(page);
    await expect(page.getByRole('heading', { name: 'Age of Elements' })).toBeVisible();
    await expect(page.getByLabel('Character name')).toBeVisible();
    expect(errors).toEqual([]);
    expect(dialed).toEqual([]);
});

test('signing in connects to the game and stores no password', async ({ page }) => {
    const { dialed, errors } = await fakeGame(page);
    await page.getByLabel('Character name').fill('tester');
    await page.getByLabel('Password').fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect.poll(() => dialed.map(socket => socket.url())).toEqual(['wss://www.stickmud.com/ws']);
    await expect(page.getByPlaceholder('Enter command…').first()).toBeVisible();
    // The interface package draws this, so it was installed and it runs.
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    expect(stored).not.toContain('a-test-password');
    expect(errors).toEqual([]);
});

test('a new player reaches the game without a name', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
});

test('after a dropped connection there is a way back to the sign-in page', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await dialed[0].close();
    await page.getByRole('button', { name: 'Back to sign-in' }).click();
    await expect(page.getByLabel('Character name')).toBeVisible();
});
