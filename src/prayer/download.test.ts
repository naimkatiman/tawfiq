import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DownloadError, download } from './download';

/** Stands in for XMLHttpRequest: records what was asked and lets the test play the answer. */
class FakeRequest {
  static last: FakeRequest | null = null;
  responseType = '';
  response: unknown = null;
  status = 0;
  opened: { method: string; url: string } | null = null;
  sent = false;
  onprogress: ((event: { readonly loaded: number }) => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;

  constructor() {
    FakeRequest.last = this;
  }
  open(method: string, url: string): void {
    this.opened = { method, url };
  }
  send(): void {
    this.sent = true;
  }
}

function begin(url = '/models/pose_landmarker_lite.task') {
  const seen: number[] = [];
  const result = download(url, (loaded) => seen.push(loaded));
  const request = FakeRequest.last;
  if (request === null) throw new Error('No request was made');
  return { result, request, seen };
}

describe('download', () => {
  beforeEach(() => {
    FakeRequest.last = null;
    vi.stubGlobal('XMLHttpRequest', FakeRequest);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for the path with a GET and wants the bytes back', () => {
    const { request } = begin('/mediapipe/1.2.3/vision_wasm_internal.wasm');
    expect(request.opened).toEqual({ method: 'GET', url: '/mediapipe/1.2.3/vision_wasm_internal.wasm' });
    expect(request.responseType).toBe('arraybuffer');
    expect(request.sent).toBe(true);
  });

  it('reports the bytes as they arrive and resolves with the body', async () => {
    const { result, request, seen } = begin();
    request.onprogress?.({ loaded: 100 });
    request.onprogress?.({ loaded: 250 });
    request.status = 200;
    request.response = new ArrayBuffer(300);
    request.onload?.();
    const body = await result;
    expect(body.byteLength).toBe(300);
    expect(seen).toEqual([100, 250, 300]);
  });

  it('fails on a status that is not 200, and says which', async () => {
    const { result, request } = begin();
    request.status = 404;
    request.response = new ArrayBuffer(9);
    request.onload?.();
    await expect(result).rejects.toMatchObject({ name: 'DownloadError', reason: 'status', status: 404 });
  });

  it('fails when the answer is 200 with no body', async () => {
    const { result, request } = begin();
    request.status = 200;
    request.response = null;
    request.onload?.();
    await expect(result).rejects.toMatchObject({ reason: 'status', status: 200 });
  });

  it('fails when the network does, as when the phone is offline', async () => {
    const { result, request } = begin();
    request.onerror?.();
    await expect(result).rejects.toMatchObject({ reason: 'network' });
  });

  it('fails when the request is aborted or times out', async () => {
    const aborted = begin();
    aborted.request.onabort?.();
    await expect(aborted.result).rejects.toMatchObject({ reason: 'aborted' });

    const timedOut = begin();
    timedOut.request.ontimeout?.();
    await expect(timedOut.result).rejects.toMatchObject({ reason: 'timeout' });
  });

  it('rejects with a DownloadError that names the path', async () => {
    const { result, request } = begin('/models/pose_landmarker_lite.task');
    request.onerror?.();
    const error: unknown = await result.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DownloadError);
    expect((error as DownloadError).url).toBe('/models/pose_landmarker_lite.task');
  });

  it('refuses anything that is not a path on this origin, and makes no request for it', async () => {
    for (const url of ['https://example.com/model.task', '//example.com/model.task', '/\\example.com/model.task', 'models/x.task', '']) {
      FakeRequest.last = null;
      const result = download(url, () => undefined);
      await expect(result, url).rejects.toMatchObject({ reason: 'refused' });
      expect(FakeRequest.last, url).toBeNull();
    }
  });
});
