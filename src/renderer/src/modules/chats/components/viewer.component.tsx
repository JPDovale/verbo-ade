import { useState, type ReactElement } from 'react';
import { Dots } from '../../../design-system/primitives/dots.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Lightbox } from '../../../design-system/primitives/lightbox.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useFile } from '../hooks/use-file.hook';
import type { SessionImage } from '../hooks/use-images.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O nome do arquivo de uma imagem. */
function nameOf(image: SessionImage): string {
  return image.path.slice(image.path.indexOf('/') + 1);
}

/** A imagem da vez, lida da pasta do chat dela. */
function Shown({ image }: { readonly image: SessionImage }): ReactElement {
  const wording = useWording();
  const file = useFile(image.chat, image.path);
  if (file.status === 'image')
    return <Image description={nameOf(image)} size="fit" source={file.source} />;
  const failed = file.status === 'failed';
  return (
    <Text size="small" tone={failed ? 'danger' : 'faint'}>
      {failed ? wording.fileFailed : wording.loading}
    </Text>
  );
}

export interface ViewerProps {
  /** As imagens da conversa, na ordem em que apareceram. */
  readonly images: readonly SessionImage[];
  /** Por qual começar. */
  readonly start: number;
  readonly onClose: () => void;
}

/**
 * O visualizador das imagens de uma conversa, por cima da janela inteira: uma de cada vez, com as
 * setas (na tela e no teclado) para passar entre elas, as bolinhas embaixo (quantas são e qual é a
 * da vez) e o Esc para fechar.
 */
export function ViewerComponent({ images, start, onClose }: ViewerProps): ReactElement {
  const wording = useWording();
  const text = useText();
  const [index, setIndex] = useState(start);
  const image = images[index];
  const last = images.length - 1;
  const back = (): void => setIndex((current) => Math.max(0, current - 1));
  const forward = (): void => setIndex((current) => Math.min(last, current + 1));
  const position = (at: number): string => wording.imagePosition(at + 1, images.length);
  return (
    <Lightbox
      after={
        <IconButton
          disabled={index >= last}
          icon="forward"
          label={wording.nextImage}
          onPress={forward}
          shape="small"
        />
      }
      before={
        <IconButton
          disabled={index <= 0}
          icon="back"
          label={wording.previousImage}
          onPress={back}
          shape="small"
        />
      }
      footer={<Dots count={images.length} current={index} label={position} onChoose={setIndex} />}
      header={
        <>
          <Text inline>{position(index)}</Text>
          <Text inline size="small" tone="faint">
            {image ? nameOf(image) : ''}
          </Text>
          <Spacer />
          <IconButton icon="close" label={text.close} onPress={onClose} shape="small" />
        </>
      }
      label={position(index)}
      onBack={back}
      onForward={forward}
      onLeave={onClose}
    >
      {image && <Shown image={image} key={`${image.chat}/${image.path}`} />}
    </Lightbox>
  );
}
