import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SpeechProvider, type SpeechFiles } from '../speech.provider';

/** Um ouvido de mentira: devolve o texto (ou o erro) que a spec deu e guarda o que ouviu. */
export class ScriptedMock extends SpeechProvider {
  readonly heard: {
    readonly files: SpeechFiles;
    readonly samples: number[];
    readonly rate: number;
  }[] = [];

  constructor(private readonly reply: Result<string, AppError> = ok('')) {
    super();
  }

  override transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>> {
    this.heard.push({ files, samples: segments.map((segment) => segment.length), rate });
    return Promise.resolve(this.reply.ok ? ok(this.reply.value) : fail(this.reply.error));
  }
}
