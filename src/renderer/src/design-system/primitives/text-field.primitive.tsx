import { useEffect, useRef, type ReactElement } from 'react';

const SIZES = {
  normal: 'h-8 rounded-md text-sm',
  /** O nome em destaque (o de um agente novo). */
  large: 'h-10 rounded-md text-base font-medium',
  /** O nome como título (o de um agente na edição dele). */
  title: 'h-10 rounded-lg text-xl font-medium',
} as const;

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
  readonly size?: keyof typeof SIZES;
}

/** Um campo de texto de uma linha. */
export function TextField({
  label,
  value,
  onChange,
  onSubmit = () => {},
  secret = false,
  focused = false,
  size = 'normal',
}: TextFieldProps): ReactElement {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focused) input.current?.focus();
  }, [focused]);
  return (
    <input
      aria-label={label}
      className={`w-full min-w-0 border border-line bg-chrome px-2.5 text-text outline-none placeholder:text-faint focus:border-accent ${SIZES[size]}`}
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
