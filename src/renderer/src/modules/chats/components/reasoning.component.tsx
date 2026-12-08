import { useState, type ReactElement } from 'react';
import { Thought } from '../../../design-system/primitives/thought.primitive';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O raciocínio do modelo na conversa, num quadro que se abre: o gravado começa fechado, só com o
 * começo dele; o que está chegando começa aberto, aparecendo aos poucos.
 */
export function ReasoningComponent({
  text,
  live = false,
}: {
  readonly text: string;
  readonly live?: boolean;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(live);
  return (
    <Thought
      label={live ? wording.thinking : wording.thought}
      live={live}
      onToggle={() => setOpen(!open)}
      open={open}
      text={text}
    />
  );
}
