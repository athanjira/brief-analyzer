import { expect, type Page, type Route } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";

export interface ExtractRequestBody {
    letterText?: string;
}

export type ExtractHandler = (route: Route, body: ExtractRequestBody) => Promise<void> | void;

export async function fulfillJson(
    route: Route,
    body: unknown,
    status = 200,
    headers: Record<string, string> = {},
): Promise<void> {
    await route.fulfill({
        status,
        contentType: "application/json",
        headers,
        body: JSON.stringify(body),
    });
}

export async function setupMockExtract(page: Page, handler?: ExtractHandler) {
    const requests: ExtractRequestBody[] = [];

    await page.route("**/api/extract-letter", async (route) => {
        const body = (route.request().postDataJSON() ?? {}) as ExtractRequestBody;
        requests.push(body);
        if (handler) {
            await handler(route, body);
            return;
        }
        await fulfillJson(route, mockLetterResult());
    });

    return { requests, fulfillMock: (route: Route) => fulfillJson(route, mockLetterResult()) };
}

export async function gotoApp(page: Page): Promise<void> {
    await page.goto("/");
    const textarea = page.locator("#letter-textarea");
    await expect(textarea).toBeVisible();
    await expect(textarea).toBeEnabled();
}

export const RESULT_STATUS = "Needs Review";

export function errorAlert(page: Page) {
    return page.locator('div[role="alert"]:not(#__next-route-announcer__)');
}
