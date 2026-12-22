// The only place the front end talks to the API. The browser sends the
// session cookie by itself, so no user id is ever passed from here.

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message ?? 'Something went wrong. Please try again.');
    this.status = status; // 0 = the server could not be reached
    this.code = body?.error ?? 'unknown';
    this.fields = body?.fields ?? null; // { fieldName: 'message under the field' }
  }
}

/**
 * @param {string} path    e.g. '/api/requests'
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {object} [options.json]  sent as JSON
 * @param {FormData} [options.form] sent as multipart (file uploads)
 * @param {AbortSignal} [options.signal] stops waiting, e.g. AbortSignal.timeout(12000)
 */
export async function api(path, { method = 'GET', json, form, signal } = {}) {
  const init = { method, credentials: 'same-origin', headers: {}, signal };
  if (json !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  } else if (form) {
    init.body = form; // the browser sets the multipart boundary itself
  }

  let response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, { error: 'offline', message: "Can't reach ArchMakers. Check your connection and try again." });
  }

  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (!body) {
      throw new ApiError(response.status, { error: 'server_error', message: 'The server is not responding properly. Please try again in a moment.' });
    }
    throw new ApiError(response.status, body);
  }
  return body;
}
