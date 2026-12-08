import type { ReactElement } from 'react';

export interface SegmentedProps {
  /** Do que se trata a escolha, para quem não a vê. */
  readonly label: string;
  /** As opções, cada uma com o nome que aparece. */
  readonly options: readonly { readonly id: string; readonly name: string }[];
  readonly selected: string;
  readonly onChoose: (id: string) => void;
  /** Ocupa a largura que sobra na linha, as opções divididas por igual (o esforço). */
  readonly fill?: boolean;
}

/** Poucas opções lado a lado, numa faixa só, a escolhida acesa (o esforço de um agente). */
export function Segmented({
  label,
  options,
  selected,
  onChoose,
  fill = false,
}: SegmentedProps): ReactElement {
  return (
    <fieldset
      aria-label={label}
      className={`m-0 flex rounded-md border-0 bg-surface p-0.5 ${fill ? 'min-w-0 flex-1' : 'shrink-0'}`}
    >
      {options.map(({ id, name }) => (
        <button
          aria-pressed={id === selected}
          className={`h-6 rounded px-2.5 text-xs transition-colors${fill ? ' flex-1' : ''} ${id === selected ? 'bg-line-strong text-text' : 'text-muted hover:text-text'}`}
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
