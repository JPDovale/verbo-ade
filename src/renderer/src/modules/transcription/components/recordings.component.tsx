import { useState, type ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Audio } from '../../../design-system/primitives/audio.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Recording } from '../../../../../shared/schemas/transcription.schema';
import { useRecordings, type Recordings } from '../hooks/use-recordings.hook';
import { useSpeechModel, type SpeechModelState } from '../hooks/use-speech-model.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O controle do modelo, à direita da linha: pronto, o botão de baixar, o andamento ou o erro. */
function ModelControl({ speech }: { readonly speech: SpeechModelState }): ReactElement | null {
  const wording = useWording();
  const { model } = speech;
  if (!model) return null;
  if (model.status === 'ready')
    return (
      <Text inline size="small" tone="positive">
        {wording.modelReady}
      </Text>
    );
  if (model.status === 'downloading')
    return (
      <Stack align="end" gap="tiny">
        <Text inline numeric size="small" tone="faint">
          {wording.modelDownloading(model.received, model.total)}
        </Text>
        <Meter tone="ok" used={(model.received / Math.max(1, model.total)) * 100} />
      </Stack>
    );
  return (
    <Button icon="update" onPress={() => void speech.download()} variant="secondary">
      {model.status === 'failed' ? wording.downloadAgain : wording.download}
    </Button>
  );
}

/** O modelo de fala: o que ele é, quanto ocupa e como ele está nesta máquina. */
function ModelCard(): ReactElement {
  const wording = useWording();
  const speech = useSpeechModel();
  const { model } = speech;
  const problem = model?.status === 'failed' ? wording.modelFailed(model.error ?? '') : undefined;
  return (
    <Card>
      <SettingRow
        description={model ? wording.modelAbout(model.name, model.total) : ''}
        title={wording.modelTitle}
      >
        <ModelControl speech={speech} />
      </SettingRow>
      {model?.status === 'missing' && (
        <Text size="small" tone="faint">
          {wording.modelMissing}
        </Text>
      )}
      {(problem ?? speech.failed) && (
        <Text size="small" tone="danger">
          {problem ?? speech.failed}
        </Text>
      )}
    </Card>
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

/** Uma gravação: quando, quanto, o estado, o texto e as ações (ouvir, transcrever, copiar, apagar). */
function RecordingLine({
  recording,
  recordings,
}: {
  readonly recording: Recording;
  readonly recordings: Recordings;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Stack align="center" direction="row" gap="small">
        <Text inline numeric size="small">
          {wording.recordingOf(recording.startedAt, recording.seconds)}
        </Text>
        <Text inline size="small" tone={recording.status === 'failed' ? 'danger' : 'faint'}>
          {wording.statuses[recording.status]}
        </Text>
        <Spacer />
        <Actions recording={recording} recordings={recordings} />
      </Stack>
      <Text size="small" tone={recording.text === '' ? 'faint' : 'muted'}>
        {recording.text === '' ? (recording.error ?? wording.noText) : recording.text}
      </Text>
      {recordings.playing?.id === recording.id && (
        <Audio label={wording.listen} source={recordings.playing.source} />
      )}
    </Stack>
  );
}

/**
 * A página da transcrição nas configurações: o modelo de fala (baixar uma vez) e as gravações
 * guardadas, para achar um ditado que se perdeu, transcrever de novo e copiar o texto.
 */
export function RecordingsComponent(): ReactElement {
  const wording = useWording();
  const recordings = useRecordings();
  const list = recordings.list ?? [];
  return (
    <Stack align="stretch" gap="small">
      <ModelCard />
      <Card>
        <SectionHeader title={wording.recordings} />
        <Text size="small" tone="faint">
          {wording.recordingsAbout}
        </Text>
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
        <Stack align="stretch" divided gap="small">
          {list.map((recording) => (
            <RecordingLine key={recording.id} recording={recording} recordings={recordings} />
          ))}
        </Stack>
      </Card>
    </Stack>
  );
}
