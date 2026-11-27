import type { ReactElement } from 'react';

/** As cores dos mascotes (as mesmas do schema do avatar). */
const COLORS = {
  red: 'bg-mascot-red',
  coral: 'bg-mascot-coral',
  orange: 'bg-mascot-orange',
  amber: 'bg-mascot-amber',
  yellow: 'bg-mascot-yellow',
  lime: 'bg-mascot-lime',
  green: 'bg-mascot-green',
  mint: 'bg-mascot-mint',
  teal: 'bg-mascot-teal',
  cyan: 'bg-mascot-cyan',
  sky: 'bg-mascot-sky',
  blue: 'bg-mascot-blue',
  indigo: 'bg-mascot-indigo',
  violet: 'bg-mascot-violet',
  pink: 'bg-mascot-pink',
  rose: 'bg-mascot-rose',
} as const;

export interface ColorChoiceProps {
  readonly color: keyof typeof COLORS;
  /** O nome da cor, para quem não a vê (e na dica ao passar o mouse). */
  readonly label: string;
  readonly pressed: boolean;
  readonly onPress: () => void;
}

/** Uma cor de um grupo em que só uma vale: um círculo clicável na cor; a escolhida ganha o anel de destaque. */
export function ColorChoice({ color, label, pressed, onPress }: ColorChoiceProps): ReactElement {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className={`size-6 shrink-0 rounded-full transition ${COLORS[color]} ${pressed ? 'outline-2 outline-offset-2 outline-accent' : 'hover:scale-110'}`}
      onClick={onPress}
      title={label}
      type="button"
    />
  );
}
