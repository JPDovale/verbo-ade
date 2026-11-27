import type { ReactElement } from 'react';
import verboMark from '../../../assets/verbo.svg';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { useWindow } from '../hooks/use-window.hook';
import { UsageComponent } from './usage.component';

/** A barra de título do app: a marca e, no canto, o uso de cada conta e os controles da janela. */
export function TitleBarComponent(): ReactElement {
  const controls = useWindow();
  const text = useText();
  const usage = useUsage();
  return (
    <Bar orientation="horizontal">
      <Image description="Verbo ADE" size="small" source={verboMark} />
      <Spacer />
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
