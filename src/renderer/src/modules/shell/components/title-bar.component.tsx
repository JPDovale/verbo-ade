import type { ReactElement, ReactNode } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Emblem } from '../../../design-system/primitives/emblem.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useUpdate } from '../hooks/use-update.hook';
import { useWindow } from '../hooks/use-window.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A barra de título do app: a marca, com a faixa de contextos ao lado (uma aba por contexto), e, no
 * canto, os controles da janela. Com uma versão nova já baixada, um botão verde ao lado deles reinicia o app para instalá-la.
 */
export function TitleBarComponent({
  contexts,
}: {
  /** A faixa de contextos (a Pessoal e os projetos abertos), logo depois da marca. */
  readonly contexts?: ReactNode;
} = {}): ReactElement {
  const controls = useWindow();
  const text = useText();
  const update = useUpdate();
  const wording = useWording();
  return (
    <Bar orientation="horizontal">
      <Stack direction="row" gap="small" shrink>
        <Emblem description={text.product} size="small" />
        {contexts}
      </Stack>
      <Spacer variant="grip" />
      {update.ready !== null && (
        <IconButton
          icon="update"
          label={wording.updateReady(update.ready)}
          onPress={update.install}
          shape="window"
          tone="positive"
        />
      )}
      <Stack direction="row" gap="hair">
        <IconButton
          icon="minimize"
          label={text.minimize}
          onPress={controls.minimize}
          shape="window"
        />
        <IconButton
          icon={controls.maximized ? 'restore' : 'maximize'}
          label={controls.maximized ? text.restore : text.maximize}
          onPress={controls.toggleMaximize}
          shape="window"
        />
        <IconButton
          icon="close"
          label={text.close}
          onPress={controls.close}
          shape="window"
          tone="danger"
        />
      </Stack>
    </Bar>
  );
}
