import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  workers: 1,
  projects: (["chromium", "webkit", "firefox"] as const).map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  use: { baseURL, screenshot: "only-on-failure" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    cwd: "../..",
    url: baseURL + "/robots.txt",
    env: {
      PROJECTS_S3_BUCKET: "portfolio-test",
      AWS_ENDPOINT_URL_S3: "http://127.0.0.1:3101",
      AWS_REGION: "ap-southeast-2",
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
    },
  },
});
