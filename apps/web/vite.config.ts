import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {storybookTest} from '@storybook/addon-vitest/vitest-plugin';
import tailwindcss from '@tailwindcss/vite';
import {tanstackRouter} from '@tanstack/router-vite-plugin';
import react from '@vitejs/plugin-react-swc';
import {playwright} from '@vitest/browser-playwright';
/// <reference types="vitest/config" />
import {defineConfig} from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import {routes} from './src/views/modules/routes';
const dirname = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
    plugins: [
        tsconfigPaths(),
        // Panda's PostCSS plugin needs the full @layer declaration before Vite minifies the CSS.
        tailwindcss({optimize: false}),
        tanstackRouter({
            virtualRouteConfig: routes,
            routesDirectory: 'src/views/modules',
            autoCodeSplitting: true,
        }),
        react(),
    ],
    server: {
        port: 5000,
        host: '0.0.0.0',
        allowedHosts: true,
        proxy: {
            '/api': {
                target: 'http://localhost:3000',
                changeOrigin: true,
            },
        },
    },
    test: {
        projects: [
            {
                extends: true,
                plugins: [
                    // The plugin will run tests for the stories defined in your Storybook config
                    // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
                    storybookTest({
                        configDir: path.join(dirname, '.storybook'),
                    }),
                ],
                test: {
                    name: 'storybook',
                    browser: {
                        enabled: true,
                        headless: true,
                        provider: playwright({}),
                        instances: [
                            {
                                browser: 'chromium',
                            },
                        ],
                    },
                },
            },
            {
                plugins: [tsconfigPaths()],
                test: {
                    name: 'unit',
                    environment: 'node',
                    include: ['src/**/*.test.{ts,tsx}'],
                },
            },
        ],
    },
});
