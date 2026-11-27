import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import {
  FilePicker,
  type PickedFile,
} from '../../../design-system/primitives/file-picker.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import { mediaTypeSchema, type ImageInput } from '../../../../../shared/schemas/chat.schema';
import type { Message } from '../hooks/use-conversation.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Os tipos de imagem que o chat aceita, para a escolha de arquivos. */
const ACCEPT = mediaTypeSchema.options.join(',');

/** Um arquivo escolhido como imagem do chat (nenhuma, se o tipo não é aceito). */
function imagesOf(file: PickedFile): ImageInput[] {
  const mediaType = mediaTypeSchema.safeParse(file.type);
  return mediaType.success ? [{ name: file.name, mediaType: mediaType.data, data: file.data }] : [];
}

/** As imagens anexadas, cada uma com o botão de tirar. */
function Attachments({
  images,
  onRemove,
}: {
  readonly images: readonly ImageInput[];
  readonly onRemove: (index: number) => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack direction="row" gap="small" wrap>
      {images.map((image, index) => (
        <Stack direction="row" gap="none" key={`${image.name}-${index}`}>
          <Text inline size="small" tone="muted">
            {image.name}
          </Text>
          <IconButton
            icon="close"
            label={wording.removeImage(image.name)}
            onPress={() => onRemove(index)}
            shape="small"
          />
        </Stack>
      ))}
    </Stack>
  );
}

export interface ComposerProps {
  /** Há um turno rodando: no lugar de enviar, o botão de parar. */
  readonly running: boolean;
  /** Sem como mandar (nenhuma conta): nada é enviado. */
  readonly disabled: boolean;
  readonly onSend: (message: Message) => Promise<AppError | undefined>;
  readonly onStop: () => void;
}

/**
 * A caixa de mensagem, presa embaixo da janela: o texto (Ctrl+Enter envia), as imagens anexadas, o
 * botão de anexar e o de enviar, que vira o de parar enquanto o turno roda.
 */
export function ComposerComponent({
  running,
  disabled,
  onSend,
  onStop,
}: ComposerProps): ReactElement {
  const wording = useWording();
  const [text, setText] = useState('');
  const [images, setImages] = useState<readonly ImageInput[]>([]);
  const [failure, setFailure] = useState<string>();
  const empty = text.trim() === '' && images.length === 0;
  const submit = async (): Promise<void> => {
    if (empty || disabled || running) return;
    setText('');
    setImages([]);
    setFailure(undefined);
    const error = await onSend({ text, images });
    if (error) setFailure(error.message);
  };
  return (
    <>
      {images.length > 0 && (
        <Attachments
          images={images}
          onRemove={(index) => setImages(images.filter((_, position) => position !== index))}
        />
      )}
      <TextArea
        label={wording.message}
        onChange={setText}
        onSubmit={() => void submit()}
        placeholder={wording.messageHint}
        value={text}
      />
      <Stack direction="row" gap="small">
        <FilePicker
          accept={ACCEPT}
          disabled={disabled}
          icon="attach"
          label={wording.attach}
          onPick={(files) => setImages([...images, ...files.flatMap(imagesOf)])}
        />
        <Spacer />
        {running ? (
          <Button icon="stop" onPress={onStop}>
            {wording.stop}
          </Button>
        ) : (
          <Button
            disabled={disabled || empty}
            icon="send"
            onPress={() => void submit()}
            variant="primary"
          >
            {wording.send}
          </Button>
        )}
      </Stack>
      {failure && (
        <Text size="small" tone="danger">
          {failure}
        </Text>
      )}
    </>
  );
}
