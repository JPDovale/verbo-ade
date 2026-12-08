import type { ReactElement } from 'react';

export interface SliderProps {
  /** O nome do nível, para quem não o vê. */
  readonly label: string;
  /** O nível, de 0 a 100. */
  readonly value: number;
  /** A cada passo do arraste (ou da seta do teclado): o nível novo, para mostrar na hora. */
  readonly onChange: (value: number) => void;
  /** Ao soltar o controle (ou a tecla): o nível escolhido, para guardar. */
  readonly onCommit: (value: number) => void;
  /** Sem efeito agora (o desfoque com a janela opaca): apagado e parado. */
  readonly disabled?: boolean;
}

/** O nível que o controle mostra agora. */
function levelOf(input: HTMLInputElement): number {
  return Number(input.value);
}

/**
 * Um nível de 0 a 100 escolhido arrastando, na cor de destaque, com o número ao lado. Mostra cada
 * passo enquanto arrasta e só entrega a escolha ao soltar.
 */
export function Slider({
  label,
  value,
  onChange,
  onCommit,
  disabled = false,
}: SliderProps): ReactElement {
  return (
    <span
      className={`no-drag flex w-56 max-w-full shrink-0 items-center gap-3 transition-opacity ${disabled ? 'opacity-40' : ''}`}
    >
      <input
        aria-label={label}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-default"
        disabled={disabled}
        max={100}
        min={0}
        onChange={(event) => onChange(levelOf(event.currentTarget))}
        onKeyUp={(event) => onCommit(levelOf(event.currentTarget))}
        onPointerUp={(event) => onCommit(levelOf(event.currentTarget))}
        step={1}
        type="range"
        value={value}
      />
      <span className="w-9 shrink-0 text-right text-xs text-muted tabular-nums">{value}%</span>
    </span>
  );
}
