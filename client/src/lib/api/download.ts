import { api } from './client';

/** Saves a file that needs a session, which a plain link could not refresh. */
export async function downloadFile(path: string, params?: object): Promise<void> {
  const response = await api.get<Blob>(path, { params, responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(String(response.headers['content-disposition']))?.[1] ?? 'download';
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
