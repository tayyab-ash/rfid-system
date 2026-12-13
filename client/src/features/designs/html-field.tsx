import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

type HtmlFieldProps = {
  value: string;
  onChange: (value: string) => void;
  isMissing: boolean;
  hint: string;
  /** Next to the label. */
  action?: React.ReactNode;
};

/** A box to write the HTML of a design in. */
export function HtmlField({ value, onChange, isMissing, hint, action }: HtmlFieldProps) {
  return (
    <Field data-invalid={isMissing}>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel htmlFor="html">HTML</FieldLabel>
        {action}
      </div>
      <Textarea
        id="html"
        spellCheck={false}
        autoCapitalize="off"
        wrap="off"
        aria-invalid={isMissing}
        className="h-[60svh] resize-y font-mono text-xs"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {isMissing ? <FieldError>Write or paste the HTML</FieldError> : <FieldDescription>{hint}</FieldDescription>}
    </Field>
  );
}
