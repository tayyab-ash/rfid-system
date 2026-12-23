import axios, { isAxiosError, type InternalAxiosRequestConfig } from 'axios';

export type ApiErrorBody = {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
  requestId?: string;
};

/** Every failed call rejects with this, whether the API answered or not. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields: Record<string, string[]>;
  readonly requestId?: string;

  constructor(body: ApiErrorBody, status = 0) {
    super(body.message);
    this.name = 'ApiError';
    this.code = body.code;
    this.status = status;
    this.fields = body.fields ?? {};
    this.requestId = body.requestId;
  }
}

export const PORTAL_SIGNED_OUT = 'PORTAL_SIGNED_OUT';

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError<{ error?: ApiErrorBody }>(error) && error.response) {
    const { data, status } = error.response;
    return new ApiError(data?.error ?? { code: 'UNKNOWN', message: 'The server gave an unexpected answer.' }, status);
  }
  return new ApiError({ code: 'NETWORK', message: 'Could not reach the server. Check your connection and try again.' });
}

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? 'http://localhost:3009'}/api/v1`,
  withCredentials: true,
});

let refreshing: Promise<unknown> | null = null;

/** Parallel requests that fail together share one refresh call. */
export function refreshSession(): Promise<unknown> {
  refreshing ??= api.post('/auth/refresh').finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * Sent with changes, so the API does not announce them to the tab that made
 * them. Undefined while there is no live connection.
 */
export function setSocketId(id: string | undefined): void {
  for (const method of ['post', 'put', 'delete'] as const) {
    if (id) api.defaults.headers[method]['X-Socket-Id'] = id;
    else delete api.defaults.headers[method]['X-Socket-Id'];
  }
}

/** The self-service portal has sessions of its own, which have nothing to do with those of staff. */
const isPortal = (url: string): boolean => url === '/my' || url.startsWith('/my/');

/** Not "UNAUTHENTICATED", which would refresh or end the session of staff. */
class PortalSignedOutError extends ApiError {
  constructor({ message, status }: ApiError) {
    super({ code: PORTAL_SIGNED_OUT, message }, status);
  }
}

type RetriableConfig = InternalAxiosRequestConfig & { isRetry?: boolean };

/** Errors of file downloads arrive as a Blob, like the file would have. */
async function readBlobError(cause: unknown): Promise<void> {
  if (!isAxiosError(cause) || !(cause.response?.data instanceof Blob)) return;
  try {
    cause.response.data = JSON.parse(await cause.response.data.text());
  } catch {
    cause.response.data = undefined;
  }
}

api.interceptors.response.use(undefined, async (cause: unknown) => {
  await readBlobError(cause);
  const error = toApiError(cause);
  const url = isAxiosError(cause) ? cause.config?.url : undefined;
  if (error.code === 'UNAUTHENTICATED' && url && isPortal(url)) throw new PortalSignedOutError(error);
  const config = isAxiosError(cause) ? (cause.config as RetriableConfig | undefined) : undefined;
  const canRetry = error.code === 'UNAUTHENTICATED' && config && !config.isRetry && config.url !== '/auth/refresh';
  if (!canRetry) throw error;

  await refreshSession();
  config.isRetry = true;
  return api(config);
});
