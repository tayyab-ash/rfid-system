import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

type CheckRowProps = {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export function CheckRow({ label, hint, checked, disabled, onChange }: CheckRowProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5 py-1">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <div>
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
    </div>
  );
}
