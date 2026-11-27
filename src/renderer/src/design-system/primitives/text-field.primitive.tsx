import { useEffect, useRef, type ReactElement } from 'react';

export interface TextFieldProps {
  /** O que o campo pede, para quem não o vê (o placeholder mostra o mesmo). */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Enter no campo. */
  readonly onSubmit?: () => void;
  /** Um segredo (uma API key): o texto não aparece. */
  readonly secret?: boolean;
  /** Recebe o foco ao aparecer. */
  readonly focused?: boolean;
}

/** Um campo de texto de uma linha. */
export function TextField({
  label,
  value,
  onChange,
  onSubmit = () => {},
  secret = false,
  focused = false,
}: TextFieldProps): ReactElement {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focused) input.current?.focus();
  }, [focused]);
  return (
    <input
      aria-label={label}
      className="h-8 w-full min-w-0 rounded-md border border-line bg-chrome px-2.5 text-sm text-text outline-none placeholder:text-faint focus:border-accent"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSubmit();
      }}
      placeholder={label}
      ref={input}
      spellCheck={false}
      type={secret ? 'password' : 'text'}
      value={value}
    />
  );
}
