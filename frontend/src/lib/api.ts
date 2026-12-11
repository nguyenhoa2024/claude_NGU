export interface ApiErrorShape {
  code: string;
  message: string;
  requestId?: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  requestId?: string;
  constructor(status: number, body: ApiErrorShape) {
    super(body.message);
    this.status = status;
    this.code = body.code;
    this.requestId = body.requestId;
  }
}

async function handle(res: Response) {
  const ct = res.headers.get('content-type') || '';
  if (!res.ok) {
    let body: any = {};
    if (ct.includes('application/json')) body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? { code: 'error', message: res.statusText });
  }
  if (ct.includes('application/json')) return res.json();
  return res.text();
}

const base = '/api';

export const api = {
  get: (path: string) => fetch(base + path, { credentials: 'include' }).then(handle),
  post: (path: string, data?: unknown) =>
    fetch(base + path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    }).then(handle),
  put: (path: string, data?: unknown) =>
    fetch(base + path, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    }).then(handle),
  del: (path: string) => fetch(base + path, { method: 'DELETE', credentials: 'include' }).then(handle),
  /** For file downloads (returns the raw URL for anchor download). */
  downloadUrl: (path: string) => base + path,
  /** Raw file upload (octet-stream) with real progress via XHR. */
  upload: (path: string, file: File, onProgress?: (pct: number) => void) =>
    new Promise<any>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const q = `${base + path}${path.includes('?') ? '&' : '?'}filename=${encodeURIComponent(file.name)}`;
      xhr.open('POST', q);
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = () => {
        let body: any = {};
        try { body = JSON.parse(xhr.responseText); } catch { /* non-json */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else reject(new ApiError(xhr.status, body.error ?? { code: 'error', message: xhr.statusText || 'Upload failed' }));
      };
      xhr.onerror = () => reject(new ApiError(0, { code: 'network', message: 'Network error' }));
      xhr.send(file);
    }),
};
