"use client";

/**
 * Loads an HTMLImageElement cleanly from a URL or data URL.
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Compresses an uploaded image file to a bounded base64 data URL (max 1024px)
 * so AI endpoints and browser storage remain snappy.
 */
export async function fileToResizedDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.88
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Client-side border flood-fill + soft alpha feathering background remover.
 * Works best on studio/solid/clean backdrops (like our ghost-mannequin garments
 * and photographed wardrobe items on light walls or beds).
 * Preserves interior white details (like ivory embroidery or white shirts) by
 * ONLY removing connected border pixels matching the corner background color!
 */
export async function removeGarmentBackgroundToCanvas(
  src: string,
  tolerance = 36
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(src);
  const maxDim = 768;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Check if image already has significant alpha transparency
  let transparentCorners = 0;
  const cornerCoords = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
  ];
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] < 20) transparentCorners++;
  }
  if (transparentCorners >= 3) {
    return canvas;
  }

  // Sample corner average background color
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let samples = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * w + cx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
    samples++;
  }
  bgR /= samples;
  bgG /= samples;
  bgB /= samples;

  // BFS flood-fill starting from all 4 edges so interior highlights aren't punched out
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const colorDist = (pixelIndex: number) => {
    const i = pixelIndex * 4;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const enqueueIfBg = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    visited[p] = 1;
    if (colorDist(p) <= tolerance) {
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x < w - 1) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y < h - 1) enqueueIfBg(x, y + 1);
  }

  // Apply transparent alpha + 1px anti-aliased feather along garment silhouette
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (bgMask[p]) {
        data[i + 3] = 0;
      } else {
        // Check 4-neighbors to softly feather silhouette edges
        const nearBg =
          (x > 0 && bgMask[p - 1]) ||
          (x < w - 1 && bgMask[p + 1]) ||
          (y > 0 && bgMask[p - w]) ||
          (y < h - 1 && bgMask[p + w]);
        if (nearBg) {
          const dist = colorDist(p);
          const feather = Math.min(1, Math.max(0.25, (dist - tolerance * 0.6) / 48));
          data[i + 3] = Math.round(data[i + 3] * feather);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export async function removeGarmentBackgroundDataUrl(
  src: string,
  tolerance = 38
): Promise<string> {
  const canvas = await removeGarmentBackgroundToCanvas(src, tolerance);
  return canvas.toDataURL("image/png");
}
