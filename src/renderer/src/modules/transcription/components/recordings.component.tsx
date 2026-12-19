import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Audio } from '../../../design-system/primitives/audio.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon, type IconName } from '../../../design-system/primitives/icon.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Recording, SpeechModel } from '../../../../../shared/schemas/transcription.schema';
import { useRecordings, type Recordings } from '../hooks/use-recordings.hook';
import { useSpeechModel, type SpeechModelState } from '../hooks/use-speech-model.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { TuningComponent } from './tuning.component';

/**
 * O modelo em uso (a marca, verde só com ele pronto: sem ele baixado, o ditado não anda, e quem
 * manda no cartão é o que falta baixar) ou o botão de escolhê-lo.
 */
function ModelChoice({
  model,
  speech,
}: {
  readonly model: SpeechModel;
  readonly speech: SpeechModelState;
}): ReactElement {
  const wording = useWording();
  const ready = model.status === 'ready';
  if (speech.selected === model.id)
    return (
      <Stack align="center" direction="row" gap="tiny">
        <Icon name="ok" size="tiny" tone={ready ? 'positive' : 'faint'} />
        <Text inline size="small" tone={ready ? 'positive' : 'muted'}>
          {wording.modelInUse}
        </Text>
      </Stack>
    );
  return (
    <Button onPress={() => void speech.select(model.id)} variant="secondary">
      {wording.useModel}
    </Button>
  );
}

/** O botão de baixar (de novo, se parou) ou, pronto, o de remover; baixando, nenhum. */
function ModelAction({
  model,
  speech,
}: {
  readonly model: SpeechModel;
  readonly speech: SpeechModelState;
}): ReactElement | null {
  const wording = useWording();
  if (model.status === 'downloading') return null;
  if (model.status === 'ready')
    return (
      <IconButton
        icon="remove"
        label={wording.eraseModel}
        onPress={() => void speech.erase(model.id)}
        shape="tiny"
        tone="danger"
      />
    );
  return (
    <Button icon="update" onPress={() => void speech.download(model.id)} variant="secondary">
      {model.status === 'failed' ? wording.downloadAgain : wording.download}
    </Button>
  );
}

/**
 * A linha de baixo do modelo: quanto ocupa, quanto já chegou ou quanto falta baixar (e, no
 * escolhido, que o ditado precisa dele).
 */
function modelDetail(wording: Wording, model: SpeechModel, chosen: boolean): string {
  if (model.status === 'ready') return wording.modelAbout(model.total);
  if (model.status === 'downloading') return wording.modelDownloading(model.received, model.total);
  return chosen ? wording.modelMissing(model.total) : wording.modelToDownload(model.total);
}

/**
 * Um modelo de fala num cartão: o nome, quanto ocupa (ou quanto do download chegou) e, à direita, a
 * marca de em uso (ou o botão de escolhê-lo) e o botão de baixar ou de remover.
 */
function ModelCard({
  model,
  speech,
}: {
  readonly model: SpeechModel;
  readonly speech: SpeechModelState;
}): ReactElement {
  const wording = useWording();
  const refused = speech.refused?.model === model.id ? speech.refused.message : undefined;
  return (
    <ItemCard
      detail={modelDetail(wording, model, speech.selected === model.id)}
      leading={<IconTile accent={model.status === 'ready'} name="transcription" />}
      title={model.name}
      trailing={
        <>
          <ModelChoice model={model} speech={speech} />
          <ModelAction model={model} speech={speech} />
        </>
      }
    >
      {model.status === 'downloading' && (
        <Meter size="full" tone="ok" used={(model.received / Math.max(1, model.total)) * 100} />
      )}
      {model.status === 'failed' && (
        <Text size="small" tone="danger">
          {wording.modelFailed(model.error ?? '')}
        </Text>
      )}
      {refused !== undefined && (
        <Text size="small" tone="danger">
          {refused}
        </Text>
      )}
    </ItemCard>
  );
}

/**
 * Os modelos de fala, um cartão cada (o pedido de um modelo que não foi aceito fica no cartão dele),
 * e, acima deles, por que a lista não veio.
 */
function ModelCards(): ReactElement {
  const speech = useSpeechModel(true);
  return (
    <>
      {speech.failed !== undefined && (
        <Text size="small" tone="danger">
          {speech.failed}
        </Text>
      )}
      {speech.models?.map((model) => (
        <ModelCard key={model.id} model={model} speech={speech} />
      ))}
    </>
  );
}

/** As ações de uma gravação: ouvir, transcrever (de novo), copiar o texto e apagar. */
function Actions({
  recording,
  recordings,
}: {
  readonly recording: Recording;
  readonly recordings: Recordings;
}): ReactElement {
  const wording = useWording();
  const busy = recording.status === 'transcribing' || recording.status === 'recording';
  const again = recording.status === 'transcribed' ? wording.transcribeAgain : wording.transcribe;
  const [copied, setCopied] = useState('');
  return (
    <>
      <IconButton
        icon="test"
        label={wording.listen}
        onPress={() => void recordings.listen(recording.id)}
        shape="tiny"
      />
      <IconButton
        disabled={busy}
        icon="resume"
        label={again}
        onPress={() => void recordings.transcribe(recording.id)}
        shape="tiny"
      />
      {recording.text !== '' && (
        <IconButton
          icon={copied === recording.text ? 'ok' : 'copy'}
          label={copied === recording.text ? wording.copied : wording.copy}
          onPress={() => {
            void navigator.clipboard
              .writeText(recording.text)
              .then(() => setCopied(recording.text));
          }}
          shape="tiny"
        />
      )}
      <IconButton
        disabled={busy}
        icon="remove"
        label={wording.remove}
        onPress={() => void recordings.remove(recording.id)}
        shape="tiny"
        tone="danger"
      />
    </>
  );
}

/** O desenho de uma gravação pelo estado: gravando, transcrevendo, com texto ou sem. */
const LEADING: Readonly<Record<Recording['status'], IconName>> = {
  recording: 'record',
  interrupted: 'record',
  transcribing: 'loading',
  transcribed: 'transcription',
  failed: 'record',
};

/** O nome do cartão: o texto, o erro de quando falhou ou que ainda não há texto. */
function Heard({ recording }: { readonly recording: Recording }): ReactElement {
  const wording = useWording();
  if (recording.text !== '') return <>{recording.text}</>;
  return (
    <Text inline size="small" tone={recording.error === null ? 'faint' : 'danger'}>
      {recording.error ?? wording.noText}
    </Text>
  );
}

/**
 * Uma gravação num cartão: o começo do texto, quando e quanto (e o estado, se não foi transcrita) e
 * as ações. Pressionada, abre o texto todo e o áudio.
 */
function RecordingCard({
  recording,
  recordings,
}: {
  readonly recording: Recording;
  readonly recordings: Recordings;
}): ReactElement {
  const wording = useWording();
  const [expanded, setExpanded] = useState(false);
  const playing = recordings.playing?.id === recording.id ? recordings.playing : undefined;
  const when = wording.recordingOf(recording.startedAt, recording.seconds);
  const state =
    recording.status === 'transcribed' ? '' : ` · ${wording.statuses[recording.status]}`;
  return (
    <ItemCard
      detail={`${when}${state}`}
      label={wording.show}
      leading={
        <IconTile
          accent={recording.status === 'recording' || recording.status === 'transcribing'}
          name={LEADING[recording.status]}
        />
      }
      onToggle={() => setExpanded(!expanded)}
      open={expanded || playing !== undefined}
      title={<Heard recording={recording} />}
      trailing={<Actions recording={recording} recordings={recordings} />}
    >
      {expanded && recording.text !== '' && (
        <Text size="small" tone="muted">
          {recording.text}
        </Text>
      )}
      {playing && <Audio label={wording.listen} source={playing.source} />}
    </ItemCard>
  );
}

/**
 * A página da transcrição nas configurações: os modelos de fala (baixar, remover e escolher qual o
 * ditado usa) e as gravações
 * guardadas, em cartões, para achar um ditado que se perdeu, transcrever de novo e copiar o texto.
 */
export function RecordingsComponent(): ReactElement {
  const wording = useWording();
  const recordings = useRecordings();
  const list = recordings.list ?? [];
  return (
    <Stack align="stretch" gap="medium">
      <Field title={wording.modelTitle}>
        <ModelCards />
      </Field>
      <TuningComponent />
      <Field title={wording.recordings}>
        {recordings.failed && (
          <Text size="small" tone="danger">
            {recordings.failed}
          </Text>
        )}
        {recordings.list && list.length === 0 && (
          <Text size="small" tone="faint">
            {wording.empty}
          </Text>
        )}
        {list.map((recording) => (
          <RecordingCard key={recording.id} recording={recording} recordings={recordings} />
        ))}
      </Field>
    </Stack>
  );
}
