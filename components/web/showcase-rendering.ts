import { ImageLoader, SRGBColorSpace, Texture } from "three";

// Keep a 2× drawing buffer on high-density phones, including after rotation.
export function renderSize(cssPixels: number, limit: number, minimumScale = 1.75) {
  const scale = Math.min(2, Math.max(minimumScale, window.devicePixelRatio));
  return Math.min(limit, Math.round(cssPixels * scale));
}

export function smallScreen() {
  return Math.min(window.innerWidth, window.innerHeight) <= 600;
}

export async function loadScreens(images: string[], signal: AbortSignal) {
  const loader = new ImageLoader();
  const compact = smallScreen();
  return Promise.all(images.map(async (src) => {
    const image = await loader.loadAsync(src);
    signal.throwIfAborted();
    const texture = new Texture<HTMLImageElement | HTMLCanvasElement>(image);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    // Downsample before upload so the full-size texture and mipmaps never reach the GPU.
    if (compact && longest > 1024) {
      const surface = document.createElement("canvas");
      surface.width = Math.round(image.naturalWidth * 1024 / longest);
      surface.height = Math.round(image.naturalHeight * 1024 / longest);
      surface.getContext("2d")!.drawImage(image, 0, 0, surface.width, surface.height);
      texture.image = surface;
    }
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }));
}
