import { useCallback } from 'react';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import type { Dictation, Tuning } from '../../../../../shared/schemas/transcription.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type TuningState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly tuning: Tuning }
  | { readonly status: 'failed'; readonly message: string };

export interface DictationTuning {
  readonly state: TuningState;
  /** Grava os ajustes do ditado: o erro, se não deu (`null`, se deu). */
  readonly save: (dictation: Dictation) => Promise<string | null>;
}

/** A chave dos ajustes do ditado no store dos recursos. */
const KEY = 'transcription/tuning';

/** Os ajustes lidos (ou por que não deu), relidos a cada `transcription:changed`. */
const resource: Resource<TuningState> = {
  load: () =>
    window.verbo.transcription
      .tuning({})
      .then((read): TuningState =>
        read.ok
          ? { status: 'ready', tuning: read.value }
          : { status: 'failed', message: read.error.message },
      ),
  watch: [{ channel: transcriptionEvents.changed.channel }],
};

/**
 * Os ajustes do ditado no servidor (o tamanho do pedaço, as threads do modelo de fala e a supressão
 * de ruído, com os padrões e os núcleos da máquina), relidos quando o servidor avisa que a
 * transcrição mudou, e gravá-los.
 */
export function useTuning(): DictationTuning {
  const { values, put } = useResources([KEY], () => resource);
  const save = useCallback(
    async (dictation: Dictation): Promise<string | null> => {
      const saved = await window.verbo.transcription.tune({ dictation });
      if (!saved.ok) return saved.error.message;
      put(KEY, { status: 'ready', tuning: saved.value });
      return null;
    },
    [put],
  );
  return { state: values.get(KEY) ?? { status: 'loading' }, save };
}
