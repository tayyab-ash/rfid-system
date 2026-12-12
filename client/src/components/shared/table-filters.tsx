import { useEffect, useEffectEvent, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

const TYPING_PAUSE_MS = 300;

type SearchBoxProps = { label: string; value: string | undefined; onChange: (value: string) => void };

/** Applies the search after a short pause in typing. */
export function SearchBox({ label, value = '', onChange }: SearchBoxProps) {
  const [text, setText] = useState(value);
  const apply = useEffectEvent(() => {
    if (text.trim() !== value) onChange(text.trim());
  });
  useEffect(() => {
    const timer = setTimeout(() => apply(), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <div className="relative w-full sm:w-64">
      <Search className="text-muted-foreground pointer-events-none absolute inset-s-2.5 top-2 size-4" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        className="ps-8"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </div>
  );
}

type FilterSelectProps = {
  /** Also the text of the "no filter" choice, such as "All statuses". */
  label: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

export function FilterSelect({ label, value = '', options, onChange }: FilterSelectProps) {
  return (
    <NativeSelect
      aria-label={label}
      className="max-w-44"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <NativeSelectOption value="">{label}</NativeSelectOption>
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
