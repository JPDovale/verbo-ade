import type { ReactElement } from 'react';

interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface ChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly ChoiceOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** Uma escolha entre poucas opções, todas à vista (botões, o escolhido pressionado). */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T>): ReactElement {
  return (
    <fieldset aria-label={label} className="flex w-fit rounded-md border border-border p-0.5">
      {options.map((option) => (
        <button
          aria-pressed={option.value === value}
          className={`rounded px-3 py-1 text-sm font-semibold ${option.value === value ? 'bg-surface-raised text-text' : 'text-muted hover:text-text'}`}
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
