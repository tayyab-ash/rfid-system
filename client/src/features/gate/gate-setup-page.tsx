import { useState } from 'react';
import { Plus } from 'lucide-react';
import { CheckRow } from '@/components/shared/check-row';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { ErrorState, MessageState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import {
  useDeleteDevice,
  useDevices,
  useGateRules,
  useReplaceKey,
  useSaveGateRules,
  type Device,
  type DeviceKey,
  type GateRules as GateRulesValues,
} from './api';
import { DeviceForm } from './device-form';
import { GATE_MODES } from './gate-modes';
import { DeviceKeyDialog } from './device-key-dialog';

export function GateSetupPage() {
  return (
    <>
      <PageHeader title="Gate setup" description="Who may pass, and the readers that check cards by themselves." />
      <div className="space-y-6">
        <GateRules />
        <Devices />
      </div>
    </>
  );
}

function GateRules() {
  const rules = useGateRules();
  const save = useSaveGateRules();
  if (rules.isLoadingError) return <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />;
  if (!rules.data) return <Skeleton className="h-36" />;
  const current = rules.data;

  return (
    <section aria-labelledby="gate-rules" className="panel p-4">
      <h2 id="gate-rules" className="mb-1 text-lg font-semibold">
        Rules
      </h2>
      <p className="text-muted-foreground mb-3 text-xs">
        Lost and cancelled cards and blocked people are always refused. Changes apply to the next scan.
      </p>
      <CheckRow
        label="Let people in after their validity has expired"
        hint="Off: the “valid till” date is the last day they can enter."
        checked={current.allowExpired}
        disabled={save.isPending}
        onChange={(allowExpired) => save.mutate({ ...current, allowExpired })}
      />
      <CheckRow
        label="Accept cards that were not handed over yet"
        hint="Off: a card works once its delivery is confirmed."
        checked={current.allowUndelivered}
        disabled={save.isPending}
        onChange={(allowUndelivered) => save.mutate({ ...current, allowUndelivered })}
      />
      <div className="mt-3 space-y-1.5">
        <Label htmlFor="leave-after">When someone does not scan out, count them as gone after</Label>
        <NativeSelect
          id="leave-after"
          value={current.leaveAfterHours ?? ''}
          disabled={save.isPending}
          onChange={(event) =>
            save.mutate({
              ...current,
              leaveAfterHours: (Number(event.target.value) || null) as GateRulesValues['leaveAfterHours'],
            })
          }
        >
          {[12, 24].map((hours) => (
            <NativeSelectOption key={hours} value={hours}>
              {hours} hours
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="">Never</NativeSelectOption>
        </NativeSelect>
        <p className="text-muted-foreground text-xs">
          Choose “Never” where people stay for days, such as in a hostel. Otherwise they disappear from the list of
          people inside.
        </p>
      </div>
      <div className="mt-3 space-y-1.5">
        <Label htmlFor="keep-scans">Keep the scan log for</Label>
        <NativeSelect
          id="keep-scans"
          value={current.keepScansMonths ?? ''}
          disabled={save.isPending}
          onChange={(event) =>
            save.mutate({
              ...current,
              keepScansMonths: (Number(event.target.value) || null) as GateRulesValues['keepScansMonths'],
            })
          }
        >
          <NativeSelectOption value="">No limit</NativeSelectOption>
          {[3, 6, 12, 24].map((months) => (
            <NativeSelectOption key={months} value={months}>
              {months} months
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <p className="text-muted-foreground text-xs">Older scans are deleted once a day and cannot be brought back.</p>
      </div>
    </section>
  );
}

type Action = { name: 'edit'; device: Device | null } | { name: 'replace' | 'delete'; device: Device };

function Devices() {
  const devices = useDevices();
  const remove = useDeleteDevice();
  const replaceKey = useReplaceKey();
  const [action, setAction] = useState<Action | null>(null);
  const [created, setCreated] = useState<DeviceKey | null>(null);
  const close = () => setAction(null);

  return (
    <section aria-label="Devices" className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h2 className="text-lg font-semibold">Devices</h2>
          <p className="text-muted-foreground text-xs">
            Only for readers connected to the network. USB readers work on the gate screen without any setup.
          </p>
        </div>
        <Button onClick={() => setAction({ name: 'edit', device: null })}>
          <Plus /> Add device
        </Button>
      </div>
      {devices.isPending && <Skeleton className="m-4 h-24" />}
      {devices.isLoadingError && <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />}
      {devices.data?.length === 0 && (
        <MessageState title="No devices yet" description="Add one to get the key for a gate reader." />
      )}
      {!!devices.data?.length && (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {['Name', 'Used for', 'Status', 'Last used', 'Key ends in'].map((title) => (
                <TableHead key={title}>{title}</TableHead>
              ))}
              <TableHead aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.data.map((device) => (
              <TableRow key={device.id}>
                <TableCell className="font-medium">{device.name}</TableCell>
                <TableCell>{GATE_MODES[device.mode].label}</TableCell>
                <TableCell>
                  <StatusBadge tone={device.isActive ? 'success' : 'neutral'}>
                    {device.isActive ? 'Switched on' : 'Switched off'}
                  </StatusBadge>
                </TableCell>
                <TableCell>{device.lastSeenAt ? formatDateTime(device.lastSeenAt) : 'Never'}</TableCell>
                <TableCell>{device.keyHint}</TableCell>
                <TableCell>
                  <RowMenu label={`Actions for ${device.name}`}>
                    <DropdownMenuItem onClick={() => setAction({ name: 'edit', device })}>Edit</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setAction({ name: 'replace', device })}>
                      Replace key
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setAction({ name: 'delete', device })}>
                      Delete
                    </DropdownMenuItem>
                  </RowMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {action?.name === 'edit' && <DeviceForm device={action.device} onCreated={setCreated} onClose={close} />}
      <ConfirmDialog
        open={action?.name === 'replace'}
        title={`Replace the key of ${action?.device?.name}?`}
        description="The reader stops working until you enter the new key in its settings."
        confirmLabel="Replace key"
        isPending={replaceKey.isPending}
        onConfirm={() =>
          action?.device && replaceKey.mutate(action.device, { onSuccess: setCreated, onSettled: close })
        }
        onClose={close}
      />
      <ConfirmDialog
        open={action?.name === 'delete'}
        title={`Delete ${action?.device?.name}?`}
        description="Only possible while it is not in the scan log. This cannot be undone."
        confirmLabel="Delete device"
        isPending={remove.isPending}
        onConfirm={() => action?.device && remove.mutate(action.device, { onSettled: close })}
        onClose={close}
      />
      {created && <DeviceKeyDialog created={created} onClose={() => setCreated(null)} />}
    </section>
  );
}
