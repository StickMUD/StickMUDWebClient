import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    fullyParallel: true,
    // A CI runner can take over 5 seconds, Playwright's own limit, to load
    // Mudlet Web and connect.
    expect: { timeout: 15_000 },
    timeout: 60_000,
    use: {
        baseURL: 'http://localhost:4319',
        // The browser that is already on the computer or the CI runner.
        channel: 'chrome',
    },
    webServer: {
        command: 'npx vite preview --port 4319 --strictPort',
        url: 'http://localhost:4319',
    },
});
