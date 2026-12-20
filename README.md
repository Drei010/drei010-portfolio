# Andrei Kyle Hidalgo — Developer Portfolio

A tri-view developer portfolio built with Next.js, TypeScript, and Tailwind CSS: a web portfolio, an interactive CLI with an AI chatbot, and a Hill Climb Racing–style game mode.

## Features

- **Web View** — About, Services, Skills, Projects, and Contact sections.
- **CLI View** — Terminal-style commands with an AI-powered chatbot.
- **Game View** — Procedural terrain and vehicle physics built with Matter.js.

Game mode is a five-chapter journey through About, Services, Skills, Projects,
and Contact. Drive with the on-screen pedals or arrow/A/D keys. Discoveries stay
in Collection. The game and CLI use the built-in projects.
Use **Right car** to recover without losing discoveries. Runs reset on exit or replay.

The game loads only on entry, supports portrait and landscape, and stops drawing
while idle, complete, or backgrounded. Its canvas is capped at 2× density and three
million pixels. The preprocessed car sprite can be regenerated with
`node scripts/prepare-game-car.mjs` using the existing Sharp dependency.

## Tech Stack

Next.js (App Router) · TypeScript · React · Tailwind CSS · Matter.js · LangChain + Gemini · Vitest

## Getting Started

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The site works fully without any API keys — the AI chatbot is optional and only activates once a Gemini key is added.

## Environment Configuration

Copy `.env.example` to `.env` and add your own Gemini API key to enable the AI chatbot:

```dotenv
GOOGLE_API_KEY=your-key-here
```

Get a free key from [Google AI Studio](https://aistudio.google.com/app/apikey). Never commit `.env` — it's gitignored and read only on the server, never exposed to the browser.

## Publishing selected projects

Upload one folder per project inside
[drei-portfolio/selected-projects/](https://ap-southeast-2.console.aws.amazon.com/s3/buckets/drei-portfolio?region=ap-southeast-2&prefix=selected-projects%2F&tab=objects).
Use a unique folder name with letters, digits, hyphens or underscores. Folders
sort by name, so `06-trail-atlas` appears after `05-lucky-idea`.

1. Put a PNG, JPEG, WebP or AVIF thumbnail in the folder. A 16:10 image fits the laptop screen.
2. Save a `project.json` beside the image. Match the filename exactly and include at least one HTTP or HTTPS link. Omit whichever link is unavailable.

```json
{
  "title": "Trail Atlas",
  "description": "Plan and share mountain walks.",
  "thumbnail": "cover.webp",
  "techStack": ["Next.js", "TypeScript"],
  "repoUrl": "https://github.com/example/trail-atlas",
  "liveUrl": "https://example.org/trails"
}
```

3. In S3, open `selected-projects/`, choose **Upload → Add folder**, select
   `06-trail-atlas` and upload. To edit, replace files in that folder. To
   unpublish a project, remove its `project.json`.

The web section shows only valid S3 projects when any are available. Missing
images, invalid JSON and invalid links are skipped. If none qualify or S3 is
unavailable, the built-in projects appear. The production page refreshes in
the background on the first visit after 60 seconds. Reload after that refresh
to see changes. Uploading a project requires no code change or redeploy.

### Scrolling MacBook previews

For a project with a `liveUrl`, put a full-page capture named `scroll.webp`
beside `project.json` and keep the separate thumbnail. The MacBook scrolls
through the capture in either direction as visitors scroll the portfolio.
Missing, unreadable or short captures and reduced motion use the thumbnail.

Generate captures from the URLs in the S3 manifests with Playwright. Pass
the folder names of the sites you want to refresh.

```bash
node --env-file=.env.local scripts/capture-project-previews.mjs 02-bitescout 03-lutoko
```

Review the files under `out/selected-projects/`, then upload each
`scroll.webp` to its matching S3 folder. Repeat after the websites change.
Replacing a capture changes its versioned URL on the next portfolio refresh.
Remove the capture from S3 to switch back to the thumbnail.

### Server setup

Keep the bucket private. Set `PROJECTS_S3_BUCKET=drei-portfolio` and
`AWS_REGION=ap-southeast-2` in `.env.local` and separately in the hosting
environment. The server uses the [AWS SDK credential chain](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html).

On Vercel, scope the bucket and region to Production. Store `AWS_ACCESS_KEY_ID`
and `AWS_SECRET_ACCESS_KEY` as [sensitive Production variables](https://vercel.com/docs/environment-variables/reserved-environment-variables#use-aws-credentials-with-the-aws-sdk).
Leave `AWS_SESSION_TOKEN` unset for an IAM user's access key. Previews without
the S3 configuration show the built-in projects.

Grant [ListBucket limited by prefix](https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazon-s3-policy-keys.html)
on `arn:aws:s3:::drei-portfolio` with `s3:prefix` equal to `selected-projects/`
and [GetObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html)
on `arn:aws:s3:::drei-portfolio/selected-projects/*`. The app needs no write access.
Only upload content intended for display on the public portfolio.

Run `npm run test:s3` with the development server stopped to test the upload
workflow against a local S3 fixture using Chromium, WebKit and Firefox.

## Quality Checks

```bash
npm run check
```

Runs type checking, linting, tests, and a production build.

After a build, run `PLAYWRIGHT_PRODUCTION=1 npm run test:e2e` for the browser suite.
Game tests cover desktop Chromium/WebKit, iPhone and iPad in both orientations,
and mobile Chromium as an Android WebView approximation. Screenshots for ready,
discovery, rotated gameplay, and completion are saved in `test-results/`.
These are browser emulations; physical WKWebView host behavior still needs device testing.

Add your Gemini environment variables to the deployment project before enabling the AI chatbot in production.
