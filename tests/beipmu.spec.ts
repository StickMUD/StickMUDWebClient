import { expect, test } from '@playwright/test';

test('the interface for BeipMU is beside the client', async ({ page, request }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(String(error)));
    for (const name of ['app.js', 'lua.wasm', 'scripts.json']) {
        const answer = await request.get(`/beipmu/${name}`);
        expect(answer.status()).toBe(200);
        // The server sends the sign-in page for what it doesn't have.
        expect(answer.headers()['content-type']).not.toContain('text/html');
    }
    await page.goto('/beipmu/');
    await expect(page.getByText("This page is StickMUD's interface for BeipMU")).toBeVisible();
    expect(errors).toEqual([]);
});
