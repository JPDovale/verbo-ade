import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { ok } from '../../shared/kernel/result';
import { AppendHandler } from '../modules/transcription/handlers/append.handler';
import { AudioHandler } from '../modules/transcription/handlers/audio.handler';
import { CancelHandler } from '../modules/transcription/handlers/cancel.handler';
import { DownloadHandler } from '../modules/transcription/handlers/download.handler';
import { ListHandler } from '../modules/transcription/handlers/list.handler';
import { ModelHandler } from '../modules/transcription/handlers/model.handler';
import { RemoveHandler } from '../modules/transcription/handlers/remove.handler';
import { StartHandler } from '../modules/transcription/handlers/start.handler';
import { TranscribeHandler } from '../modules/transcription/handlers/transcribe.handler';
import { HeardRepository } from '../modules/transcription/repositories/heard.repository';
import { ModelRepository } from '../modules/transcription/repositories/model.repository';
import { RecordingsRepository } from '../modules/transcription/repositories/recordings.repository';
import { AppendService } from '../modules/transcription/services/append.service';
import { AudioService } from '../modules/transcription/services/audio.service';
import { CancelService } from '../modules/transcription/services/cancel.service';
import { DownloadService } from '../modules/transcription/services/download.service';
import { InterruptService } from '../modules/transcription/services/interrupt.service';
import { ListService } from '../modules/transcription/services/list.service';
import { ListenService } from '../modules/transcription/services/listen.service';
import { ModelService } from '../modules/transcription/services/model.service';
import { PreloadService } from '../modules/transcription/services/preload.service';
import { RemoveService } from '../modules/transcription/services/remove.service';
import { StartService } from '../modules/transcription/services/start.service';
import { TranscribeService } from '../modules/transcription/services/transcribe.service';
import { FetchAdapter } from '../shared/providers/download/adapters/fetch.adapter';
import { SherpaOnnxAdapter } from '../shared/providers/speech/adapters/sherpa-onnx.adapter';
import type { Assembled, Base } from './base';

/**
 * Quantos núcleos o modelo de fala usa: metade da máquina, até 4 (a máquina segue atendendo o resto
 * enquanto ele ouve).
 */
function speechThreads(): number {
  return Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
}

/** O addon nativo do modelo de fala, carregado só quando o modelo é usado pela primeira vez. */
function sherpa(): unknown {
  return createRequire(import.meta.url)('sherpa-onnx-node');
}

/**
 * A transcrição de voz: as gravações e o modelo de fala na pasta privada, o download do modelo e o
 * ouvido (o sherpa-onnx, na CPU), com o que já se ouviu da gravação no ar guardado na memória. Ao
 * subir, as gravações que ficaram no meio viram interrompidas. Não expõe nada.
 */
export function transcription(base: Base): Assembled<null> {
  const recordings = new RecordingsRepository(base.documents, base.transport);
  const model = new ModelRepository(base.documents, base.transport);
  const interrupt = new InterruptService(recordings);
  const speech = new SherpaOnnxAdapter(speechThreads(), sherpa);
  const heard = new HeardRepository(base.transport);
  const listen = new ListenService(recordings, model, heard, speech);
  return {
    handlers: [
      new ModelHandler(new ModelService(model)),
      new DownloadHandler(new DownloadService(model, new FetchAdapter())),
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
