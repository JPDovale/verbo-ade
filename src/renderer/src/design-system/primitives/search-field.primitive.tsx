import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

export interface SearchFieldProps {
  /** O que se procura, para quem não vê (o placeholder mostra o mesmo). */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/**
 * A busca no topo de uma lista: a lupa e o campo, numa linha baixa e discreta, do mesmo alinhamento
 * dos itens embaixo dela. Esc apaga o que foi escrito.
 */
export function SearchField({ label, value, onChange }: SearchFieldProps): ReactElement {
  return (
    <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg bg-line px-2.5 text-faint transition-colors focus-within:text-text hover:bg-line-strong">
      <Icon name="search" size="small" />
      <input
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-faint"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onChange('');
        }}
        placeholder={label}
        spellCheck={false}
        type="search"
        value={value}
      />
    </label>
  );
}
