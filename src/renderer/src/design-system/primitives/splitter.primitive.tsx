import { useRef, type PointerEvent, type ReactElement } from 'react';

const ORIENTATIONS = {
  /** Entre duas colunas: arrasta para os lados. */
  vertical: 'h-auto w-2 cursor-col-resize',
  /** Entre duas janelas empilhadas: arrasta para cima e para baixo. */
  horizontal: 'h-2 cursor-row-resize',
} as const;

export interface SplitterProps {
  readonly orientation: keyof typeof ORIENTATIONS;
  /** O nome da divisa, para quem não a vê. */
  readonly label: string;
  /** O quanto ela andou desde o último aviso, em fração do tamanho de quem a contém. */
  readonly onResize: (fraction: number) => void;
}

/**
 * A divisa entre duas janelas: segurar e arrastar muda o tamanho de uma e da outra. Ao passar o
 * mouse, ela aparece; arrastando, fica na cor de destaque.
 */
export function Splitter({ orientation, label, onResize }: SplitterProps): ReactElement {
  const last = useRef<number | null>(null);
  const along = (event: PointerEvent): number =>
    orientation === 'vertical' ? event.clientX : event.clientY;
  return (
    <hr
      aria-label={label}
      aria-orientation={orientation}
      className={`m-0 shrink-0 self-stretch rounded-full border-0 transition-colors hover:bg-line active:bg-accent ${ORIENTATIONS[orientation]}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        last.current = along(event);
      }}
      onPointerMove={(event) => {
        if (last.current === null) return;
        const box = event.currentTarget.parentElement?.getBoundingClientRect();
        const size = orientation === 'vertical' ? box?.width : box?.height;
        const position = along(event);
        if (size) onResize((position - last.current) / size);
        last.current = position;
      }}
      onPointerUp={() => {
        last.current = null;
      }}
    />
  );
}
