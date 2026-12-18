import { useState } from 'react';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import type {
  SpeechModel,
  SpeechModelId,
  SpeechModels,
} from '../../../../../shared/schemas/transcription.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

const MODEL = 'transcription/model';
const MODELS = 'transcription/models';

const WATCH = [{ channel: transcriptionEvents.changed.channel }];

/** O modelo escolhido (`null`: não deu para ler), relido a cada aviso da transcrição. */
function modelOf(): Resource<SpeechModel | null> {
  return {
    load: () =>
      window.verbo.transcription.model({}).then((model) => (model.ok ? model.value : null)),
    watch: WATCH,
  };
}

/** Os modelos e o escolhido (ou por que não vieram), relidos a cada aviso da transcrição. */
function modelsOf(): Resource<SpeechModels | string> {
  return {
    load: () =>
      window.verbo.transcription
        .models({})
        .then((models) => (models.ok ? models.value : models.error.message)),
    watch: WATCH,
  };
}

export interface SpeechModelState {
  /** Como o modelo escolhido está (`undefined` enquanto não veio). */
  readonly model: SpeechModel | undefined;
  /** Os modelos que o app sabe baixar, cada um com o estado dele (`undefined` enquanto não vieram). */
  readonly models: readonly SpeechModel[] | undefined;
  /** O modelo escolhido, pela lista (`undefined` enquanto ela não veio). */
  readonly selected: SpeechModelId | undefined;
  /** A lista dos modelos não veio (o motivo). */
  readonly failed: string | undefined;
  /** O último pedido não foi aceito: de qual modelo, e o motivo (para mostrar no cartão dele). */
  readonly refused: { readonly model: SpeechModelId; readonly message: string } | undefined;
  /** Começa a baixar o modelo; o andamento chega pelos avisos do servidor. */
  readonly download: (id: SpeechModelId) => Promise<void>;
  /** Remove os arquivos do modelo desta máquina. */
  readonly erase: (id: SpeechModelId) => Promise<void>;
  /** Escolhe o modelo que o ditado usa. */
  readonly select: (id: SpeechModelId) => Promise<void>;
}

/**
 * O modelo de fala escolhido nesta máquina e, com `catalog` (a página das configurações), também os
 * modelos que o app sabe baixar, com os botões de baixar, remover e escolher cada um.
 */
export function useSpeechModel(catalog = false): SpeechModelState {
  const chosen = useResources([MODEL], modelOf);
  const listed = useResources(catalog ? [MODELS] : [], modelsOf);
  const [refused, setRefused] = useState<SpeechModelState['refused']>();
  const model = chosen.values.get(MODEL) ?? undefined;
  const list = listed.values.get(MODELS);
  const models = typeof list === 'string' ? undefined : list;
  /** O modelo que uma ação devolveu, já no lugar dele (no escolhido e na lista). */
  const settle = (changed: SpeechModel): void => {
    if (model?.id === changed.id) chosen.put(MODEL, changed);
    if (models)
      listed.put(MODELS, {
        ...models,
        models: models.models.map((known) => (known.id === changed.id ? changed : known)),
      });
  };
  return {
    model,
    models: models?.models,
    selected: models?.selected,
    failed: typeof list === 'string' ? list : undefined,
    refused,
    download: async (id) => {
      const started = await window.verbo.transcription.download({ model: id });
      setRefused(started.ok ? undefined : { model: id, message: started.error.message });
      if (started.ok) settle(started.value);
    },
    erase: async (id) => {
      const erased = await window.verbo.transcription.erase({ model: id });
      setRefused(erased.ok ? undefined : { model: id, message: erased.error.message });
      if (erased.ok) settle(erased.value);
    },
    select: async (id) => {
      const picked = await window.verbo.transcription.select({ model: id });
      setRefused(picked.ok ? undefined : { model: id, message: picked.error.message });
      if (!picked.ok) return;
      listed.put(MODELS, picked.value);
      const now = picked.value.models.find((known) => known.id === picked.value.selected);
      if (now) chosen.put(MODEL, now);
    },
  };
}
