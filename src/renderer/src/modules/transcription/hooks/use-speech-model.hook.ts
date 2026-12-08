import { useState } from 'react';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import type { SpeechModel } from '../../../../../shared/schemas/transcription.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

const KEY = 'transcription/model';

/** O modelo de fala (`null`: não deu para ler), relido a cada aviso da transcrição. */
function resourceOf(): Resource<SpeechModel | null> {
  return {
    load: () =>
      window.verbo.transcription.model({}).then((model) => (model.ok ? model.value : null)),
    watch: [{ channel: transcriptionEvents.changed.channel }],
  };
}

export interface SpeechModelState {
  /** Como o modelo está (`undefined` enquanto não veio). */
  readonly model: SpeechModel | undefined;
  /** O pedido de download não foi aceito (o motivo). */
  readonly failed: string | undefined;
  /** Começa a baixar o modelo; o andamento chega pelos avisos do servidor. */
  readonly download: () => Promise<void>;
}

/** O modelo de fala desta máquina e o botão de baixá-lo. */
export function useSpeechModel(): SpeechModelState {
  const resources = useResources([KEY], resourceOf);
  const [failed, setFailed] = useState<string>();
  return {
    model: resources.values.get(KEY) ?? undefined,
    failed,
    download: async () => {
      const started = await window.verbo.transcription.download({});
      setFailed(started.ok ? undefined : started.error.message);
      if (started.ok) resources.put(KEY, started.value);
    },
  };
}
