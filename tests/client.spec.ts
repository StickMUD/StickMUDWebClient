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

for (const way of ['Enter the game', 'Show me the choices']) test(`the password is gone after "${way}" and closing the profile`, async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByLabel('Character name').fill('tester');
    await page.getByLabel('Password').fill('a-test-password');
    await page.getByRole('button', { name: way }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    // Unlike the "Back to sign-in" button, this doesn't load the page again.
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua closeProfile(getProfileName())');
    await input.press('Enter');
    await expect(page.getByLabel('Character name')).toBeVisible();
    await expect(page.getByLabel('Password')).toHaveValue('');
});

test('a picture set with a Qt image style shows on its label', async ({ page }) => {
    await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const picture = page.waitForResponse(response => /__vfs\/.*\/icons\/bad\.svg$/.test(response.url()));
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua createLabel("shown", 10, 10, 40, 40, 1); setLabelStyleSheet("shown", '
        + '"border: none; image: url(" .. getMudletHomeDir() .. "/StickMUD/icons/bad.svg); image-position: left center;")');
    await input.press('Enter');
    expect((await picture).status()).toBe(200);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')]
        .map(element => getComputedStyle(element))
        .filter(style => style.backgroundImage.includes('/icons/bad.svg'))
        .map(style => style.backgroundPosition))).toContain('0% 50%');
});

test('the sign-in page works before the rest of the client has loaded', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(/\/assets\/app-.*\.js$/, async route => { await held; await route.continue(); });
    const { dialed } = await fakeGame(page);
    await page.getByLabel('Character name').fill('tester');
    await page.getByLabel('Password').fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect(page.getByRole('status')).toHaveText('Loading the game…');
    expect(dialed).toEqual([]);
    release();
    await expect.poll(() => dialed.length).toBe(1);
});

test('a client that cannot load says so', async ({ page }) => {
    await page.route(/\/assets\/app-.*\.js$/, route => route.abort());
    await fakeGame(page);
    await expect(page.getByRole('status')).toContainText('The game did not load.');
    await page.getByLabel('Character name').fill('tester');
    await page.getByLabel('Password').fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect(page.getByLabel('Password')).toHaveValue('');
});
