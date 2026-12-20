import "server-only";
import { GetObjectCommand, paginateListObjectsV2, S3Client } from "@aws-sdk/client-s3";
import { z } from "zod";
import { projectsData } from "@/lib/data/projects";
import type { Project } from "@/lib/types";

const bucket = process.env.PROJECTS_S3_BUCKET;
const prefix = "selected-projects/";
const previewFile = "scroll.webp";
const s3 = new S3Client({ maxAttempts: 2 });
const slug = /^[a-zA-Z0-9_-]+$/;
const text = z.string().trim().min(1);
const link = z.url({ protocol: /^https?$/, normalize: true });
const manifest = z.object({
  title: text,
  description: text,
  thumbnail: z.string().regex(/^[\w-][\w. -]*\.(png|jpe?g|webp|avif)$/i),
  techStack: z.array(text).min(1),
  repoUrl: link.optional(),
  liveUrl: link.optional(),
}).refine((project) => project.repoUrl || project.liveUrl);

async function readManifest(id: string) {
  const { Body } = await s3.send(new GetObjectCommand({
    Bucket: bucket,
    Key: `${prefix}${id}/project.json`,
    Range: "bytes=0-65535",
  }), { abortSignal: AbortSignal.timeout(5000) });
  return manifest.parse(JSON.parse(await Body!.transformToString()));
}

async function listProjectFiles() {
  const images = new Map<string, string>();
  const ids: string[] = [];
  const pages = paginateListObjectsV2(
    { client: s3 }, { Bucket: bucket, Prefix: prefix }, { abortSignal: AbortSignal.timeout(5000) }
  );
  for await (const page of pages) {
    for (const { Key, ETag, Size } of page.Contents ?? []) {
      if (!Key || !Size) continue;
      const [id, file, extra] = Key.slice(prefix.length).split("/");
      if (!slug.test(id) || extra !== undefined) continue;
      if (file === "project.json") ids.push(id);
      else if (ETag) images.set(Key, ETag.replaceAll('"', ""));
    }
  }
  ids.sort((a, b) => a.localeCompare(b, "en"));
  return { ids, images };
}

export async function getSelectedProjects(): Promise<Project[]> {
  if (!bucket) return projectsData;

  try {
    const { ids, images } = await listProjectFiles();
    const results = await Promise.all(ids.map(async (id) => {
      try {
        const project = await readManifest(id);
        const version = images.get(`${prefix}${id}/${project.thumbnail}`);
        if (!version) throw new Error("Missing thumbnail");
        const preview = project.liveUrl && images.get(`${prefix}${id}/${previewFile}`);
        return {
          ...project,
          id,
          thumbnail: `/api/projects/${id}/${version}`,
          scrollPreview: preview ? `/api/projects/${id}/scroll-${preview}` : undefined,
        };
      } catch (error) {
        console.warn("Skipping selected project", id, error instanceof Error && error.name);
        return null;
      }
    }));
    const projects = results.filter((project) => project !== null);
    return projects.length ? projects : projectsData;
  } catch (error) {
    console.warn("Unable to list selected projects", error instanceof Error && error.name);
    return projectsData;
  }
}

export async function getProjectImage(id: string, version: string) {
  const match = /^(scroll-)?([a-f0-9]+(?:-\d+)?)$/i.exec(version);
  if (!bucket || !slug.test(id) || !match) return null;

  // Only the manifest thumbnail and the reserved preview file are public.
  const [, scroll, etag] = match;
  const { thumbnail, liveUrl } = await readManifest(id);
  if (scroll && !liveUrl) return null;
  const file = scroll ? previewFile : thumbnail;
  const { Body } = await s3.send(new GetObjectCommand({
    Bucket: bucket,
    Key: `${prefix}${id}/${file}`,
    IfMatch: `"${etag}"`,
  }), { abortSignal: AbortSignal.timeout(10000) });
  if (!Body) return null;

  const extension = file.split(".").pop()!.toLowerCase();
  return new Response(Body.transformToWebStream(), {
    headers: {
      "Content-Type": `image/${extension === "jpg" ? "jpeg" : extension}`,
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
