/**
 * How bright the camera frame is, for the brightness condition of the framing check. Both
 * papers that tried this on a prayer lost the body in a dim room (research T A.6), so the
 * check asks for light before it asks for anything else.
 */

const RGBA_CHANNELS = 4;
const CHANNEL_MAX = 255;
/** Rec. 709 luma weights, applied to the gamma-encoded channels as the frame holds them. */
const LUMA_WEIGHTS = { red: 0.2126, green: 0.7152, blue: 0.0722 } as const;

/** Mean luma of RGBA pixels, 0 black to 1 white. Null for a frame with no pixels. */
export function meanLuma(rgba: Uint8ClampedArray): number | null {
  const pixels = Math.floor(rgba.length / RGBA_CHANNELS);
  if (pixels === 0) return null;
  let sum = 0;
  for (let offset = 0; offset < pixels * RGBA_CHANNELS; offset += RGBA_CHANNELS) {
    sum +=
      LUMA_WEIGHTS.red * (rgba[offset] ?? 0) +
      LUMA_WEIGHTS.green * (rgba[offset + 1] ?? 0) +
      LUMA_WEIGHTS.blue * (rgba[offset + 2] ?? 0);
  }
  return sum / (pixels * CHANNEL_MAX);
}

/** Side of the square the frame is shrunk to before it is read. The mean needs no more than this. */
const LUMA_GRID = 16;
let surface: CanvasRenderingContext2D | null = null;

function lumaSurface(): CanvasRenderingContext2D | null {
  if (surface !== null) return surface;
  const canvas = document.createElement('canvas');
  canvas.width = LUMA_GRID;
  canvas.height = LUMA_GRID;
  surface = canvas.getContext('2d', { willReadFrequently: true });
  return surface;
}

/**
 * Mean luma of the current frame of `video`, 0 to 1. Null when there is no frame or no
 * surface to read it on; `reduceFraming` then keeps its last sample. The frame is drawn to a
 * canvas that is never attached to the page and is read back at once.
 */
export function sampleLuma(video: HTMLVideoElement): number | null {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return null;
  const context = lumaSurface();
  if (context === null) return null;
  try {
    context.drawImage(video, 0, 0, LUMA_GRID, LUMA_GRID);
    return meanLuma(context.getImageData(0, 0, LUMA_GRID, LUMA_GRID).data);
  } catch {
    // A video between two streams can refuse to be drawn. That is one tick without a sample, not a fault.
    return null;
  }
}
