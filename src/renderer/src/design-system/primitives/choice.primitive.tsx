import type { ReactElement, ReactNode } from 'react';

export interface ChoiceProps {
  readonly children: ReactNode;
  /** O nome da opção, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** A opção escolhida fica destacada, como a página aberta de uma barra. */
  readonly pressed: boolean;
  readonly onPress: () => void;
}

/** Uma opção desenhada de um grupo em que só uma vale (o formato do mascote): um quadrado com o desenho dentro. */
export function Choice({ children, label, pressed, onPress }: ChoiceProps): ReactElement {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors ${pressed ? 'bg-line' : 'hover:bg-line'}`}
      onClick={onPress}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}
