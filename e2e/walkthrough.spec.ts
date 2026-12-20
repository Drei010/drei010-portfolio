import { test, expect } from "@playwright/test";

const SECTIONS = ["about", "services", "skills", "projects", "contact"] as const;

async function smoothScrollTo(page: import("@playwright/test").Page, sectionId: string) {
  await page.evaluate((id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, sectionId);
  await expect.poll(() => page.locator(`#${sectionId}`).evaluate(el => {
    const scroller = el.closest("[data-web-scroll-container]")!;
    const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const remaining = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    return Math.abs(Math.min(top, remaining));
  }), { timeout: 20_000, message: `Scroll to ${sectionId}` }).toBeLessThan(2);
}

test.describe("Manual walkthrough: scroll sections and open Lutoko project", () => {
  test("scrolls through each section and opens the Lutoko project modal", async ({ page }) => {
    test.slow();
    await page.goto("/");
    await page.getByRole("heading", { name: "Andrei Kyle Hidalgo" }).waitFor({ state: "visible" });
    await expect(page.getByTestId("project-showcase")).toHaveAttribute("data-model-state", /ready|failed/, { timeout: 20_000 });

    for (const sectionId of SECTIONS) {
      await smoothScrollTo(page, sectionId);
      await expect(page.locator(`#${sectionId}`)).toBeVisible();
      await page.screenshot({ path: `e2e/screenshots/walkthrough/${sectionId}.png` });
    }

    const showcase = page.getByTestId("project-showcase");
    if (await showcase.isVisible()) {
      const lutoko = showcase.getByRole("article").filter({ hasText: "Lutoko" });
      const details = lutoko.getByRole("button", { name: "View details" });
      const scroller = page.locator("[data-web-scroll-container]");
      await expect.poll(async () => {
        if (await details.isVisible()) return true;
        await scroller.evaluate((el) => el.scrollBy(0, -window.innerHeight / 2));
        return false;
      }, { intervals: [400], timeout: 45_000 }).toBe(true);
      await details.click();
    } else {
      await page.getByRole("button", { name: "View details for Lutoko" }).click();
    }
    await expect(page.getByRole("dialog", { name: "Lutoko" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Lutoko" })).toHaveCSS("opacity", "1");
    await page.screenshot({ path: "e2e/screenshots/walkthrough/lutoko-modal.png" });
  });
});
