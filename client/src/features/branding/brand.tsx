import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { logoUrl, useBranding } from './api';

const DEFAULT_NAME = 'RFID System';

/** Applies the organization's name and color to the page. */
export function BrandEffects() {
  const { data } = useBranding();
  useEffect(() => {
    if (!data) return;
    document.title = data.name;
    document.documentElement.style.setProperty('--brand', data.color);
    // Read by the script in index.html on the next visit
    localStorage.setItem('branding', JSON.stringify({ name: data.name, color: data.color }));
  }, [data]);
  return null;
}

export function BrandLogo({ className }: { className?: string }) {
  const { data } = useBranding();
  return <img src={logoUrl(data)} alt="" className={cn('object-contain', className)} />;
}

export function BrandName({ className }: { className?: string }) {
  const { data } = useBranding();
  return <span className={className}>{data?.name ?? DEFAULT_NAME}</span>;
}
