import { mkdir } from "node:fs/promises";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ids = process.argv.slice(2);
const Bucket = process.env.PROJECTS_S3_BUCKET;
if (!Bucket || !ids.length || ids.some((id) => !/^[a-zA-Z0-9_-]+$/.test(id))) {
  throw new Error("Set PROJECTS_S3_BUCKET and pass one or more project folder names.");
}
const s3 = new S3Client();
const browser = await chromium.launch();
try {
  for (const id of ids) {
    const folder = `selected-projects/${id}`;
    // Avoid long pinned sections and hidden entrance animations in a full-page capture.
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    try {
      const { Body } = await s3.send(new GetObjectCommand({
        Bucket, Key: `${folder}/project.json`, Range: "bytes=0-65535",
      }));
      const { liveUrl } = JSON.parse(await Body.transformToString());
      if (!liveUrl || !["https:", "http:"].includes(new URL(liveUrl).protocol)) {
        throw new Error("Missing or invalid liveUrl");
      }
      const response = await page.goto(liveUrl);
      if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
      await page.locator("h1").first().waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (image) => {
          image.loading = "eager";
          return image.decode();
        }));
      });
      if (await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)) {
        throw new Error("Page does not scroll");
      }
      const screenshot = await page.screenshot({ fullPage: true, animations: "disabled" });
      await mkdir(`out/${folder}`, { recursive: true });
      const path = `out/${folder}/scroll.webp`;
      const output = await sharp(screenshot)
        .resize(1024, 4096, { fit: "inside" })
        .webp({ quality: 88 })
        .toFile(path);
      console.log(`${id} → ${path} (${output.width} × ${output.height})`);
    } catch (error) {
      console.error(id, error.message);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  s3.destroy();
}
