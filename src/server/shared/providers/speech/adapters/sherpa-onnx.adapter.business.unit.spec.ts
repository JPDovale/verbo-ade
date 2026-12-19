import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fail, ok } from '../../../../../shared/kernel/result';
import { SherpaOnnxAdapter } from './sherpa-onnx.adapter';

const roots: string[] = [];

afterEach(() => {
  vi.useRealTimers();
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Os arquivos de um modelo que não está na máquina. */
const MISSING = {
  family: 'transducer',
  encoder: '/sem/modelo/encoder.int8.onnx',
  decoder: '/sem/modelo/decoder.int8.onnx',
  joiner: '/sem/modelo/joiner.int8.onnx',
  tokens: '/sem/modelo/tokens.txt',
} as const;

/** Uma pasta temporária com os arquivos dados, de mentira; devolve onde ela ficou. */
function folder(names: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sherpa-'));
  roots.push(dir);
  names.forEach((name) => writeFileSync(join(dir, name), 'x'));
  return dir;
}

/** Os quatro arquivos do modelo, de mentira, numa pasta temporária. */
function model() {
  const dir = folder(['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt']);
  return {
    family: 'transducer',
    encoder: join(dir, 'encoder.int8.onnx'),
    decoder: join(dir, 'decoder.int8.onnx'),
    joiner: join(dir, 'joiner.int8.onnx'),
    tokens: join(dir, 'tokens.txt'),
  } as const;
}

/** Os três arquivos de um Whisper numa pasta temporária, onde só os dados (`names`) existem. */
function whisper(names: readonly string[]) {
  const dir = folder(names);
  return {
    family: 'whisper',
    encoder: join(dir, 'turbo-encoder.int8.onnx'),
    decoder: join(dir, 'turbo-decoder.int8.onnx'),
    tokens: join(dir, 'turbo-tokens.txt'),
  } as const;
}

/** Os três arquivos do Whisper na pasta. */
const TURBO = ['turbo-encoder.int8.onnx', 'turbo-decoder.int8.onnx', 'turbo-tokens.txt'];

/** Um fluxo do addon de mentira: guarda quantas amostras recebeu. */
class Stream {
  size = 0;

  acceptWaveform(wave: { readonly samples: Float32Array }): void {
    this.size = wave.samples.length;
  }
}

/** O que o adapter pede ao carregar um modelo: só o que a spec confere. */
interface Config {
  readonly modelConfig: { readonly numThreads: number };
}

/**
 * O addon do sherpa-onnx de mentira: anota cada modelo carregado (a config que ele recebeu e com
 * quantas threads) e cada decodificação (o começo e o fim, pelo tamanho do trecho, e as threads do
 * reconhecedor que a fez), e segura cada decodificação até `finish`. O texto de um trecho é o tamanho
 * dele.
 */
function sherpa() {
  const log: string[] = [];
  const configs: Config[] = [];
  const threads: number[] = [];
  const decoded: number[] = [];
  const held: (() => void)[] = [];
  class OfflineRecognizer {
    constructor(private readonly config: Config) {}

    static createAsync(config: Config): Promise<OfflineRecognizer> {
      log.push('load');
      configs.push(config);
      threads.push(config.modelConfig.numThreads);
      return Promise.resolve(new OfflineRecognizer(config));
    }

    createStream(): Stream {
      return new Stream();
    }

    decodeAsync(stream: Stream): Promise<{ readonly text: string }> {
      log.push(`start ${String(stream.size)}`);
      decoded.push(this.config.modelConfig.numThreads);
      return new Promise((resolve) => {
        held.push(() => {
          log.push(`end ${String(stream.size)}`);
          resolve({ text: `t${String(stream.size)}` });
        });
      });
    }
  }
  return {
    native: () => ({ OfflineRecognizer }),
    log,
    threads,
    decoded,
    configs,
    finish: () => held.shift()?.(),
  };
}

/** Um minuto, em ms. */
const MINUTE = 60_000;

describe('SherpaOnnxAdapter', () => {
  test('[SHERPA-BUS-U01] says which file of the model is missing, without loading anything', async () => {
    expect(
      await new SherpaOnnxAdapter(() => 1, sherpa().native).transcribe(MISSING, [], 16_000),
    ).toStrictEqual(
      fail({
        code: 'model-missing',
        message: 'Falta um arquivo do modelo: /sem/modelo/encoder.int8.onnx',
      }),
    );
  });

  test('[SHERPA-BUS-U02] loading with a missing file of the model says which, without loading anything', async () => {
    const fake = sherpa();
    expect([
      await new SherpaOnnxAdapter(() => 1, fake.native).load(MISSING, 16_000),
      fake.log,
    ]).toStrictEqual([
      fail({
        code: 'model-missing',
        message: 'Falta um arquivo do modelo: /sem/modelo/encoder.int8.onnx',
      }),
      [],
    ]);
  });

  test('[SHERPA-BUS-U03] two transcriptions at the same time decode one after the other', async () => {
    vi.useFakeTimers();
    const fake = sherpa();
    const files = model();
    const adapter = new SherpaOnnxAdapter(() => 1, fake.native);
    const rest = adapter.transcribe(files, [new Int16Array(3)], 16_000);
    const background = adapter.transcribe(files, [new Int16Array(5)], 16_000);
    await vi.advanceTimersByTimeAsync(0);
    const during = [...fake.log];
    fake.finish();
    await vi.advanceTimersByTimeAsync(0);
    fake.finish();
    expect([during, await rest, await background, fake.log]).toStrictEqual([
      ['load', 'start 3'],
      ok('t3'),
      ok('t5'),
      ['load', 'start 3', 'end 3', 'start 5', 'end 5'],
    ]);
  });

  test('[SHERPA-BUS-U04] a transcription longer than 3 minutes keeps the model loaded', async () => {
    vi.useFakeTimers();
    const fake = sherpa();
    const files = model();
    const adapter = new SherpaOnnxAdapter(() => 1, fake.native);
    const long = adapter.transcribe(files, [new Int16Array(3)], 16_000);
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    const during = vi.getTimerCount();
    fake.finish();
    const heard = await long;
    const next = adapter.transcribe(files, [new Int16Array(5)], 16_000);
    await vi.advanceTimersByTimeAsync(0);
    fake.finish();
    expect([during, heard, await next, fake.log]).toStrictEqual([
      0,
      ok('t3'),
      ok('t5'),
      ['load', 'start 3', 'end 3', 'start 5', 'end 5'],
    ]);
  });

  test('[SHERPA-BUS-U05] loading again after 2 minutes renews the deadline of the model', async () => {
    vi.useFakeTimers();
    const fake = sherpa();
    const files = model();
    const adapter = new SherpaOnnxAdapter(() => 1, fake.native);
    const first = await adapter.load(files, 16_000);
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    await adapter.load(files, 16_000);
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    const atFour = [vi.getTimerCount(), [...fake.log]];
    await vi.advanceTimersByTimeAsync(MINUTE);
    const atFive = vi.getTimerCount();
    await adapter.load(files, 16_000);
    expect([first, atFour, atFive, fake.log]).toStrictEqual([
      ok(files),
      [1, ['load']],
      0,
      ['load', 'load'],
    ]);
  });

  test('[SHERPA-BUS-U06] the recognizer uses the threads read, and the same number keeps it loaded', async () => {
    const fake = sherpa();
    const files = model();
    const adapter = new SherpaOnnxAdapter(() => 6, fake.native);
    expect([
      await adapter.load(files, 16_000),
      await adapter.load(files, 16_000),
      fake.log,
      fake.threads,
    ]).toStrictEqual([ok(files), ok(files), ['load'], [6]]);
  });

  test('[SHERPA-BUS-U07] another number of threads loads a new recognizer at the next load', async () => {
    const fake = sherpa();
    const files = model();
    const chosen = { threads: 2 };
    const adapter = new SherpaOnnxAdapter(() => chosen.threads, fake.native);
    await adapter.load(files, 16_000);
    chosen.threads = 5;
    expect([await adapter.load(files, 16_000), fake.log, fake.threads]).toStrictEqual([
      ok(files),
      ['load', 'load'],
      [2, 5],
    ]);
  });

  test('[SHERPA-BUS-U08] a transcription under way ends with the recognizer it started with, and the next one uses the new threads', async () => {
    vi.useFakeTimers();
    const fake = sherpa();
    const files = model();
    const chosen = { threads: 2 };
    const adapter = new SherpaOnnxAdapter(() => chosen.threads, fake.native);
    const first = adapter.transcribe(files, [new Int16Array(3), new Int16Array(5)], 16_000);
    await vi.advanceTimersByTimeAsync(0);
    chosen.threads = 4;
    const loaded = await adapter.load(files, 16_000);
    fake.finish();
    await vi.advanceTimersByTimeAsync(0);
    fake.finish();
    const heard = await first;
    const next = adapter.transcribe(files, [new Int16Array(7)], 16_000);
    await vi.advanceTimersByTimeAsync(0);
    fake.finish();
    expect([heard, loaded, await next, fake.threads, fake.decoded]).toStrictEqual([
      ok('t3 t5'),
      ok(files),
      ok('t7'),
      [2, 4],
      [2, 2, 4],
    ]);
  });

  test('[SHERPA-BUS-U09] a Whisper loads as a Whisper in Portuguese, and a transducer as a transducer', async () => {
    const fake = sherpa();
    const turbo = whisper(TURBO);
    const parakeet = model();
    const adapter = new SherpaOnnxAdapter(() => 2, fake.native);
    await adapter.load(turbo, 16_000);
    await adapter.load(parakeet, 16_000);
    expect(fake.configs).toStrictEqual([
      {
        featConfig: { sampleRate: 16_000, featureDim: 128 },
        modelConfig: {
          whisper: {
            encoder: turbo.encoder,
            decoder: turbo.decoder,
            language: 'pt',
            task: 'transcribe',
            tailPaddings: -1,
          },
          tokens: turbo.tokens,
          numThreads: 2,
          provider: 'cpu',
          debug: 0,
        },
        decodingMethod: 'greedy_search',
      },
      {
        featConfig: { sampleRate: 16_000, featureDim: 80 },
        modelConfig: {
          transducer: {
            encoder: parakeet.encoder,
            decoder: parakeet.decoder,
            joiner: parakeet.joiner,
          },
          modelType: 'nemo_transducer',
          tokens: parakeet.tokens,
          numThreads: 2,
          provider: 'cpu',
          debug: 0,
        },
        decodingMethod: 'greedy_search',
      },
    ]);
  });

  test('[SHERPA-BUS-U10] asking for another model lets the previous one go: only one stays loaded', async () => {
    vi.useFakeTimers();
    const fake = sherpa();
    const turbo = whisper(TURBO);
    const parakeet = model();
    const adapter = new SherpaOnnxAdapter(() => 1, fake.native);
    await adapter.load(parakeet, 16_000);
    await adapter.load(parakeet, 16_000);
    const whisperHeard = adapter.transcribe(turbo, [new Int16Array(3)], 16_000);
    await vi.advanceTimersByTimeAsync(0);
    fake.finish();
    const heard = await whisperHeard;
    await adapter.load(parakeet, 16_000);
    expect([heard, fake.log]).toStrictEqual([
      ok('t3'),
      ['load', 'load', 'start 3', 'end 3', 'load'],
    ]);
  });

  test('[SHERPA-BUS-U11] a missing file of a Whisper says which, without loading anything', async () => {
    const fake = sherpa();
    const turbo = whisper(['turbo-encoder.int8.onnx', 'turbo-tokens.txt']);
    expect([
      await new SherpaOnnxAdapter(() => 1, fake.native).transcribe(turbo, [], 16_000),
      fake.log,
    ]).toStrictEqual([
      fail({ code: 'model-missing', message: `Falta um arquivo do modelo: ${turbo.decoder}` }),
      [],
    ]);
  });
});
