import { execFile } from 'node:child_process';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GpuProvider, type Gpu } from '../gpu.provider';

/** As colunas do `nvidia-smi`, sem cabeçalho nem unidades: o nome, o uso (%) e a memória usada e a total (MiB). */
const ARGS = [
  '--query-gpu=name,utilization.gpu,memory.used,memory.total',
  '--format=csv,noheader,nounits',
];

const MIB = 1024 ** 2;

/**
 * Quanto se espera, além do prazo, o processo parado fechar: um preso no driver (a GPU que caiu) não
 * fecha nem com o SIGKILL, e o `execFile` nunca responderia.
 */
const CLOSE_GRACE_MS = 500;

/** Um número das colunas (sem sinal); o resto (`[N/A]`, `[Not Supported]`, vazio) não se lê. */
const NUMBER = /^\d+(?:\.\d+)?$/;

/**
 * Roda o programa sem segurar o servidor, com o prazo dado (ms), e devolve a saída; rejeita com o
 * erro do `execFile` quando ele falha (o `code` `ENOENT` quando o programa não existe, `killed` quando
 * o prazo venceu).
 */
export type Query = (file: string, args: readonly string[], timeout: number) => Promise<string>;

function queried(file: string, args: readonly string[], timeout: number): Promise<string> {
  return new Promise((done, failed) => {
    // SIGKILL: um nvidia-smi preso no driver pode ignorar o SIGTERM, e o `execFile` só responde quando
    // o processo fecha.
    const options = { encoding: 'utf8', timeout, killSignal: 'SIGKILL' } as const;
    execFile(file, [...args], options, (error, stdout) => {
      if (error) failed(error);
      else done(stdout);
    });
  });
}

/** Uma coluna numérica, ou `null` quando ela não se lê. */
function numberOf(text: string | undefined): number | null {
  const trimmed = (text ?? '').trim();
  return NUMBER.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Uma linha do `nvidia-smi`: o nome (que pode ter vírgula) e as três colunas numéricas do fim. Uma
 * linha com `[N/A]`, sem nome, sem a memória total ou torta fica de fora.
 */
function gpuOf(line: string): Gpu[] {
  const parts = line.split(',');
  const name = parts.slice(0, -3).join(',').trim();
  const [used = null, memoryUsed = null, memoryTotal = null] = parts.slice(-3).map(numberOf);
  if (name === '' || used === null || memoryUsed === null || memoryTotal === null) return [];
  if (memoryTotal === 0) return [];
  return [{ name, used, memory: { used: memoryUsed * MIB, total: memoryTotal * MIB } }];
}

/** Um campo do erro do `execFile` (o `code`, o `killed`), sem saber se ele o tem. */
function fieldOf(error: unknown, field: 'code' | 'killed'): unknown {
  return error instanceof Error && field in error ? Reflect.get(error, field) : undefined;
}

/** Por que o `nvidia-smi` não respondeu: o prazo vencido, ou a falha dele. */
function unreadable(error: unknown, timeout: number): Result<never, AppError> {
  if (fieldOf(error, 'killed') === true) {
    return fail({
      code: 'gpu-unreadable',
      message: `O nvidia-smi não respondeu em ${String(timeout)} ms.`,
    });
  }
  const message = error instanceof Error ? error.message : String(error);
  return fail({ code: 'gpu-unreadable', message: `O nvidia-smi falhou: ${message}` });
}

/**
 * As GPUs NVIDIA pelo `nvidia-smi`: o uso e a memória de cada uma, com a memória de MiB em bytes. Sem
 * o programa, ou com ele sem nenhuma linha, a máquina não tem GPU; com linhas que não se leem, é o
 * erro.
 */
export class NvidiaSmiAdapter extends GpuProvider {
  constructor(
    private readonly query: Query = queried,
    private readonly grace: number = CLOSE_GRACE_MS,
  ) {
    super();
  }

  override async read(timeout: number): Promise<Result<readonly Gpu[] | null, AppError>> {
    try {
      const lines = (await this.bounded(timeout)).split('\n').filter((line) => line.trim() !== '');
      if (lines.length === 0) return ok(null);
      const gpus = lines.flatMap(gpuOf);
      if (gpus.length > 0) return ok(gpus);
      return fail({
        code: 'gpu-unreadable',
        message: 'O nvidia-smi respondeu sem nenhuma GPU que se lê.',
      });
    } catch (error) {
      // O programa que não existe é a máquina sem GPU; o resto (o prazo, o driver fora) é o erro.
      return fieldOf(error, 'code') === 'ENOENT' ? ok(null) : unreadable(error, timeout);
    }
  }

  /**
   * A saída do `nvidia-smi`, ou o prazo vencido quando ele não responde nem depois do prazo e da
   * folga: a leitura sempre termina, e o uso da máquina não fica esperando por ela.
   */
  private async bounded(timeout: number): Promise<string> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, expired) => {
      timer = setTimeout(() => {
        expired(Object.assign(new Error('nvidia-smi did not close'), { killed: true }));
      }, timeout + this.grace);
    });
    try {
      return await Promise.race([this.query('nvidia-smi', ARGS, timeout), late]);
    } finally {
      clearTimeout(timer);
    }
  }
}
