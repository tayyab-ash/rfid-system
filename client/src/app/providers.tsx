import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/sonner';
import { ThemeProvider } from '@/components/ui/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BrandEffects } from '@/features/branding/brand';
import { createQueryClient } from '@/lib/api/query-client';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrandEffects />
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
