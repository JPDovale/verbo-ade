import type { ReactElement } from 'react';

export interface DotsProps {
  readonly count: number;
  /** Qual é a da vez (de zero). */
  readonly current: number;
  /** O nome de cada bolinha, para quem não a vê. */
  readonly label: (index: number) => string;
  readonly onChoose: (index: number) => void;
}

/** Uma bolinha por item, com a da vez acesa: quantos são, em qual se está e o salto para outro. */
export function Dots({ count, current, label, onChoose }: DotsProps): ReactElement {
  return (
    <div className="flex max-w-full flex-wrap items-center justify-center">
      {Array.from({ length: count }, (_, index) => (
        <button
          aria-current={index === current ? 'true' : undefined}
          aria-label={label(index)}
          className="flex size-5 items-center justify-center"
          key={index}
          onClick={() => onChoose(index)}
          title={label(index)}
          type="button"
        >
          <span
            className={`size-2 rounded-full transition-colors ${index === current ? 'bg-accent' : 'bg-line-strong hover:bg-faint'}`}
          />
        </button>
      ))}
    </div>
  );
}
