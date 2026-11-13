/**
 * Automatic image preparation for uploaded photographs.
 *
 * Every uploaded photo is normalised before it enters the workflow:
 *  - EXIF orientation is baked into the pixels (so the DOM, canvas and
 *    MediaPipe all agree on the same orientation);
 *  - oversized smartphone photos are downscaled to a working resolution;
 *  - the result is re-encoded as high-quality JPEG.
 *
 * This module intentionally knows nothing about landmarks, measurements or
 * storage — it only produces a normalised data URL.
 */

/** Longest side of the working image, in pixels. */
export const MAX_WORKING_EDGE = 2048;
/** JPEG quality used for the normalised working image. */
export const WORKING_JPEG_QUALITY = 0.88;

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png"];

export const IMAGE_PREPARATION_FAILED =
  "The selected image could not be processed. Please choose another photograph.";

export type PreparedImage = {
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
  /** Original file size in bytes, for diagnostics/logging only. */
  originalBytes: number;
  /** Approximate normalised size in bytes. */
  preparedBytes: number;
};

export function isAcceptedImageFile(file: File): boolean {
  if (ACCEPTED_IMAGE_TYPES.includes(file.type)) return true;
  // Some Android/iOS pickers hand over an empty MIME type.
  return /\.(jpe?g|png)$/i.test(file.name);
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

/**
 * Decode with EXIF orientation already applied.
 *
 * `createImageBitmap(..., { imageOrientation: "from-image" })` is supported by
 * all current browsers and is the only decode path that guarantees the pixel
 * buffer matches what the user saw in their camera roll. The <img> fallback is
 * for older engines, where browsers still auto-apply EXIF for `img` decoding.
 */
async function decodeOriented(
  file: File,
): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // fall through to the <img> decoder
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode failed"));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function targetSize(width: number, height: number) {
  const longest = Math.max(width, height);
  if (longest <= MAX_WORKING_EDGE) return { width, height, scaled: false };
  const ratio = MAX_WORKING_EDGE / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    scaled: true,
  };
}

function approxBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.round((base64.length * 3) / 4);
}

/**
 * Normalise an uploaded photograph. Throws when the image cannot be decoded or
 * re-encoded; callers surface {@link IMAGE_PREPARATION_FAILED}.
 */
export async function prepareImageFile(file: File): Promise<PreparedImage> {
  const decoded = await decodeOriented(file);
  try {
    const { width, height } = decoded;
    if (!width || !height) throw new Error("empty image");

    const target = targetSize(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // Flatten onto white so PNG transparency never becomes black in JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);

    const dataUrl = canvas.toDataURL("image/jpeg", WORKING_JPEG_QUALITY);
    if (!dataUrl.startsWith("data:image/jpeg")) throw new Error("encode failed");

    const prepared = approxBytes(dataUrl);
    // Never make a small, already-efficient photo bigger.
    if (!target.scaled && file.size > 0 && prepared > file.size && isAcceptedImageFile(file)) {
      const original = await readAsDataUrl(file);
      return {
        dataUrl: original,
        fileName: file.name,
        width,
        height,
        originalBytes: file.size,
        preparedBytes: approxBytes(original),
      };
    }

    return {
      dataUrl,
      fileName: file.name,
      width: target.width,
      height: target.height,
      originalBytes: file.size,
      preparedBytes: prepared,
    };
  } finally {
    decoded.release();
  }
}
