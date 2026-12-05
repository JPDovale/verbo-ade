import type { ReactElement } from 'react';
import verboMark from '../../../assets/verbo.svg';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useMachine } from '../hooks/use-machine.hook';
import { useUpdate } from '../hooks/use-update.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { useWindow } from '../hooks/use-window.hook';
import { useWording } from '../hooks/use-wording.hook';
import { MachineComponent } from './machine.component';
import { UsageComponent } from './usage.component';

/**
 * A barra de título do app: a marca e, no canto, o uso da máquina, o de cada conta e os controles da janela. Com
 * uma versão nova já baixada, um botão verde ao lado do uso reinicia o app para instalá-la.
 */
export function TitleBarComponent(): ReactElement {
  const controls = useWindow();
  const text = useText();
  const usage = useUsage();
  const machine = useMachine();
  const update = useUpdate();
  const wording = useWording();
  return (
    <Bar orientation="horizontal">
      <Image description={text.product} size="small" source={verboMark} />
      <Spacer />
      {update.ready !== null && (
        <IconButton
          icon="update"
          label={wording.updateReady(update.ready)}
          onPress={update.install}
          shape="window"
          tone="positive"
        />
      )}
      <MachineComponent usage={machine} />
      <UsageComponent accounts={usage.accounts} />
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
