import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

export interface EditPressProps {
  /** O que pressionar edita, para quem não vê (e na dica ao passar o mouse). */
  readonly label: string;
  /** A edição está aberta: o contorno acende na cor de destaque. */
  readonly pressed: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}

/** Um desenho que se edita ao ser pressionado (o rosto de um agente), com o lápis no canto. */
export function EditPress({ label, pressed, onPress, children }: EditPressProps): ReactElement {
  return (
    <button
      aria-expanded={pressed}
      aria-label={label}
      className={`relative flex shrink-0 rounded-4xl outline-2 outline-offset-4 transition ${pressed ? 'outline-accent' : 'outline-transparent hover:outline-line-strong'}`}
      onClick={onPress}
      title={label}
      type="button"
    >
      {children}
      <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border-2 border-canvas bg-line-strong text-text">
        <Icon name="edit" size="tiny" />
      </span>
    </button>
  );
}
