import { createRequire } from 'node:module';
import { ok } from '../../shared/kernel/result';
import { AppendHandler } from '../modules/transcription/handlers/append.handler';
import { AudioHandler } from '../modules/transcription/handlers/audio.handler';
import { CancelHandler } from '../modules/transcription/handlers/cancel.handler';
import { DownloadHandler } from '../modules/transcription/handlers/download.handler';
import { EraseHandler } from '../modules/transcription/handlers/erase.handler';
import { ListHandler } from '../modules/transcription/handlers/list.handler';
import { ModelHandler } from '../modules/transcription/handlers/model.handler';
import { ModelsHandler } from '../modules/transcription/handlers/models.handler';
import { RemoveHandler } from '../modules/transcription/handlers/remove.handler';
import { SelectHandler } from '../modules/transcription/handlers/select.handler';
import { StartHandler } from '../modules/transcription/handlers/start.handler';
import { TranscribeHandler } from '../modules/transcription/handlers/transcribe.handler';
import { TuneHandler } from '../modules/transcription/handlers/tune.handler';
import { TuningHandler } from '../modules/transcription/handlers/tuning.handler';
import { HeardRepository } from '../modules/transcription/repositories/heard.repository';
import { ModelRepository } from '../modules/transcription/repositories/model.repository';
import { RecordingsRepository } from '../modules/transcription/repositories/recordings.repository';
import { TuningRepository } from '../modules/transcription/repositories/tuning.repository';
import { AppendService } from '../modules/transcription/services/append.service';
import { AudioService } from '../modules/transcription/services/audio.service';
import { CancelService } from '../modules/transcription/services/cancel.service';
import { DownloadService } from '../modules/transcription/services/download.service';
import { EraseService } from '../modules/transcription/services/erase.service';
import { InterruptService } from '../modules/transcription/services/interrupt.service';
import { ListService } from '../modules/transcription/services/list.service';
import { ListenService } from '../modules/transcription/services/listen.service';
import { ModelService } from '../modules/transcription/services/model.service';
import { ModelsService } from '../modules/transcription/services/models.service';
import { PreloadService } from '../modules/transcription/services/preload.service';
import { RemoveService } from '../modules/transcription/services/remove.service';
import { SelectService } from '../modules/transcription/services/select.service';
import { StartService } from '../modules/transcription/services/start.service';
import { TranscribeService } from '../modules/transcription/services/transcribe.service';
import { TuneService } from '../modules/transcription/services/tune.service';
import { TuningService } from '../modules/transcription/services/tuning.service';
import { FetchAdapter } from '../shared/providers/download/adapters/fetch.adapter';
import { TreeAdapter } from '../shared/providers/meter/adapters/tree.adapter';
import { SherpaOnnxAdapter } from '../shared/providers/speech/adapters/sherpa-onnx.adapter';
import type { Assembled, Base } from './base';
import { processTree } from './system';

/** O addon nativo do modelo de fala, carregado só quando o modelo é usado pela primeira vez. */
function sherpa(): unknown {
  return createRequire(import.meta.url)('sherpa-onnx-node');
}

/**
 * A transcrição de voz: as gravações, os modelos de fala, a escolha de um deles e os ajustes do
 * ditado na pasta privada; o download de cada modelo e o ouvido (o sherpa-onnx, na CPU, com as
 * threads dos ajustes, até os núcleos da máquina), com o que já se ouviu da gravação no ar (e o
 * modelo dela) guardado na memória. Ao subir, as gravações que ficaram no meio viram interrompidas.
 * Não expõe nada.
 */
export function transcription(base: Base): Assembled<null> {
  const recordings = new RecordingsRepository(base.documents, base.transport);
  const model = new ModelRepository(base.documents, base.transport);
  const interrupt = new InterruptService(recordings);
  const tuning = new TuningRepository(base.documents, new TreeAdapter(processTree), base.transport);
  const speech = new SherpaOnnxAdapter(() => tuning.threads(), sherpa);
  const heard = new HeardRepository(base.transport);
  const listen = new ListenService(recordings, model, heard, speech);
  return {
    handlers: [
      new ModelHandler(new ModelService(model)),
      new ModelsHandler(new ModelsService(model)),
      new DownloadHandler(new DownloadService(model, new FetchAdapter())),
      new SelectHandler(new SelectService(model)),
      new EraseHandler(new EraseService(model)),
      new StartHandler(
        new StartService(
          recordings,
          interrupt,
          base.clock,
          new PreloadService(heard, model, speech),
        ),
      ),
      new AppendHandler(new AppendService(recordings, listen)),
      new TranscribeHandler(new TranscribeService(recordings, model, speech, heard)),
      new ListHandler(new ListService(recordings)),
      new AudioHandler(new AudioService(recordings)),
      new RemoveHandler(new RemoveService(recordings, heard)),
      new CancelHandler(new CancelService(recordings, heard)),
      new TuningHandler(new TuningService(tuning)),
      new TuneHandler(new TuneService(tuning)),
    ],
    jobs: [
      {
        name: 'transcription',
        start: () => {
          const interrupted = interrupt.execute(['recording', 'transcribing']);
          return Promise.resolve(
            interrupted.ok
              ? ok(`${String(interrupted.value)} gravação(ões) interrompida(s)`)
              : interrupted,
          );
        },
        stop: () => Promise.resolve(ok('parado')),
      },
    ],
    exports: null,
  };
}
