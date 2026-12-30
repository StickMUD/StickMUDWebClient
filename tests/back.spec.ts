import { expect, test } from '@playwright/test';

// Playwright turns off the cache that keeps a page for the Back button, with the lock on its profile.
test.use({ launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test('a player who leaves the page and comes back keeps the profile', async ({ page }) => {
    // Playwright's own stand-in for a WebSocket would keep the page out of that cache.
    await page.addInitScript(() => {
        window.WebSocket = class extends EventTarget {
            readyState = 1;
            onopen?: (event: Event) => void;
            constructor() {
                super();
                setTimeout(() => this.onopen?.(new Event('open')));
            }
            send() {}
            close() {}
        } as unknown as typeof WebSocket;
    });
    const play = async () => {
        await page.goto('/');
        await page.getByRole('button', { name: 'Show me the choices' }).click();
        await expect(page.getByText('Not signed in').first()).toBeVisible();
    };
    await play();
    await expect(page).toHaveTitle(/Age of Elements — /);
    await page.goto('about:blank');
    await play();
    await expect(page).toHaveTitle(/Age of Elements — /);
});
