export const backendEnabled = document.querySelector('meta[name="club-backend"]')?.content === 'enabled';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const binary = body instanceof Blob;
  if (body !== undefined && !binary) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api${path}`, {
    method,
    headers,
    signal: signal ?? AbortSignal.timeout(15_000),
    credentials: 'same-origin',
    body: body === undefined || binary ? body : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new ApiError(result?.error || '暂时无法连接店铺服务。', response.status, result?.code);
  return result;
}

let guestRequest;

export function ensureCustomer() {
  guestRequest ??= api('/session/guest', { method: 'POST' }).finally(() => { guestRequest = undefined; });
  return guestRequest;
}
