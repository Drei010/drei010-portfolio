import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const claims = Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600 })).toString("base64url");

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
      PROJECTS_S3_ROLE_ARN: "arn:aws:iam::000000000000:role/test-reader",
      VERCEL_OIDC_TOKEN: `test.${claims}.test`,
      AWS_ENDPOINT_URL_STS: "http://127.0.0.1:3101",
    },
  },
});
