import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
    testDir: "e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? "line" : "list",
    use: {
        baseURL: "http://localhost:3100",
        reducedMotion: "reduce",
        trace: "retain-on-failure",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    webServer: {
        command: "npm run build && npm run start -- --port 3100",
        url: "http://localhost:3100",
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        env: {
            GEMINI_API_KEY: "e2e-placeholder",
            UPSTASH_REDIS_REST_URL: "https://e2e-placeholder.upstash.io",
            UPSTASH_REDIS_REST_TOKEN: "e2e-placeholder",
            NEXT_TELEMETRY_DISABLED: "1",
        },
    },
});
