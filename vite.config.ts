import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mudletWeb from '@mudlet/mudlet-web/vite';

export default defineConfig({
    // Relative addresses, so the build works from any folder of a site.
    base: './',
    plugins: [mudletWeb(), react()],
});
