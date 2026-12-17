import { getProjectImage } from "@/lib/projects/s3";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; version: string }> }
) {
  const { id, version } = await params;
  try {
    const image = await getProjectImage(id, version);
    if (image) return image;
  } catch (error) {
    console.warn("Unable to load selected project image", id, error instanceof Error && error.name);
  }
  return new Response(null, { status: 404 });
}
