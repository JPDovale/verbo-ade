import type { ReactElement } from 'react';
import imagoMark from '../../../assets/imago.svg';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { useWindow } from '../hooks/use-window.hook';

/** A barra de título do app: a marca e, no canto, os controles da janela. */
export function TitleBarComponent(): ReactElement {
  const controls = useWindow();
  return (
    <Bar orientation="horizontal">
      <Image description="Imago" size="small" source={imagoMark} />
      <Spacer />
      <Stack direction="row" gap="hair">
        <IconButton icon="minimize" label="Minimizar" onPress={controls.minimize} shape="window" />
        <IconButton
          icon={controls.maximized ? 'restore' : 'maximize'}
          label={controls.maximized ? 'Restaurar' : 'Maximizar'}
          onPress={controls.toggleMaximize}
          shape="window"
        />
        <IconButton
          icon="close"
          label="Fechar"
          onPress={controls.close}
          shape="window"
          tone="danger"
        />
      </Stack>
    </Bar>
  );
}
