import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

export interface StatusItemProps {
  readonly icon: IconName;
  /** O nome do que anda (os testes, os sandboxes). */
  readonly label: string;
  /** Quantos rodam agora, sempre à vista ao lado do nome (zero, apagado). */
  readonly count: number;
  /** O resto do que anda (o que espera, as falhas), em ícones miúdos depois do número. */
  readonly facts?: ReactNode;
  /** Um sinal depois dos números (o pulso de algo rodando). */
  readonly accessory?: ReactNode;
  /** O que se lê em voz alta no lugar dos ícones; sem ele, o nome. */
  readonly spoken?: string | undefined;
  readonly onPress: () => void;
}

/**
 * Um item da barra de status: o ícone, o nome, quantos rodam e o resto do que anda, numa linha baixa e discreta,
 * que acende no hover e abre o que mostra ao ser pressionada. Sem espaço na barra, só o nome encolhe
 * (cortado, até sumir): o ícone, os números e o sinal ficam sempre inteiros.
 */
export function StatusItem({
  icon,
  label,
  count,
  facts,
  accessory,
  spoken,
  onPress,
}: StatusItemProps): ReactElement {
  return (
    <button
      aria-label={spoken ?? label}
      className="no-drag flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted transition-colors hover:bg-line hover:text-text"
      onClick={onPress}
      type="button"
    >
      <Icon name={icon} size="tiny" tone="faint" />
      {/* Numa coluna que pode ir a zero: o item encolhe só até o resto (o ícone e os números). */}
      <span className="grid grid-cols-1">
        <span className="truncate">{label}</span>
      </span>
      {/* Na largura de dois dígitos, guardada por um oculto, centrado na pílula: de 0 a 99, nada anda. */}
      <span
        className={`shrink-0 rounded-sm bg-line px-1 text-center tabular-nums ${count > 0 ? 'text-text' : 'text-faint'}`}
      >
        <span aria-hidden="true" className="invisible block h-0 overflow-hidden">
          99
        </span>
        {count}
      </span>
      {facts !== undefined && (
        <span className="flex shrink-0 items-center gap-2 text-faint">{facts}</span>
      )}
      {accessory}
    </button>
  );
}
