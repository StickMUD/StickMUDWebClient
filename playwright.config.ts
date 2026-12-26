import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    fullyParallel: true,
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
