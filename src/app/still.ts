/**
 * The still behind the door: the one frame the rear camera stopped on, kept on a canvas in
 * the page for the question and the verdict that follow (frames Q and V of spec section 5).
 * It never leaves the page, and it is wiped when the person is back on Home.
 */

/** `HTMLMediaElement.HAVE_CURRENT_DATA`: the first state in which a video has a frame to copy. */
const HAVE_CURRENT_DATA = 2;

/** Copies the frame the video is showing. Call it before the stream is let go. */
export function holdStill(video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null): void {
  if (video === null || canvas === null) return;
  if (video.readyState < HAVE_CURRENT_DATA || video.videoWidth === 0 || video.videoHeight === 0) return;
  const context = canvas.getContext('2d');
  if (context === null) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  context.drawImage(video, 0, 0);
  canvas.hidden = false;
}

/** Hides the still and frees its pixels. */
export function dropStill(canvas: HTMLCanvasElement | null): void {
  if (canvas === null) return;
  canvas.hidden = true;
  canvas.width = 0;
  canvas.height = 0;
}
