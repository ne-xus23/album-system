import { handleMockRequest, handleMockUpload } from './mockData';
import type { Category, UploadResult } from './types';

export interface ApiRequestOptions {
  readonly skipAuthRedirect?: boolean;
}

export type ApiError = Error & { code?: number };

type UnauthorizedHandler = (message: string) => void;

const AUTH_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot',
  '/api/auth/forgot/code',
]);

let demoSticky = false;
let unauthorizedHandler: UnauthorizedHandler | null = null;

function hasDemoParam(raw: string): boolean {
  return /[?&]demo=1(?:&|$)/.test(raw);
}

export function isDemoMode(): boolean {
  if (demoSticky) return true;
  if (typeof window === 'undefined') return false;
  if (
    window.location.protocol === 'file:' ||
    window.location.hostname.endsWith('.github.io') ||
    hasDemoParam(window.location.search) ||
    hasDemoParam(window.location.hash)
  ) {
    demoSticky = true;
    return true;
  }
  return false;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function isUnauthorizedError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as ApiError).code === 401;
}

function makeApiError(message: string, code?: number): ApiError {
  const err = new Error(message) as ApiError;
  if (code !== undefined) err.code = code;
  return err;
}

function maybeNotifyUnauthorized(url: string, message: string, options?: ApiRequestOptions): void {
  if (options?.skipAuthRedirect) return;
  const pathOnly = url.split('?')[0];
  if (AUTH_EXEMPT_PATHS.has(pathOnly)) return;
  unauthorizedHandler?.(message);
}

export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  body?: Record<string, unknown>,
  options?: ApiRequestOptions,
): Promise<T> {
  if (isDemoMode()) {
    try {
      return await handleMockRequest<T>(method, url, body);
    } catch (e) {
      if (isUnauthorizedError(e)) {
        const msg = e instanceof Error ? e.message : '登录已过期，请重新登录';
        maybeNotifyUnauthorized(url, msg, options);
      }
      throw e;
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e instanceof TypeError) {
      throw new Error('无法连接服务器，请确认后端已启动');
    }
    throw e;
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (res.status === 401) {
      const msg = '登录已过期，请重新登录';
      maybeNotifyUnauthorized(url, msg, options);
      throw makeApiError(msg, 401);
    }
    if (res.status >= 500 || res.status === 0) {
      throw new Error('无法连接服务器，请确认后端已启动');
    }
    throw makeApiError(`服务器返回了 ${res.status}`, res.status);
  }

  const json = (await res.json()) as { code: number; message?: string; data: T };
  if (res.status === 401 || json.code === 401) {
    const msg = json.message || '登录已过期，请重新登录';
    maybeNotifyUnauthorized(url, msg, options);
    throw makeApiError(msg, 401);
  }
  if (!res.ok || json.code !== 0) {
    throw makeApiError(json.message || '请求失败', json.code || res.status);
  }
  return json.data;
}

export async function apiUpload(
  albumId: number,
  files: readonly File[],
  onProgress?: (pct: number) => void,
): Promise<UploadResult> {
  const url = `/api/albums/${albumId}/photos`;
  if (isDemoMode()) {
    try {
      return await handleMockUpload(albumId, files, onProgress);
    } catch (e) {
      if (isUnauthorizedError(e)) {
        const msg = e instanceof Error ? e.message : '登录已过期，请重新登录';
        maybeNotifyUnauthorized(url, msg);
      }
      throw e;
    }
  }

  return new Promise((resolve, reject) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onerror = () => {
      reject(new Error('无法连接服务器，请确认后端已启动'));
    };
    xhr.onload = () => {
      let json: { code: number; message?: string; data: UploadResult } | null = null;
      try {
        json = JSON.parse(xhr.responseText) as { code: number; message?: string; data: UploadResult };
      } catch {
        json = null;
      }

      if (xhr.status === 401 || json?.code === 401) {
        const msg = json?.message || '登录已过期，请重新登录';
        maybeNotifyUnauthorized(url, msg);
        reject(makeApiError(msg, 401));
        return;
      }

      if (!json) {
        if (xhr.status >= 500 || xhr.status === 0) {
          reject(new Error('无法连接服务器，请确认后端已启动'));
        } else {
          reject(new Error(`上传失败 (${xhr.status})`));
        }
        return;
      }

      if (xhr.status >= 400 || json.code !== 0) {
        reject(makeApiError(json.message || '上传失败', json.code || xhr.status));
        return;
      }
      resolve(json.data);
    };
    xhr.send(form);
  });
}

export function requestForgotCode(email: string): Promise<null> {
  return apiRequest<null>('POST', '/api/auth/forgot/code', { email });
}

export function forgotPassword(email: string, code: string, newPassword: string): Promise<null> {
  return apiRequest<null>('POST', '/api/auth/forgot', { email, code, newPassword });
}

export function updateCategory(
  id: number,
  payload: { name: string; sortNo: number },
): Promise<Category> {
  return apiRequest<Category>('PUT', `/api/admin/categories/${id}`, payload);
}

export function formatBytes(n?: number | null): string {
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDateShort(s?: string | null): string {
  if (!s) return '';
  return s.replace('T', ' ').slice(0, 10).replace(/-/g, '.');
}

export function formatDateTime(s?: string | null): string {
  if (!s) return '';
  return s.replace('T', ' ').slice(0, 16);
}
