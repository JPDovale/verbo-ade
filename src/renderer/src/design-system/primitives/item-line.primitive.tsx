import type { ReactElement, ReactNode } from 'react';

/** Um valor da linha que leva a algum lugar (o número de uma porta). */
interface ItemLink {
  readonly value: string;
  /** O que pressionar faz, para quem não o vê (e na dica ao passar o mouse). */
  readonly label: string;
  readonly onPress: () => void;
}

export interface ItemLineProps {
  /** O que é (um serviço). */
  readonly name: string;
  /** Uma marca à esquerda do nome (o ponto de no ar). */
  readonly mark?: ReactNode;
  /** Um controle à esquerda de tudo (uma caixa de seleção, ou o lugar dela). */
  readonly before?: ReactNode;
  /** Os valores à direita, cada um pressionável por si (as portas). */
  readonly links?: readonly ItemLink[];
  /** Um controle à direita de tudo (um botão de ícone, ou o lugar dele). */
  readonly after?: ReactNode;
}

/**
 * Uma linha de lista de um item só: o controle da esquerda, a marca e o nome (cortado, inteiro ao
 * passar o mouse), embaixo os valores que levam a algum lugar (quantos o item tiver, lado a lado,
 * quebrando em mais linhas quando não cabem) e o controle da direita.
 */
export function ItemLine({ name, mark, before, links = [], after }: ItemLineProps): ReactElement {
  return (
    <div className="flex w-full items-center gap-1.5 text-xs">
      {before}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2 px-1 py-0.5">
          {mark}
          <span className="truncate text-faint" title={name}>
            {name}
          </span>
        </span>
        {links.length > 0 && (
          <span className="flex flex-wrap items-center">
            {links.map(({ value, label, onPress }) => (
              <button
                aria-label={label}
                className="shrink-0 rounded-md px-1 py-0.5 font-mono text-muted transition-colors hover:bg-line"
                key={value}
                onClick={onPress}
                title={label}
                type="button"
              >
                {value}
              </button>
            ))}
          </span>
        )}
      </span>
      {after}
    </div>
  );
}
