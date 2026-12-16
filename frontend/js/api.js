/**
 * Centralized NLAMS API client (vanilla ES6, zero dependencies).
 * Keeps CSRF token strictly in memory (never localStorage).
 */
(function initNlamsApi(global) {
  let csrfToken = null;
  let currentUser = null;

  function setSessionState(user, token) {
    currentUser = user || null;
    if (token !== undefined) csrfToken = token || null;
  }

  function getCsrfToken() {
    return csrfToken;
  }

  function getCurrentUser() {
    return currentUser;
  }

  async function request(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (options.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (csrfToken && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      headers.set('X-CSRF-Token', csrfToken);
    }

    const res = await fetch(`/api/v1${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: options.body
        ? isFormData
          ? options.body
          : JSON.stringify(options.body)
        : undefined
    });

    const contentType = res.headers.get('content-type') || '';
    if (options.rawResponse) {
      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        if (contentType.includes('application/json')) {
          const payload = await res.json().catch(() => null);
          if (payload && payload.error && payload.error.message) {
            errMsg = payload.error.message;
          }
        }
        const err = new Error(errMsg);
        err.status = res.status;
        throw err;
      }
      return res;
    }

    const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
    if (!res.ok) {
      const errObj = payload && payload.error ? payload.error : {};
      const err = new Error(errObj.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = errObj.code || 'REQUEST_FAILED';
      err.details = errObj.details || null;
      err.requestId = errObj.requestId || null;
      throw err;
    }
    return payload;
  }

  async function downloadWithAuth(path, fallbackFilename) {
    const res = await request(path, { rawResponse: true });
    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const match = /filename="([^"]+)"/i.exec(disp);
    const filename = match ? match[1] : fallbackFilename;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return filename;
  }

  global.NLAMS_API = {
    request,
    downloadWithAuth,
    setSessionState,
    getCsrfToken,
    getCurrentUser
  };
})(typeof window !== 'undefined' ? window : globalThis);
