import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import sharp from "sharp";
import { projectsData } from "../../lib/data/projects";

const project = {
  title: "BiteScout Preview",
  description: "Find restaurants near you.",
  thumbnail: "cover.jpg",
  techStack: ["TypeScript", "React"],
  repoUrl: "https://github.com/example/bitescout",
  liveUrl: "https://example.org/restaurants",
};
const cover = readFileSync("public/projects/bitescout.jpg");

async function serveProjects(files: Map<string, string | Buffer>) {
  const etag = (key: string) => key.endsWith("scroll.webp") ? '"112233"' : '"aabbcc"';
  const s3 = createServer((req, res) => {
    const url = new URL(req.url!, "http://127.0.0.1");
    if (url.searchParams.get("prefix") === "selected-projects/") {
      const items = Array.from(files, ([key, body]) =>
        `<Contents><Key>selected-projects/${key}</Key><Size>${body.length}</Size><ETag>${etag(key)}</ETag></Contents>`
      );
      res.setHeader("Content-Type", "application/xml");
      return res.end(`<ListBucketResult>${items.join("")}</ListBucketResult>`);
    }
    const key = url.pathname.split("/selected-projects/")[1];
    const body = files.get(key);
    if (!body || (Buffer.isBuffer(body) && req.headers["if-match"] !== etag(key))) {
      return res.writeHead(404).end();
    }
    res.end(body);
  });
  s3.listen(3101, "127.0.0.1");
  await once(s3, "listening");
  return s3;
}

test("replaces built-in projects only when a complete S3 project is available", async ({ page, request }, testInfo) => {
  test.setTimeout(90_000);
  const files = new Map<string, string | Buffer>([
    ["bad/project.json", "invalid JSON"],
    ["unsafe/project.json", JSON.stringify({ ...project, repoUrl: "javascript:alert(1)" })],
    ["unsafe/cover.jpg", cover],
    ["01-preview/project.json", JSON.stringify(project)],
  ]);
  const s3 = await serveProjects(files);
  try {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/");
    const section = page.locator("#projects");
    const cards = section.locator(".project-cards-fallback article");
    const laptop = section.getByTestId("project-showcase");
    await expect(cards).toHaveCount(projectsData.length);
    await expect(laptop).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await expect(laptop.locator("article")).toHaveCount(projectsData.length);
    await section.evaluate((el) => el.scrollIntoView());
    await expect(cards.first()).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath("incomplete-upload.png") });

    files.set("01-preview/cover.jpg", cover);
    await page.reload();
    await expect(cards).toHaveCount(1);
    await expect(section.getByText("4 builds", { exact: true })).toBeVisible();
    await expect(section.locator("#cvee h3").first()).toHaveText("CVee");
    await expect(section.locator("#sap h3").first()).toHaveText("UI5 Best Practice Lint");
    await expect(section.locator(".project-showcase-panel h3")).toHaveText(project.title);
    await expect(laptop).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await laptop.evaluate((el) => {
      el.scrollIntoView();
      const scroller = el.closest("[data-web-scroll-container]")!;
      scroller.scrollBy(0, (el.clientHeight - scroller.clientHeight) * 0.85);
    });
    await expect(laptop.locator("canvas")).toHaveAttribute("data-lid", "1");
    await expect(laptop.locator("canvas")).toHaveAttribute("data-thumbnail-visible", "true");
    await expect(laptop.locator("canvas")).toHaveAttribute("data-preview-progress", "");
    await page.screenshot({ path: testInfo.outputPath("s3-laptop.png") });
    await laptop.locator("canvas").dispatchEvent("webglcontextlost");
    await expect(cards.getByRole("heading")).toHaveText(project.title);
    await expect(cards).toContainText(project.description);
    await cards.scrollIntoViewIfNeeded();
    await expect.poll(() => cards.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await cards.getByRole("button").click();
    const dialog = page.getByRole("dialog", { name: project.title });
    for (const tech of project.techStack) await expect(dialog.getByText(tech)).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Live Demo" })).toHaveAttribute("href", project.liveUrl);
    await expect(dialog.getByRole("link", { name: "Source Code" })).toHaveAttribute("href", project.repoUrl);
    await expect(dialog).toHaveCSS("opacity", "1");
    await page.screenshot({ path: testInfo.outputPath("s3-project.png") });
    expect((await request.get("/api/projects/01-preview/deadbeef")).status()).toBe(404);

    files.set("00-first/project.json", JSON.stringify({ ...project, title: "First project" }));
    files.set("00-first/cover.jpg", cover);
    await page.reload();
    await expect(laptop.locator("article h3")).toHaveText(["First project", project.title]);
    await expect(cards.locator("h3")).toHaveText(["First project", project.title]);
  } finally {
    s3.close();
    s3.closeAllConnections();
  }
});

test("scrolls the S3 capture in both directions and keeps the cover as backup", async ({ page, request }, info) => {
  test.setTimeout(90_000);
  const bands = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="600">
    <path fill="red" d="M0 0h320v200H0z"/><path fill="lime" d="M0 200h320v200H0z"/>
    <path fill="blue" d="M0 400h320v200H0z"/></svg>`)).webp({ lossless: true }).toBuffer();
  const nextCover = await sharp({ create: { width: 320, height: 200, channels: 3, background: "yellow" } }).png().toBuffer();
  const files = new Map<string, string | Buffer>([
    ["demo/project.json", JSON.stringify(project)], ["demo/cover.jpg", cover], ["demo/scroll.webp", bands],
    ["next/project.json", JSON.stringify({ ...project, title: "Next project", thumbnail: "next.png" })],
    ["next/next.png", nextCover],
  ]);
  const s3 = await serveProjects(files);
  const root = page.getByTestId("project-showcase");
  const canvas = root.locator("canvas");
  const scroll = (progress: number) => root.evaluate((el, progress) => {
    const scroller = el.closest("[data-web-scroll-container]")!;
    const distance = el.clientHeight - el.querySelector(".project-showcase-pin")!.clientHeight;
    scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + progress * distance;
  }, progress);
  const open = async () => {
    await page.goto("/");
    await expect(root).toHaveAttribute("data-model-state", "ready", { timeout: 20_000 });
    await scroll(0.15);
    await expect(canvas).toHaveAttribute("data-lid", "1");
    await expect(canvas).toHaveAttribute("data-thumbnail-visible", "true");
  };
  try {
    const path = "/api/projects/demo/scroll-112233";
    const response = await request.get(path);
    expect(response.headers()["content-type"]).toBe("image/webp");
    expect(await response.body()).toEqual(bands);
    expect((await request.get("/api/projects/demo/scroll-aabbcc")).status()).toBe(404);
    await open();
    for (const [name, position, color] of [
      ["top", 0.15, [255, 0, 0]], ["middle", 0.3, [0, 255, 0]],
      ["bottom", 0.47, [0, 0, 255]], ["closing", 0.55, [0, 0, 255]],
      ["opening", 0.77, [255, 255, 0]], ["reverse", 0.15, [255, 0, 0]],
    ] as const) {
      await scroll(position);
      if (name === "closing") {
        await expect.poll(() => canvas.getAttribute("data-lid").then(Number)).toBeLessThan(0.9);
      }
      await expect.poll(async () => {
        const box = (await canvas.boundingBox())!;
        const x = Math.round(box.x + box.width * 0.5);
        const y = Math.round(box.y + box.height * 0.45);
        const pixel = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
        return Array.from(await sharp(pixel).removeAlpha().raw().toBuffer());
      }).toEqual(color);
      if (name === "opening") expect(Number(await canvas.getAttribute("data-lid"))).toBeLessThan(1);
      await page.screenshot({ path: info.outputPath(`scroll-${name}.png`) });
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(canvas).toHaveAttribute("data-preview-progress", "");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**" + path, (route) => route.abort());
    const failed = page.waitForEvent("requestfailed", req => req.url().endsWith(path));
    await open();
    await failed;
    await expect(canvas).toHaveAttribute("data-preview-progress", "");
    await page.screenshot({ path: info.outputPath("scroll-fallback.png") });
  } finally {
    s3.close();
    s3.closeAllConnections();
  }
});
