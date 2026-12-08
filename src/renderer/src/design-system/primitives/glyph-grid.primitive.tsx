import { icons } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Glyph, type GlyphProps } from './glyph.primitive';

/** Quantos ícones a busca mostra de uma vez: o resto aparece ao refinar. */
const SHOWN = 72;

/** O nome de um ícone em kebab-case, como ele fica salvo: `GitPullRequest` vira `git-pull-request`. */
function kebabOf(name: string): string {
  return name
    .replace(/(?<!^)([A-Z])/g, '-$1')
    .replace(/([A-Za-z])(\d)/g, '$1-$2')
    .toLowerCase();
}

/** Todos os ícones que um agente pode ter (os do Lucide), em ordem alfabética. */
const ALL: readonly string[] = Object.keys(icons).map(kebabOf).toSorted();

/**
 * Os ícones que a busca acha: os que têm todas as palavras no nome, os que começam com a primeira
 * antes. Sem busca, os sugeridos.
 */
function found(query: string, suggested: readonly string[]): readonly string[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const [first] = words;
  if (first === undefined) return suggested;
  const matching = ALL.filter((name) => words.every((word) => name.includes(word)));
  const leading = matching.filter((name) => name.startsWith(first));
  return [...leading, ...matching.filter((name) => !name.startsWith(first))].slice(0, SHOWN);
}

export interface GlyphGridProps {
  /** A busca: palavras do nome em inglês. Vazia, os sugeridos. */
  readonly query: string;
  /** O que aparece antes de qualquer busca. */
  readonly suggested: readonly string[];
  /** O ícone escolhido: aparece sempre, à frente, mesmo que a busca não o ache. */
  readonly chosen: string;
  /** A cor em que os ícones são desenhados. */
  readonly color: GlyphProps['color'];
  /** O que aparece quando a busca não acha nenhum. */
  readonly empty: ReactNode;
  readonly onChoose: (icon: string) => void;
}

/**
 * A escolha do ícone de um agente entre todos os do Lucide: os sugeridos ou os que a busca acha, cada
 * um um quadrado clicável na cor do agente, numa grade densa que preenche a largura; o escolhido
 * fica com o contorno de destaque e à frente.
 */
export function GlyphGrid({
  query,
  suggested,
  chosen,
  color,
  empty,
  onChoose,
}: GlyphGridProps): ReactElement {
  const names = found(query, suggested);
  const shown = names.includes(chosen) ? names : [chosen, ...names];
  return (
    <div className="flex flex-col gap-2">
      {names.length === 0 && empty}
      <div className="grid grid-cols-glyphs gap-1">
        {shown.map((icon) => (
          <button
            aria-label={icon}
            aria-pressed={icon === chosen}
            className={`flex h-10 items-center justify-center rounded-lg border transition-colors ${icon === chosen ? 'border-accent' : 'border-transparent hover:bg-line'}`}
            key={icon}
            onClick={() => onChoose(icon)}
            title={icon}
            type="button"
          >
            <Glyph color={color} name={icon} size="medium" />
          </button>
        ))}
      </div>
    </div>
  );
}
