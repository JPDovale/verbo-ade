import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useRecorder } from '../hooks/use-recorder.hook';
import { useSpeechModel } from '../hooks/use-speech-model.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface RecordProps {
  /** Sem como mandar a mensagem: o ditado também fica parado. */
  readonly disabled: boolean;
  /** O texto transcrito, para ir à caixa da mensagem. */
  readonly onText: (text: string) => void;
  readonly onFailure: (message: string) => void;
}

/**
 * O ditado na caixa da mensagem: o microfone para começar (sem o modelo de fala baixado, ele não
 * grava e diz onde baixar); gravando, o nível do som, o tempo e o
 * botão de parar (que transcreve); depois, o aviso de que o texto está vindo.
 */
export function RecordComponent({ disabled, onText, onFailure }: RecordProps): ReactElement {
  const wording = useWording();
  const { state, start, stop } = useRecorder(onText, onFailure);
  const ready = useSpeechModel().model?.status === 'ready';
  if (state.step === 'recording')
    return (
      <Stack align="center" direction="row" gap="small">
        <IconButton icon="stop" label={wording.stop} onPress={() => void stop()} shape="field" />
        <Meter size="mini" tone="ok" used={state.level} />
        <Text inline numeric size="small" tone="faint">
          {wording.recording(state.seconds)}
        </Text>
      </Stack>
    );
  if (state.step === 'transcribing')
    return (
      <Stack align="center" direction="row" gap="tiny">
        <Icon name="loading" size="tiny" tone="faint" />
        <Text inline size="small" tone="faint">
          {wording.transcribing}
        </Text>
      </Stack>
    );
  return (
    <IconButton
      disabled={disabled || state.step === 'starting'}
      icon="record"
      label={wording.record}
      onPress={() => (ready ? void start() : onFailure(wording.needsModel))}
      shape="field"
    />
  );
}
