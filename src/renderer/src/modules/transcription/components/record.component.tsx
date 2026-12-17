import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { Waveform } from '../../../design-system/primitives/waveform.primitive';
import { useRecorder, type Dictating } from '../hooks/use-recorder.hook';
import { useSpeechModel } from '../hooks/use-speech-model.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O ditado avisa a caixa da mensagem: o começo, o texto parcial, o final, o cancelamento e a falha. */
export interface RecordProps extends Dictating {
  /** Sem como mandar a mensagem: o ditado também fica parado. */
  readonly disabled: boolean;
}

/**
 * O ditado na caixa da mensagem, no espaço livre da linha: o microfone para começar, encostado à
 * direita (sem o modelo de fala baixado, ele não grava e diz onde baixar); gravando, a parede de
 * ondas do som ocupando o espaço livre, o botão de cancelar (a gravação fica guardada, interrompida)
 * e o de terminar (que transcreve); depois, o aviso de que o texto está vindo.
 */
export function RecordComponent({ disabled, onFailure, ...dictating }: RecordProps): ReactElement {
  const wording = useWording();
  const { state, start, stop, cancel, level } = useRecorder({ ...dictating, onFailure });
  const ready = useSpeechModel().model?.status === 'ready';
  if (state.step === 'recording')
    return (
      <>
        <Waveform sample={level} />
        <IconButton
          icon="close"
          label={wording.cancel}
          onPress={() => void cancel()}
          shape="field"
        />
        <IconButton
          icon="finishRecording"
          label={wording.stop}
          onPress={() => void stop()}
          shape="field"
        />
      </>
    );
  if (state.step === 'transcribing')
    return (
      <>
        <Spacer />
        <Stack align="center" direction="row" gap="tiny">
          <Icon name="loading" size="tiny" tone="faint" />
          <Text inline size="small" tone="faint">
            {wording.transcribing}
          </Text>
        </Stack>
      </>
    );
  return (
    <>
      <Spacer />
      <IconButton
        disabled={disabled || state.step === 'starting'}
        icon="record"
        label={wording.record}
        onPress={() => (ready ? void start() : onFailure(wording.needsModel))}
        shape="field"
      />
    </>
  );
}
