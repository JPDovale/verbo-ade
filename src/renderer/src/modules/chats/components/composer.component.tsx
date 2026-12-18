import { useState, type ReactElement, type ReactNode } from 'react';
import {
  FilePicker,
  type PickedFile,
} from '../../../design-system/primitives/file-picker.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { InputBox } from '../../../design-system/primitives/input-box.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import { mediaTypeSchema, type ImageInput } from '../../../../../shared/schemas/chat.schema';
import type { Message } from '../hooks/use-conversation.hook';
import { useDictation, type Dictation } from '../hooks/use-dictation.hook';
import { useWording } from '../hooks/use-wording.hook';
import { RecordComponent } from '../../transcription/components/record.component';

/** Os tipos de imagem que o chat aceita, para a escolha de arquivos. */
const ACCEPT = mediaTypeSchema.options.join(',');

/** Um arquivo escolhido como imagem do chat (nenhuma, se o tipo não é aceito). */
function imagesOf(file: PickedFile): ImageInput[] {
  const mediaType = mediaTypeSchema.safeParse(file.type);
  return mediaType.success ? [{ name: file.name, mediaType: mediaType.data, data: file.data }] : [];
}

/** As imagens anexadas, em miniatura, cada uma com o botão de tirar. */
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
        <Stack align="start" direction="row" gap="none" key={`${image.name}-${index}`}>
          <Image
            description={image.name}
            size="thumbnail"
            source={`data:${image.mediaType};base64,${image.data}`}
          />
          <IconButton
            icon="close"
            label={wording.removeImage(image.name)}
            onPress={() => onRemove(index)}
            shape="tiny"
          />
        </Stack>
      ))}
    </Stack>
  );
}

/** O que não foi enviado e por quê, embaixo da caixa (nada, se deu certo). */
function Failure({ message }: { readonly message: string | undefined }): ReactElement | null {
  if (!message) return null;
  return (
    <Text size="small" tone="danger">
      {message}
    </Text>
  );
}

/**
 * Os botões do fim da caixa: o de parar enquanto o turno roda e o de enviar (no meio do turno, o que
 * manda sem esperar ele terminar), quando há como enviar.
 */
function Actions({
  running,
  blocked,
  onSubmit,
  onStop,
}: {
  readonly running: boolean;
  readonly blocked: boolean;
  readonly onSubmit: (() => void) | undefined;
  readonly onStop: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      {running && <IconButton icon="stop" label={wording.stop} onPress={onStop} shape="field" />}
      {onSubmit && (
        <IconButton
          disabled={blocked}
          icon="send"
          label={running ? wording.steer : wording.send}
          onPress={onSubmit}
          shape="field"
          tone="accent"
        />
      )}
    </>
  );
}

/**
 * O microfone de ditar, ligado ao ditado da caixa: o texto ouvido e o final entram nela, e cancelar
 * ou uma falha a devolvem como estava. `setFailure` mostra o motivo (nenhum, quando o texto entra).
 */
function Dictate({
  disabled,
  dictation,
  setFailure,
}: {
  readonly disabled: boolean;
  readonly dictation: Dictation;
  readonly setFailure: (message: string | undefined) => void;
}): ReactElement {
  return (
    <RecordComponent
      disabled={disabled}
      onCancel={dictation.undo}
      onFailure={(message) => {
        dictation.undo();
        setFailure(message);
      }}
      onPartial={dictation.partial}
      onStart={dictation.start}
      onText={(heard) => {
        setFailure(undefined);
        dictation.finish(heard);
      }}
    />
  );
}

export interface ComposerProps {
  /** Há um turno rodando: no lugar de enviar, o botão de parar. */
  readonly running: boolean;
  /** Sem como mandar (nenhuma conta): nada é enviado. */
  readonly disabled: boolean;
  readonly onSend: (message: Message) => Promise<AppError | undefined>;
  /** Manda a mensagem ao turno que está rodando, sem esperar ele terminar (sem: só depois dele). */
  readonly onSteer?: ((message: Message) => Promise<AppError | undefined>) | undefined;
  readonly onStop: () => void;
  /** Os seletores de como o chat roda, na linha de baixo da caixa (num chat aberto, nenhum). */
  readonly controls?: ReactNode;
  /** O convite do texto vazio, no lugar do de sempre (para quem a mensagem vai). */
  readonly placeholder?: string | undefined;
  /** A conversa não recebe mensagem (arquivada): a caixa nem aceita texto. */
  readonly locked?: boolean | undefined;
  /** O chat aberto (nenhum, no chat novo): trocar de chat no meio de um ditado o desfaz. */
  readonly chat?: string | undefined;
}

/**
 * A caixa de mensagem, presa embaixo da janela, com tudo dentro: as imagens anexadas, o texto
 * (Enter envia; Ctrl+Enter quebra a linha) e, embaixo, o + de anexar, o microfone de ditar, os
 * seletores de como o chat roda e o botão de enviar. Enquanto o turno roda, o de parar fica ao lado;
 * com `onSteer`, o de enviar continua ali e a mensagem entra no meio do turno, sem esperar ele
 * terminar.
 *
 * O ditado entra no cursor: enquanto grava, o texto já ouvido aparece ali, apagado (provisório; o
 * resto da caixa mantém a cor), e a caixa fica só leitura, sem enviar, até o texto final entrar no
 * lugar dele (para revisar antes de enviar). Cancelar, uma falha ou trocar de chat devolvem a caixa
 * como estava. Uma mensagem cujo envio falha volta à frente da caixa, mesmo com um ditado no meio.
 */
export function ComposerComponent({
  running,
  disabled,
  onSend,
  onSteer,
  onStop,
  controls,
  placeholder,
  locked,
  chat,
}: ComposerProps): ReactElement {
  const wording = useWording();
  const [text, setText] = useState('');
  const dictation = useDictation(text, setText, chat);
  const [images, setImages] = useState<readonly ImageInput[]>([]);
  const [failure, setFailure] = useState<string>();
  const empty = text.trim() === '' && images.length === 0;
  const deliver = running ? onSteer : onSend;
  const hint = running && onSteer ? wording.steerHint : (placeholder ?? wording.messageHint);
  const submit = async (): Promise<void> => {
    if (empty || disabled || dictation.dictating || deliver === undefined) return;
    setText('');
    setImages([]);
    setFailure(undefined);
    const error = await deliver({ text, images });
    if (!error) return;
    setFailure(error.message);
    // O que não entrou volta à frente da caixa, para não se perder (mesmo com um ditado começado no meio).
    dictation.restore(text);
    setImages((current) => (current.length === 0 ? images : current));
  };
  return (
    <>
      <InputBox>
        {images.length > 0 && (
          <Attachments
            images={images}
            onRemove={(index) => setImages(images.filter((_, position) => position !== index))}
          />
        )}
        <TextArea
          disabled={locked}
          label={wording.message}
          onCaret={dictation.caret}
          onChange={setText}
          onSubmit={() => void submit()}
          placeholder={hint}
          provisional={dictation.heard}
          readOnly={dictation.dictating}
          value={text}
          variant="bare"
        />
        <Stack direction="row" gap="hair">
          <FilePicker
            accept={ACCEPT}
            disabled={disabled}
            icon="add"
            label={wording.attach}
            onPick={(files) => setImages([...images, ...files.flatMap(imagesOf)])}
          />
          {controls}
          <Dictate dictation={dictation} disabled={disabled} key={chat} setFailure={setFailure} />
          <Actions
            blocked={disabled || empty || dictation.dictating}
            onStop={onStop}
            onSubmit={deliver && (() => void submit())}
            running={running}
          />
        </Stack>
      </InputBox>
      <Failure message={failure} />
    </>
  );
}
