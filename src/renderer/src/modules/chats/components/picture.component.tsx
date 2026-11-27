import type { ReactElement } from 'react';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFile } from '../hooks/use-file.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface PictureProps {
  readonly chat: string;
  /** O caminho da imagem na pasta do chat (`attachments/…`). */
  readonly path: string;
}

/** Uma imagem do chat, lida de `attachments/`: inteira, até a largura da coluna. */
export function PictureComponent({ chat, path }: PictureProps): ReactElement {
  const wording = useWording();
  const file = useFile(chat, path);
  if (file.status === 'image')
    return (
      <Image description={path.slice(path.indexOf('/') + 1)} size="preview" source={file.source} />
    );
  const failed = file.status === 'failed';
  return (
    <Text size="small" tone={failed ? 'danger' : 'faint'}>
      {failed ? wording.fileFailed : wording.loading}
    </Text>
  );
}
