import type { ReactElement } from 'react';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { CopyComponent } from '../../chats/components/copy.component';
import { useWording } from '../hooks/use-wording.hook';

/**
 * Um comando para a pessoa rodar no terminal (o dela, ou o da máquina remota): num bloco em letra de
 * código, que dá para selecionar, com o botão de copiar ao lado.
 */
export function CommandComponent({ text }: { readonly text: string }): ReactElement {
  const wording = useWording();
  return (
    <Stack align="start" direction="row" gap="small">
      <Stack align="stretch" fill gap="none">
        <Output language="bash" text={text} />
      </Stack>
      <CopyComponent label={wording.copyCommand} text={text} />
    </Stack>
  );
}
