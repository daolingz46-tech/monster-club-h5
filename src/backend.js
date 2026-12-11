export const backendEnabled = document.querySelector('meta[name="club-backend"]')?.content === 'enabled';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isConnectionFailure(error) {
  return error?.code === 'network_error' || error?.code === 'request_timeout' || error?.code === 'invalid_response' || error?.status >= 500;
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const binary = body instanceof Blob;
  if (body !== undefined && !binary) headers['Content-Type'] = 'application/json';
  const payload = body === undefined || binary ? body : JSON.stringify(body);
  const read = method === 'GET';

  async function request() {
    let response;
    let result;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers,
        signal: signal ?? AbortSignal.timeout(read ? 9000 : 15_000),
        credentials: 'same-origin',
        body: payload,
      });
      result = await response.json();
    } catch (error) {
      if (signal?.aborted && error.name !== 'TimeoutError') throw error;
      if (error.name === 'TimeoutError') throw new ApiError('连接店铺超时，请重试。', 0, 'request_timeout');
      if (error.name === 'SyntaxError' && response) {
        throw new ApiError('店铺暂时无法返回结果，请重试。', response.status, 'invalid_response');
      }
      throw new ApiError('与店铺的连接中断，请重试。', 0, 'network_error');
    }
    if (!response.ok || !result) throw new ApiError(result?.error || '暂时无法连接店铺服务。', response.status, result?.code ?? 'invalid_response');
    return result;
  }

  try { return await request(); }
  catch (error) {
    if (!read || signal?.aborted || !isConnectionFailure(error) || navigator.onLine === false) throw error;
    await new Promise(resolve => setTimeout(resolve, 350));
    return request();
  }
}

let guestRequest;

export function ensureCustomer() {
  guestRequest ??= api('/session/guest', { method: 'POST' }).finally(() => { guestRequest = undefined; });
  return guestRequest;
}
