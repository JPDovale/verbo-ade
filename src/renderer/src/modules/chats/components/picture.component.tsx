import type { ReactElement } from 'react';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Press } from '../../../design-system/primitives/press.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFile } from '../hooks/use-file.hook';
import { useViewer } from '../hooks/use-viewer.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface PictureProps {
  readonly chat: string;
  /** O caminho da imagem na pasta do chat (`attachments/…`). */
  readonly path: string;
}

/**
 * Uma imagem do chat, lida de `attachments/`: inteira, até a largura da coluna. Pressionada, abre o
 * visualizador, quando há um.
 */
export function PictureComponent({ chat, path }: PictureProps): ReactElement {
  const wording = useWording();
  const file = useFile(chat, path);
  const { open } = useViewer();
  if (file.status === 'image') {
    const name = path.slice(path.indexOf('/') + 1);
    const image = <Image description={name} size="preview" source={file.source} />;
    if (!open) return image;
    return (
      <Press label={wording.viewImage(name)} onPress={() => open(chat, path)}>
        {image}
      </Press>
    );
  }
  const failed = file.status === 'failed';
  return (
    <Text size="small" tone={failed ? 'danger' : 'faint'}>
      {failed ? wording.fileFailed : wording.loading}
    </Text>
  );
}
