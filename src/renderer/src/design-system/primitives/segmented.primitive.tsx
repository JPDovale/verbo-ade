import type { ReactElement } from 'react';

export interface SegmentedProps {
  /** Do que se trata a escolha, para quem não a vê. */
  readonly label: string;
  /** As opções, cada uma com o nome que aparece. */
  readonly options: readonly { readonly id: string; readonly name: string }[];
  readonly selected: string;
  readonly onChoose: (id: string) => void;
}

/** Poucas opções lado a lado, numa faixa só, a escolhida acesa (ler ou editar o prompt). */
export function Segmented({ label, options, selected, onChoose }: SegmentedProps): ReactElement {
  return (
    <fieldset aria-label={label} className="m-0 flex shrink-0 rounded-md border-0 bg-surface p-0.5">
      {options.map(({ id, name }) => (
        <button
          aria-pressed={id === selected}
          className={`h-6 rounded px-2.5 text-xs transition-colors ${id === selected ? 'bg-line-strong text-text' : 'text-muted hover:text-text'}`}
          key={id}
          onClick={() => onChoose(id)}
          type="button"
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}
