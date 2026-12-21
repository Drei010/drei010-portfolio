import { expect, test, type Page } from "@playwright/test";

const modelPath = "**/models/macbook-air-m4.glb";

async function openShowcase(page: Page) {
  await page.goto("/");
  const root = page.getByTestId("project-showcase");
  await expect(root).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
  await expect(page.locator(".project-cards-fallback")).toBeHidden();
  await expect(root.locator(".project-showcase-pin")).toHaveCSS("position", "sticky");
  await expect(root.locator("video")).toHaveCount(0);
  const canvas = root.locator("canvas");
  await expect(canvas).toHaveAttribute("data-engine", /three.js/);
  await page.locator("#projects").evaluate((el) => el.scrollIntoView());
  return canvas;
}

async function scrollToPose(page: Page, heights: number) {
  await page.getByTestId("project-showcase").evaluate((root, amount) => {
    const scroller = root.closest("[data-web-scroll-container]")!;
    scroller.scrollTop += root.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      + amount * window.innerHeight;
  }, heights);
}

test("swivels, opens, then closes and reopens for each project in either direction", async ({ page }, info) => {
  test.setTimeout(180_000);
  const canvas = await openShowcase(page);
  const root = page.getByTestId("project-showcase");
  const active = root.locator('article[aria-hidden="false"]');
  const titles = await root.locator("article h3").allTextContents();
  expect(titles.length).toBeGreaterThan(1);
  await expect(canvas).toHaveAttribute("data-lid", "0");
  await page.screenshot({ path: info.outputPath("closed.png") });

  await scrollToPose(page, 0.17);
  await expect.poll(() => canvas.getAttribute("data-orbit").then(Number)).toBeGreaterThan(0.02);
  await expect(canvas).toHaveAttribute("data-lid", "0");
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "false");
  await page.screenshot({ path: info.outputPath("swivel.png") });

  await scrollToPose(page, 0.6);
  await expect.poll(() => canvas.getAttribute("data-lid").then(Number)).toBeGreaterThan(0.25);
  expect(Number(await canvas.getAttribute("data-orbit"))).toBeLessThan(1);
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  await page.screenshot({ path: info.outputPath("opening.png") });

  await scrollToPose(page, 2.7);
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  await expect(active.locator("h3")).toHaveText(titles[0]);
  await expect(active.getByRole("button")).toBeVisible();
  await page.screenshot({ path: info.outputPath("first-project.png") });

  for (const direction of [1, -1]) {
    const advanceUntil = async (pose: "partial" | "closed" | "open") => {
      await page.waitForFunction(({ direction, pose }) => {
        const canvas = document.querySelector<HTMLCanvasElement>(".project-showcase-canvas")!;
        const lid = Number(canvas.dataset.lid);
        const target = pose === "closed" ? 0 : 1;
        if (pose === "partial" ? lid > 0.05 && lid < 0.95 : lid === target) {
          return true;
        }
        canvas.closest("[data-web-scroll-container]")!.scrollBy(0, window.innerHeight * 0.3 * direction);
        return false;
      }, { direction, pose }, { polling: 250, timeout: 20_000 });
      await expect(canvas).toHaveAttribute("data-thumbnail-visible", String(pose !== "closed"));
    };
    const order = direction === 1 ? titles.slice(1) : titles.slice(0, -1).reverse();
    for (const title of order) {
      await advanceUntil("partial");
      await page.screenshot({ path: info.outputPath(`${direction}-to-${title}-closing.png`) });
      await advanceUntil("closed");
      await page.screenshot({ path: info.outputPath(`${direction}-${title}-closed.png`) });
      await advanceUntil("partial");
      await expect(active.locator("h3")).toHaveText(title);
      await page.screenshot({ path: info.outputPath(`${direction}-${title}-opening.png`) });
      await advanceUntil("open");
      await expect(canvas).toHaveAttribute("data-orbit", "1");
      await page.screenshot({ path: info.outputPath(`${direction}-${title}-open.png`) });
    }
  }
  await scrollToPose(page, -0.15);
  await expect(canvas).toHaveAttribute("data-orbit", "0");
  await expect(canvas).toHaveAttribute("data-lid", "0");
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "false");
});

test("reveals each description only after its title has appeared", async ({ page }) => {
  test.setTimeout(120_000);
  await openShowcase(page);
  const showcase = page.getByTestId("project-showcase");
  const scroller = page.locator("[data-web-scroll-container]");
  const readCopy = () => showcase.evaluate((element) => {
    const panel = element.querySelector('article[aria-hidden="false"]')!;
    const opacity = (node: Element) => Number(getComputedStyle(node).opacity);
    const lines = Array.from(panel.querySelectorAll(".project-showcase-line"));
    return {
      title: panel.querySelector("h3")!.textContent,
      titleOpacity: opacity(panel.querySelector("h3")!),
      lineOpacities: lines.map(opacity),
    };
  });
  const before = await readCopy();
  expect(before.titleOpacity).toBe(0);
  expect(before.lineOpacities.length).toBeGreaterThan(0);
  expect(before.lineOpacities.every((value) => value === 0)).toBe(true);

  const seen = new Set<string>();
  await expect.poll(async () => {
    const copy = await readCopy();
    if (copy.lineOpacities.some((value) => value > 0)) {
      expect(copy.titleOpacity).toBe(1);
      seen.add(copy.title!);
    }
    if (seen.size < 3) await scroller.evaluate((element) => element.scrollBy(0, window.innerHeight / 4));
    return seen.size;
  }, { intervals: [150], timeout: 60_000 }).toBe(3);
});

test("maps the project onto the display without covering the notch or bezel", async ({ page }, info) => {
  // Use the same test pattern for local artwork and S3-backed thumbnails.
  await page.route(/\/(?:projects\/rag-backend\.svg|api\/projects\/[^/]+\/[^/]+)$/, (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">
      <path fill="#ff00ff" d="M0 0h1600v1000H0z"/><path fill="#00ff00" d="M400 250h800v500H400z"/>
    </svg>`,
  }));
  const canvas = await openShowcase(page);
  await scrollToPose(page, 1.8);
  await expect(canvas).toHaveAttribute("data-lid", "1");

  // Sample the composited screenshot. WebGL clears the drawing buffer after each paint.
  await expect(page.locator("[data-web-scroll-container]")).toHaveCSS("opacity", "1");
  const shot = await page.screenshot({ path: info.outputPath("bezel.png"), scale: "css" });
  const colors = await canvas.evaluate(async (el, png) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const surface = document.createElement("canvas");
    surface.width = image.width;
    surface.height = image.height;
    const ctx = surface.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const box = el.getBoundingClientRect();
    return [[0.25, 0.33], [0.75, 0.33], [0.25, 0.61], [0.75, 0.61], [0.5, 0.45], [0.5, 0.295], [0.223, 0.45]].map(
      ([x, y]) => Array.from(ctx.getImageData(box.left + x * box.width, box.top + y * box.height, 1, 1).data).slice(0, 3)
    );
  }, shot.toString("base64"));
  expect(colors.slice(0, 4)).toEqual(Array(4).fill([255, 0, 255]));
  expect(colors[4]).toEqual([0, 255, 0]);
  expect(colors[5]).not.toEqual([255, 0, 255]);
  expect(colors[6]).not.toEqual([255, 0, 255]);
});

test("keeps every description line visible when a narrower window wraps the text", async ({ page }, info) => {
  const canvas = await openShowcase(page);
  const lines = page.getByTestId("project-showcase").getByRole("article").locator(".project-showcase-line");
  await scrollToPose(page, 2.8);
  await expect(lines.last()).toHaveCSS("opacity", "1");
  const count = await lines.count();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect.poll(() => lines.count()).toBeGreaterThan(count);
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  await expect(lines.last()).toHaveCSS("opacity", "1");
  await page.screenshot({ path: info.outputPath("narrow-window.png") });
});

test.describe("high-DPI rendering", () => {
  test.use({ deviceScaleFactor: 2 });

  test("draws the moving hinge and stops rendering while only the copy changes", async ({ page }, info) => {
    const canvas = await openShowcase(page);
    expect(await canvas.evaluate((el: HTMLCanvasElement) => el.width)).toBeLessThanOrEqual(1440);
    await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext("webgl2")!;
      const draw = gl.drawElements.bind(gl);
      let draws = 0;
      gl.drawElements = (...args) => {
        el.dataset.draws = String(++draws);
        draw(...args);
      };
    });
    await scrollToPose(page, 1.25);
    await expect(canvas).toHaveAttribute("data-lid", "1");
    const draws = Number(await canvas.getAttribute("data-draws"));
    expect(draws).toBeGreaterThan(0);
    await scrollToPose(page, 2.8);
    const details = page.getByTestId("project-showcase").getByRole("button", { name: "View details" });
    await expect(details).toBeVisible();
    expect(Number(await canvas.getAttribute("data-draws"))).toBe(draws);
    await page.screenshot({ path: info.outputPath("high-dpi-open.png") });
    await details.click();
    await expect(page.getByRole("dialog", { name: "RAG Backend" })).toBeVisible();
  });
});

test.describe("high-density phones", () => {
  test.use({ deviceScaleFactor: 3, viewport: { width: 390, height: 844 }, hasTouch: true });

  test("limits all three WebGL buffers to 2× and resizes on rotation", async ({ page }, info) => {
    await openShowcase(page);
    const devices = [page.getByTestId("project-showcase"), page.locator("#cvee"), page.locator("#sap")];
    for (const device of devices) {
      await device.evaluate(el => el.scrollIntoView({ behavior: "instant" }));
      await expect(device).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    }
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      for (const device of devices) {
        const canvas = device.locator("canvas");
        await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) =>
          Math.max(Math.abs(el.width - el.clientWidth * 2), Math.abs(el.height - el.clientHeight * 2))
        )).toBeLessThanOrEqual(2);
      }
      await page.locator("#sap").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
      await expect(page.locator("#sap canvas")).toBeInViewport();
      await page.screenshot({ path: info.outputPath(`mobile-3x-${width}.png`), scale: "css" });
    }
  });
});

test("shows the scrolling laptop in portrait and landscape on mobile", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const canvas = await openShowcase(page);
  await expect(canvas).toHaveAttribute("data-lid", "0");
  await scrollToPose(page, 0.6);
  await expect.poll(() => canvas.getAttribute("data-lid").then(Number)).toBeGreaterThan(0.25);
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  await page.screenshot({ path: info.outputPath("portrait-opening.png") });
  const track = page.getByTestId("project-showcase");
  const details = track.getByRole("button", { name: "View details" });
  const checkOpenProject = async (orientation: string) => {
    await scrollToPose(page, 2.7);
    await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
    await expect(track.locator(".project-showcase-actions").first()).toHaveCSS("opacity", "1");
    await expect(details).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".project-cards-fallback")).toBeHidden();
    await page.screenshot({ path: info.outputPath(`mobile-${orientation}.png`) });
  };
  await checkOpenProject("portrait");
  const trackHeight = () => track.evaluate((el: HTMLElement) => el.offsetHeight);
  const portraitHeight = await trackHeight();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(trackHeight).toBeLessThan(portraitHeight);
  await checkOpenProject("landscape");
  await details.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("keeps the MacBook open while switching projects with reduced motion", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openShowcase(page);
  await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  const active = page.getByTestId("project-showcase").getByRole("article");
  await expect(active.getByRole("heading")).toHaveText("RAG Backend");
  await scrollToPose(page, 1.5);
  await expect(active.getByRole("heading")).toHaveText("BiteScout");
  await expect(canvas).toHaveAttribute("data-lid", "1");
  await expect(canvas).toHaveAttribute("data-orbit", "1");
  await page.screenshot({ path: info.outputPath("reduced-motion.png") });
});

test("finishes loading the laptop when Projects is reached early", async ({ page }, info) => {
  const pending = Promise.withResolvers<void>();
  await page.route(modelPath, async (route) => {
    await pending.promise;
    await route.continue();
  });
  const requested = page.waitForRequest(modelPath);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await requested;
  await page.locator("#projects").evaluate((el) => el.scrollIntoView());
  const root = page.getByTestId("project-showcase");
  const cards = page.locator(".project-cards-fallback");
  await expect(root.getByRole("status")).toBeVisible();
  await expect(cards).toBeHidden();
  await page.screenshot({ path: info.outputPath("loading.png") });
  pending.resolve();
  await expect(root).toHaveAttribute("data-model-state", "ready", { timeout: 15_000 });
  await scrollToPose(page, 2);
  await expect(root.locator("canvas")).toHaveAttribute("data-lid", "1");
  await expect(root.locator("canvas")).toHaveAttribute("data-thumbnail-visible", "true");
  await expect(cards).toBeHidden();
  await page.screenshot({ path: info.outputPath("loaded.png") });
});

test("keeps working project cards if the model fails", async ({ page }, info) => {
  await page.route(modelPath, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) => request.url().endsWith(".glb"));
  await page.goto("/");
  await failed;
  await page.locator("#projects").evaluate((el) => el.scrollIntoView());
  const root = page.getByTestId("project-showcase");
  await expect(root).toBeHidden();
  expect(await root.evaluate((el) => el.style.height)).toBe("");
  const cards = page.locator(".project-cards-fallback");
  await expect(cards).toBeVisible();
  await cards.getByRole("button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: info.outputPath("model-failure.png") });
});

test("shows project cards when WebGL is unavailable on startup", async ({ page }, info) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    canvas.getContext = new Proxy(canvas.getContext, {
      apply: (getContext, element, args) =>
        args[0] === "webgl2" ? null : Reflect.apply(getContext, element, args),
    });
  });
  await page.goto("/");
  await expect(page.getByTestId("project-showcase")).toHaveAttribute("data-model-state", "failed");
  const cards = page.locator(".project-cards-fallback");
  await cards.scrollIntoViewIfNeeded();
  await expect(cards.getByRole("article").first()).toHaveCSS("opacity", "1");
  await page.screenshot({ path: info.outputPath("webgl-unavailable.png") });
});

test("releases the sticky track if WebGL is lost", async ({ page }, info) => {
  const canvas = await openShowcase(page);
  await canvas.evaluate((el) => el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
  await expect(page.getByTestId("project-showcase")).toBeHidden();
  await expect(page.locator(".project-cards-fallback")).toBeVisible();
  expect(await page.getByTestId("project-showcase").evaluate((el) => el.style.height)).toBe("");
  await page.screenshot({ path: info.outputPath("context-loss.png") });
});

test.describe("CVee iPhone", () => {
  async function openPhone(page: Page) {
    await page.goto("/#cvee");
    const phone = page.locator("#cvee");
    await expect(phone).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await expect(phone.getByRole("heading", { name: "CVee" })).toBeInViewport();
    await expect(phone.locator("canvas")).toHaveAttribute("data-engine", /three.js/);
    await expect(phone.locator(".device-fallback")).toBeHidden();
    return phone;
  }

  test("keeps the selected screen when the laptop finishes loading above CVee", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const pending = Promise.withResolvers<void>();
    await page.route(modelPath, async (route) => {
      await pending.promise;
      await route.continue();
    });
    const phone = await openPhone(page);
    await phone.getByRole("button", { name: "Next preview" }).click();
    await expect(phone.getByText("Task library")).toBeVisible();
    const position = () => phone.evaluate((el) => {
      const scroller = el.closest("[data-web-scroll-container]")!;
      return (scroller.getBoundingClientRect().top - el.getBoundingClientRect().top)
        / (el.clientHeight - scroller.clientHeight);
    });
    await expect.poll(position).toBeGreaterThan(0.2);
    const before = await position();
    pending.resolve();
    await expect(page.getByTestId("project-showcase")).toHaveAttribute("data-model-state", "ready");
    await expect.poll(position).toBeCloseTo(before, 3);
    await expect(phone.getByText("Task library")).toBeInViewport();
    await phone.getByRole("button", { name: "Next preview" }).click();
    await expect(phone.getByText("Saved jobs")).toBeInViewport();
  });

  test("keeps the scroll area at full size before hydration", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/_next/static/**/*.js*", route => route.abort());
    await page.goto("/#cvee");
    const scroller = page.locator("[data-web-scroll-container]");
    await expect(scroller).toHaveCSS("transform", "none");
  });

  test("rotates from the orange back and scrolls through the four app screens", async ({ page }, info) => {
    const phone = await openPhone(page);
    const canvas = phone.locator("canvas");
    await expect(canvas).toHaveAccessibleName(/iPhone 17 Pro Max/);
    await expect(canvas).toHaveAccessibleName(/Cosmic Orange/);
    await page.screenshot({ path: info.outputPath("cvee-back.png") });
    const scroll = async (progress: number) => {
      await phone.evaluate((el, progress) => {
        const scroller = el.closest("[data-web-scroll-container]")!;
        scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
          + progress * (el.clientHeight - scroller.clientHeight);
      }, progress);
    };
    await scroll(0.23);
    await expect(canvas).toHaveAccessibleName(/Task library/);
    // Check the rendered app, including the coral quick-capture card below the mascot.
    await expect.poll(async () => {
      const png = await page.screenshot({ scale: "css" });
      return canvas.evaluate(async (el, bytes) => {
        const image = new Image();
        image.src = "data:image/png;base64," + bytes;
        await image.decode();
        const ctx = document.createElement("canvas").getContext("2d")!;
        const box = el.getBoundingClientRect();
        ctx.drawImage(image, box.x + box.width * 0.4, box.y + box.height * 0.30,
          box.width * 0.2, box.height * 0.06, 0, 0, 24, 12);
        const pixels = ctx.getImageData(0, 0, 24, 12).data;
        let coral = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 210 && pixels[i + 1] > 70 && pixels[i + 1] < 145 && pixels[i + 2] < 150) coral++;
        }
        return coral > 24 * 12 / 2;
      }, png.toString("base64"));
    }).toBe(true);
    await page.screenshot({ path: info.outputPath("cvee-tasks.png") });
    await scroll(0.45);
    await expect(canvas).toHaveAccessibleName(/Saved jobs/);
    await scroll(0.68);
    await expect(canvas).toHaveAccessibleName(/Resume wizard/);
    await scroll(0.93);
    await expect(canvas).toHaveAccessibleName(/Job match report/);
    await expect(phone.getByRole("button", { name: "Next preview" })).toBeDisabled();
    await scroll(0);
    await expect(canvas).toHaveAccessibleName(/Cosmic Orange/);
  });

  test("keeps phone controls and the project source accessible on mobile", async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const phone = await openPhone(page);
    const next = phone.getByRole("button", { name: "Next preview" });
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.click();
    await expect(phone.getByText("Task library")).toBeVisible();
    await next.click();
    await expect(phone.getByText("Saved jobs")).toBeVisible();
    await phone.getByRole("button", { name: "Previous preview" }).click();
    await expect(phone.getByText("Task library")).toBeVisible();
    await page.screenshot({ path: info.outputPath("cvee-mobile.png") });
    await phone.getByRole("button", { name: "View details" }).click();
    const modal = page.getByRole("dialog", { name: "CVee" });
    await expect(modal.getByRole("link", { name: "Source Code" })).toHaveAttribute(
      "href", "https://github.com/Drei010/CVee-resumebuilder"
    );
    await expect(modal.getByText("SwiftUI")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
  });

  test("lets reduced-motion visitors browse screens without spinning", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const phone = await openPhone(page);
    await expect(phone.getByText("Task library")).toBeVisible();
    await phone.getByRole("button", { name: "Next preview" }).click();
    await expect(phone.getByText("Saved jobs")).toBeVisible();
    expect(await phone.evaluate((el) => el.clientHeight)).toBeLessThan(page.viewportSize()!.height * 1.3);
  });

  test("falls back only for CVee if its screen texture fails", async ({ page }, info) => {
    await page.route("**/projects/cvee/experience.webp", (route) => route.abort());
    await page.goto("/#cvee");
    const phone = page.locator("#cvee");
    await expect(phone).toHaveAttribute("data-model-state", "failed", { timeout: 15_000 });
    await expect(page.getByTestId("project-showcase")).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await expect(page.locator(".project-cards-fallback")).toBeHidden();
    await expect(phone.locator(".device-pin")).toBeHidden();
    await phone.getByRole("button", { name: "View details for CVee" }).click();
    await expect(page.getByRole("dialog", { name: "CVee" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("cvee-fallback.png") });
  });
});

test.describe("Enterprise SAP desktop", () => {
  async function openDesktop(page: Page) {
    await page.goto("/#sap");
    const desktop = page.locator("#sap");
    await expect(desktop).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await expect(desktop.locator("canvas")).toHaveAttribute("data-engine", /three.js/);
    await expect(desktop.locator(".device-fallback")).toBeHidden();
    await expect(desktop.getByRole("heading", { name: "UI5 Best Practice Lint" })).toBeInViewport();
    return desktop;
  }

  test("scrolls the monitor between SAP projects after CVee", async ({ page }, info) => {
    const desktop = await openDesktop(page);
    await expect(page.locator("#cvee + #sap")).toHaveCount(1);
    const canvas = desktop.locator("canvas");
    await expect(canvas).toHaveAccessibleName(/UI5 Best Practice Lint/);
    await expect(desktop.getByRole("link", { name: /View on npm/ })).toHaveAttribute(
      "href", "https://www.npmjs.com/package/ui5-bestpractice-lint"
    );
    await page.screenshot({ path: info.outputPath("sap-keyboard.png") });
    await desktop.getByRole("button", { name: "View details" }).click();
    const dialog = page.getByRole("dialog", { name: "UI5 Best Practice Lint" });
    await expect(dialog.getByRole("link", { name: "View on npm" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    const scroll = (progress: number) => desktop.evaluate((el, progress) => {
      const scroller = el.closest("[data-web-scroll-container]")!;
      scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
        + progress * (el.clientHeight - scroller.clientHeight);
    }, progress);
    await scroll(0.86);
    await expect(canvas).toHaveAccessibleName(/ChatbotUI5/);
    await expect(desktop.getByRole("heading")).toHaveText("ChatbotUI5");
    await expect(desktop.getByRole("link", { name: /View source/ })).toHaveAttribute(
      "href", "https://github.com/Drei010/ChatbotUI5"
    );
    await page.screenshot({ path: info.outputPath("sap-chatbot.png") });
    await scroll(0.4);
    await expect(canvas).toHaveAccessibleName(/UI5 Best Practice Lint/);
    await expect(desktop.getByRole("button", { name: "Previous SAP project" })).toBeDisabled();
  });

  test("keeps project controls usable on a small phone", async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const desktop = await openDesktop(page);
    const next = desktop.getByRole("button", { name: "Next SAP project" });
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(desktop.locator("canvas")).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("sap-mobile.png") });
    await next.click();
    await expect(desktop.getByRole("heading", { name: "ChatbotUI5" })).toBeInViewport();
    await expect(next).toBeDisabled();
    await desktop.getByRole("button", { name: "Previous SAP project" }).click();
    await expect(desktop.getByRole("heading", { name: "UI5 Best Practice Lint" })).toBeInViewport();
  });

  test("changes the screen without a scroll track for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const desktop = await openDesktop(page);
    expect(await desktop.evaluate((el) => el.clientHeight)).toBeLessThan(page.viewportSize()!.height * 1.2);
    await desktop.getByRole("button", { name: "Next SAP project" }).click();
    await expect(desktop.locator("canvas")).toHaveAccessibleName(/ChatbotUI5/);
  });

  test("shows only the SAP cards if a monitor texture fails", async ({ page }, info) => {
    await page.route("**/projects/sap/chatbot-ui5.webp", (route) => route.abort());
    await page.goto("/#sap");
    const desktop = page.locator("#sap");
    await expect(desktop).toHaveAttribute("data-model-state", "failed", { timeout: 20_000 });
    await expect(desktop.locator(".device-pin")).toBeHidden();
    await expect(desktop.getByRole("heading")).toHaveText(["UI5 Best Practice Lint", "ChatbotUI5"]);
    await expect(page.locator(".project-cards-fallback")).toBeHidden();
    await expect(page.locator("#cvee .device-fallback")).toBeHidden();
    await page.screenshot({ path: info.outputPath("sap-fallback.png") });
    await desktop.getByRole("button", { name: "View details for ChatbotUI5" }).click();
    await expect(page.getByRole("dialog", { name: "ChatbotUI5" })).toBeVisible();
  });
});
