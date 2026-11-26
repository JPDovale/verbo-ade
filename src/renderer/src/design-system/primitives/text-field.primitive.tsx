import type { ReactElement } from 'react';

export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  /** Um segredo (uma API key): o texto não aparece. */
  readonly secret?: boolean;
}

/** Um campo de texto com o rótulo dele. */
export function TextField({
  label,
  value,
  onChange,
  placeholder = '',
  secret = false,
}: TextFieldProps): ReactElement {
  return (
    <label className="flex flex-col gap-1 text-sm text-muted">
      {label}
      <input
        className="rounded-md border border-border bg-background px-3 py-1.5 text-text outline-none focus:border-accent"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type={secret ? 'password' : 'text'}
        value={value}
      />
    </label>
  );
}
