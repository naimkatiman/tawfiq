/**
 * Downloads one self-hosted file and reports its bytes as they arrive.
 *
 * It uses XMLHttpRequest because that is the request that reports progress without holding a
 * stream open, and it only ever asks this origin for a path: nothing is sent but the GET.
 * The pose runtime would fetch these same files by itself; asking first is what lets screen
 * S23 move the door by the bytes that have really arrived.
 */

export type DownloadFailure = 'refused' | 'status' | 'network' | 'aborted' | 'timeout';

export class DownloadError extends Error {
  override readonly name = 'DownloadError';
  readonly url: string;
  readonly reason: DownloadFailure;
  /** The HTTP status, when the server answered. */
  readonly status: number | null;

  constructor(url: string, reason: DownloadFailure, status: number | null = null) {
    super(`Download of ${url} failed: ${reason}${status === null ? '' : ` ${status}`}`);
    this.url = url;
    this.reason = reason;
    this.status = status;
  }
}

const HTTP_OK = 200;
/** A path on this origin. Two leading slashes, or a slash and a backslash, would name another host. */
const OWN_PATH = /^\/(?![/\\])/;

export function download(url: string, onBytes: (loaded: number) => void): Promise<ArrayBuffer> {
  if (!OWN_PATH.test(url)) return Promise.reject(new DownloadError(url, 'refused'));

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', url);
    request.responseType = 'arraybuffer';
    request.onprogress = (event) => onBytes(event.loaded);
    request.onload = () => {
      const body: unknown = request.response;
      if (request.status !== HTTP_OK || !(body instanceof ArrayBuffer)) {
        reject(new DownloadError(url, 'status', request.status));
        return;
      }
      onBytes(body.byteLength);
      resolve(body);
    };
    request.onerror = () => reject(new DownloadError(url, 'network'));
    request.onabort = () => reject(new DownloadError(url, 'aborted'));
    request.ontimeout = () => reject(new DownloadError(url, 'timeout'));
    request.send();
  });
}
