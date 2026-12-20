import { test, expect, type Page } from "@playwright/test";

async function goToHome(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Andrei Kyle Hidalgo" })).toHaveCSS("opacity", "1", { timeout: 20_000 });
}

test.describe("Portfolio views screenshots", () => {
  test("captures web view", async ({ page }) => {
    await goToHome(page);
    await expect(page.getByTestId("project-showcase")).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await page.screenshot({ path: "e2e/screenshots/views/web-view.png", fullPage: true });
  });

  test("captures CLI view", async ({ page }) => {
    await goToHome(page);
    await page.getByRole("main").getByRole("button", { name: "Switch to CLI view" }).click();
    await expect(page.getByLabel("Terminal command input")).toBeVisible();
    await expect(page.getByText("Welcome to my interactive portfolio.")).toBeVisible();
    await page.screenshot({ path: "e2e/screenshots/views/cli-view.png", fullPage: true });
  });

  test("captures game view", async ({ page }) => {
    await goToHome(page);
    await page.getByRole("main").getByRole("button", { name: "Switch to game view" }).click();
    await expect(page.getByRole("main").getByRole("button", { name: "Switch to game view" })).toHaveCount(0);
    await page.locator("canvas").first().waitFor({ state: "visible" });
    await page.screenshot({ path: "e2e/screenshots/views/game-view.png", fullPage: true });
  });
});
