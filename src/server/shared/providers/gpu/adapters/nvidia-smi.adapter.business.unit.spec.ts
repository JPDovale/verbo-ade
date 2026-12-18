import { describe, expect, test } from 'vitest';
import { NvidiaSmiAdapter } from './nvidia-smi.adapter';

const MIB = 1024 ** 2;

/** Um `nvidia-smi` de mentira que responde a saída dada e anota cada chamada (o programa, os argumentos e o prazo). */
function answering(stdout: string, calls: string[] = []): NvidiaSmiAdapter {
  return new NvidiaSmiAdapter((file, args, timeout) => {
    calls.push([file, ...args, String(timeout)].join(' '));
    return Promise.resolve(stdout);
  });
}

/** Um `nvidia-smi` de mentira que rejeita com o erro dado, como o `execFile`. */
function failing(error: Error): NvidiaSmiAdapter {
  return new NvidiaSmiAdapter(() => Promise.reject(error));
}

describe('NvidiaSmiAdapter', () => {
  test('[NVIDIA-BUS-U01] reads each GPU from nvidia-smi, with its use and its memory from MiB to bytes, in the deadline given', async () => {
    const calls: string[] = [];
    const adapter = answering(
      'NVIDIA GeForce RTX 4090, 37, 8192, 24564\nNVIDIA A100-SXM4-80GB, 91, 70000, 81920\n',
      calls,
    );
    expect(await adapter.read(1000)).toStrictEqual({
      ok: true,
      value: [
        {
          name: 'NVIDIA GeForce RTX 4090',
          used: 37,
          memory: { used: 8192 * MIB, total: 24_564 * MIB },
        },
        {
          name: 'NVIDIA A100-SXM4-80GB',
          used: 91,
          memory: { used: 70_000 * MIB, total: 81_920 * MIB },
        },
      ],
    });
    expect(calls).toStrictEqual([
      'nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits 1000',
    ]);
  });

  test('[NVIDIA-BUS-U02] a machine without nvidia-smi has no GPU', async () => {
    const missing = Object.assign(new Error('spawn nvidia-smi ENOENT'), { code: 'ENOENT' });
    expect(await failing(missing).read(1000)).toStrictEqual({ ok: true, value: null });
  });

  test('[NVIDIA-BUS-U03] an nvidia-smi that lists no line has no GPU', async () => {
    expect(await answering('').read(1000)).toStrictEqual({ ok: true, value: null });
    expect(await answering('\n  \n').read(1000)).toStrictEqual({ ok: true, value: null });
  });

  test('[NVIDIA-BUS-U04] an nvidia-smi that ends with an error is gpu-unreadable, with what it said', async () => {
    const failed = Object.assign(
      new Error(
        'Command failed: nvidia-smi\nNVIDIA-SMI has failed because it could not communicate with the NVIDIA driver.',
      ),
      { code: 9 },
    );
    expect(await failing(failed).read(1000)).toStrictEqual({
      ok: false,
      error: {
        code: 'gpu-unreadable',
        message:
          'O nvidia-smi falhou: Command failed: nvidia-smi\nNVIDIA-SMI has failed because it could not communicate with the NVIDIA driver.',
      },
    });
  });

  test('[NVIDIA-BUS-U05] an nvidia-smi past the deadline is gpu-unreadable', async () => {
    const late = Object.assign(new Error('Command failed: nvidia-smi'), {
      killed: true,
      signal: 'SIGTERM',
    });
    expect(await failing(late).read(5000)).toStrictEqual({
      ok: false,
      error: { code: 'gpu-unreadable', message: 'O nvidia-smi não respondeu em 5000 ms.' },
    });
  });

  test('[NVIDIA-BUS-U09] an nvidia-smi that never closes, not even after the deadline, is gpu-unreadable all the same', async () => {
    const stuck = new NvidiaSmiAdapter(() => new Promise<string>(() => {}), 0);
    expect(await stuck.read(5)).toStrictEqual({
      ok: false,
      error: { code: 'gpu-unreadable', message: 'O nvidia-smi não respondeu em 5 ms.' },
    });
  });

  test('[NVIDIA-BUS-U06] a line with [N/A], without a name or crooked is left out, and the others are read', async () => {
    const adapter = answering(
      [
        'Tesla K80, [N/A], 100, 11441',
        'GeForce GTX 1080, 12, 512, 8192',
        ', 10, 10, 10',
        'Quadro, 5, 0, 0',
        'linha torta',
      ].join('\n'),
    );
    expect(await adapter.read(1000)).toStrictEqual({
      ok: true,
      value: [
        { name: 'GeForce GTX 1080', used: 12, memory: { used: 512 * MIB, total: 8192 * MIB } },
      ],
    });
  });

  test('[NVIDIA-BUS-U07] a name with a comma keeps it, since the numbers are the last three columns', async () => {
    expect(await answering('GPU, rev. 2, 50, 1024, 2048\n').read(1000)).toStrictEqual({
      ok: true,
      value: [{ name: 'GPU, rev. 2', used: 50, memory: { used: 1024 * MIB, total: 2048 * MIB } }],
    });
  });

  test('[NVIDIA-BUS-U08] an nvidia-smi whose lines do not read is gpu-unreadable', async () => {
    expect(await answering('No devices were found\n[N/A], [N/A]\n').read(1000)).toStrictEqual({
      ok: false,
      error: {
        code: 'gpu-unreadable',
        message: 'O nvidia-smi respondeu sem nenhuma GPU que se lê.',
      },
    });
  });
});
