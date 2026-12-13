import { useState } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import type { DeviceKey } from './api';

/** Closes only with its button, because the key cannot be shown again. */
export function DeviceKeyDialog({ created: { device, key }, onClose }: { created: DeviceKey; onClose: () => void }) {
  const [isCopied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      toast.error('Copying is not allowed here. Select the key and copy it yourself.');
    }
  };

  return (
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Key for {device.name}</AlertDialogTitle>
          <AlertDialogDescription>
            Enter it in the reader’s settings now. It cannot be shown again, but you can make a new one at any time.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="min-w-0 space-y-4 text-xs">
          <Field>
            <FieldLabel htmlFor="device-key">Device key</FieldLabel>
            <div className="flex gap-2">
              <Input id="device-key" readOnly value={key} onFocus={(event) => event.target.select()} />
              <Button variant="outline" onClick={() => void copy()}>
                <Copy /> {isCopied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </Field>
          <dl className="space-y-2">
            <div>
              <dt className="text-muted-foreground">Address for scans (POST)</dt>
              <dd className="font-medium break-all">{api.defaults.baseURL}/device/scans</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Header with the key</dt>
              <dd className="font-medium">X-Device-Key</dd>
            </div>
          </dl>
        </div>
        <AlertDialogFooter>
          <Button onClick={onClose}>I have saved the key</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
