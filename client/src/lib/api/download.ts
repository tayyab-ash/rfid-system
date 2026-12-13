import type { AxiosRequestConfig } from 'axios';
import { api } from './client';

/** Saves a file that needs a session, which a plain link could not refresh. */
export async function downloadFile(url: string, config: AxiosRequestConfig = {}): Promise<void> {
  const response = await api.request<Blob>({ ...config, url, responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(String(response.headers['content-disposition']))?.[1] ?? 'download';
  const address = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}
