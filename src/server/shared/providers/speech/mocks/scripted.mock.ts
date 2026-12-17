import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SpeechProvider, type SpeechFiles } from '../speech.provider';

/** A resposta do ouvido: a mesma para tudo, ou uma conforme os tamanhos dos trechos ouvidos. */
type Reply = Result<string, AppError> | ((samples: readonly number[]) => Result<string, AppError>);

/**
 * Um ouvido de mentira: devolve o texto (ou o erro) que a spec deu e guarda o que ouviu e cada vez
 * que pediram o modelo na memória. `hold` segura as transcrições que começarem depois dele até
 * `release`, para a spec ver o que acontece com uma em andamento.
 */
export class ScriptedMock extends SpeechProvider {
  readonly heard: {
    readonly files: SpeechFiles;
    readonly samples: number[];
    readonly rate: number;
  }[] = [];

  readonly loaded: { readonly files: SpeechFiles; readonly rate: number }[] = [];

  private gate: Promise<void> | undefined;
  private open: (() => void) | undefined;

  constructor(
    private readonly reply: Reply = ok(''),
    private readonly loading: Result<null, AppError> = ok(null),
  ) {
    super();
  }

  override load(files: SpeechFiles, rate: number): Promise<Result<SpeechFiles, AppError>> {
    this.loaded.push({ files, rate });
    return Promise.resolve(this.loading.ok ? ok(files) : fail(this.loading.error));
  }

  override async transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>> {
    const samples = segments.map((segment) => segment.length);
    this.heard.push({ files, samples, rate });
    await this.gate;
    const reply = typeof this.reply === 'function' ? this.reply(samples) : this.reply;
    return reply.ok ? ok(reply.value) : fail(reply.error);
  }

  /** As transcrições que começarem daqui em diante esperam `release`. */
  hold(): void {
    this.gate = new Promise((resolve) => {
      this.open = resolve;
    });
  }

  /** Solta as transcrições seguradas (e as próximas não esperam mais). */
  release(): void {
    this.open?.();
    this.gate = undefined;
    this.open = undefined;
  }
}
