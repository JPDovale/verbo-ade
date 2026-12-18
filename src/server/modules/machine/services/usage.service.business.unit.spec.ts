import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/gpu/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from './usage.service';
import { DiskRepository } from '../repositories/disk.repository';
import { GpuRepository } from '../repositories/gpu.repository';

const GB = 1024 ** 3;

/** O uso de uma máquina parada, de um núcleo e 1 GB, sem discos nem GPU. */
const IDLE = { cpu: 0, cores: 1, memory: { used: 0, total: GB } };

const RTX = { name: 'GeForce RTX 4090', used: 80, memory: { used: 20 * GB, total: 24 * GB } };
const SMALL = { name: 'GeForce RTX 3060', used: 20, memory: { used: 2 * GB, total: 12 * GB } };
const BROKEN = { code: 'gpu-unreadable', message: 'A GPU não respondeu.' };

/** O uso com o medidor, os discos, a GPU de roteiro (sem roteiro, sem GPU) e o que se sabe dela. */
function usageOf(
  meter = new FixedMock(),
  disk = new DiskRepository(),
  gpu = new ScriptedMock(),
  known = new GpuRepository(),
): UsageService {
  return new UsageService(meter, disk, gpu, known);
}

describe('UsageService', () => {
  test('[MCUSGS-BUS-U01] the CPU is the share of the whole machine, and the memory is the used and the total', async () => {
    const meter = new FixedMock({}, { cores: 8, memory: 32 * GB }, { cpu: 200, memory: 12 * GB });
    expect(await usageOf(meter).execute()).toStrictEqual({
      ok: true,
      value: { cpu: 25, cores: 8, memory: { used: 12 * GB, total: 32 * GB } },
    });
  });

  test('[MCUSGS-BUS-U02] never past the whole machine, in CPU or in memory', async () => {
    const meter = new FixedMock({}, { cores: 2, memory: 4 * GB }, { cpu: 230, memory: 5 * GB });
    expect(await usageOf(meter).execute()).toStrictEqual({
      ok: true,
      value: { cpu: 100, cores: 2, memory: { used: 4 * GB, total: 4 * GB } },
    });
  });

  test('[MCUSGS-BUS-U03] an idle machine spends nothing', async () => {
    expect(await usageOf().execute()).toStrictEqual({
      ok: true,
      value: { cpu: 0, cores: 1, memory: { used: 0, total: GB } },
    });
  });

  test('[MCUSGS-BUS-U04] without a reading of the disks the usage has no disk; with one, the disk is the reading', async () => {
    const disk = new DiskRepository();
    const usage = usageOf(new FixedMock(), disk);
    const volumes = [
      { kind: 'containers', used: 90 * GB, free: 10 * GB, total: 100 * GB },
      { kind: 'private', used: 20 * GB, free: 80 * GB, total: 100 * GB },
    ] as const;
    expect(await usage.execute()).toStrictEqual({
      ok: true,
      value: { cpu: 0, cores: 1, memory: { used: 0, total: GB } },
    });
    disk.write(volumes);
    expect(await usage.execute()).toStrictEqual({
      ok: true,
      value: { cpu: 0, cores: 1, memory: { used: 0, total: GB }, disk: [...volumes] },
    });
  });

  test('[MCUSGS-BUS-U05] with a GPU, the usage carries each one with its use and memory, the most used first', async () => {
    const gpu = new ScriptedMock([ok([SMALL, RTX])]);
    const known = new GpuRepository();
    expect(
      await usageOf(new FixedMock(), new DiskRepository(), gpu, known).execute(),
    ).toStrictEqual({ ok: true, value: { ...IDLE, gpu: [RTX, SMALL] } });
    expect(known.read()).toBe('present');
  });

  test('[MCUSGS-BUS-U06] without a GPU the usage has none, and the tool is not run again: one reading for the life of the server', async () => {
    const gpu = new ScriptedMock([ok(null), ok([RTX])]);
    const known = new GpuRepository();
    const usage = usageOf(new FixedMock(), new DiskRepository(), gpu, known);
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(gpu.timeouts).toStrictEqual([5_000]);
    expect(known.read()).toBe('absent');
  });

  test('[MCUSGS-BUS-U07] a first reading that fails is a machine without a GPU: the usage answers without it and never reads it again', async () => {
    const gpu = new ScriptedMock([fail(BROKEN), ok([RTX])]);
    const known = new GpuRepository();
    const usage = usageOf(new FixedMock(), new DiskRepository(), gpu, known);
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(gpu.timeouts).toStrictEqual([5_000]);
    expect(known.read()).toBe('absent');
  });

  test('[MCUSGS-BUS-U08] a first reading that throws does not fail the usage and does not stay checking: the machine is without a GPU', async () => {
    const gpu = new ScriptedMock(['rejects', ok([RTX])]);
    const known = new GpuRepository();
    const usage = usageOf(new FixedMock(), new DiskRepository(), gpu, known);
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(known.read()).toBe('absent');
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(gpu.timeouts).toStrictEqual([5_000]);
  });

  test('[MCUSGS-BUS-U09] with a GPU already seen, a reading that fails or throws only leaves it out of that answer, and the next one reads it again, with a shorter deadline', async () => {
    const gpu = new ScriptedMock([ok([RTX]), fail(BROKEN), 'rejects', ok(null), ok([SMALL])]);
    const known = new GpuRepository();
    const usage = usageOf(new FixedMock(), new DiskRepository(), gpu, known);
    expect(await usage.execute()).toStrictEqual({ ok: true, value: { ...IDLE, gpu: [RTX] } });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: IDLE });
    expect(await usage.execute()).toStrictEqual({ ok: true, value: { ...IDLE, gpu: [SMALL] } });
    expect(gpu.timeouts).toStrictEqual([5_000, 1_000, 1_000, 1_000, 1_000]);
    expect(known.read()).toBe('present');
  });

  test('[MCUSGS-BUS-U10] two usages asked together before the first reading answers read the GPU once: the other answers without it', async () => {
    const gpu = new ScriptedMock([ok([RTX]), ok([SMALL])]);
    const usage = usageOf(new FixedMock(), new DiskRepository(), gpu);
    expect(await Promise.all([usage.execute(), usage.execute()])).toStrictEqual([
      { ok: true, value: { ...IDLE, gpu: [RTX] } },
      { ok: true, value: IDLE },
    ]);
    expect(gpu.timeouts).toStrictEqual([5_000]);
  });

  test('[MCUSGS-BUS-U11] the use of a GPU stays between 0 and 100, and its memory in use never past the total', async () => {
    const gpu = new ScriptedMock([
      ok([
        { name: 'Quente', used: 130, memory: { used: 30 * GB, total: 24 * GB } },
        { name: 'Fria', used: -5, memory: { used: -1, total: 8 * GB } },
      ]),
    ]);
    expect(await usageOf(new FixedMock(), new DiskRepository(), gpu).execute()).toStrictEqual({
      ok: true,
      value: {
        ...IDLE,
        gpu: [
          { name: 'Quente', used: 100, memory: { used: 24 * GB, total: 24 * GB } },
          { name: 'Fria', used: 0, memory: { used: 0, total: 8 * GB } },
        ],
      },
    });
  });

  test('[MCUSGS-BUS-U12] a machine with more GPUs than the usage carries keeps the 16 most used', async () => {
    const gpu = new ScriptedMock([ok([...Array.from({ length: 16 }, () => SMALL), RTX])]);
    expect(await usageOf(new FixedMock(), new DiskRepository(), gpu).execute()).toStrictEqual({
      ok: true,
      value: { ...IDLE, gpu: [RTX, ...Array.from({ length: 15 }, () => SMALL)] },
    });
  });

  test('[MCUSGS-BUS-U13] the CPU, the memory and the disks come as before next to the GPU', async () => {
    const meter = new FixedMock({}, { cores: 8, memory: 32 * GB }, { cpu: 200, memory: 12 * GB });
    const disk = new DiskRepository();
    disk.write([{ kind: 'private', used: 20 * GB, free: 80 * GB, total: 100 * GB }]);
    expect(await usageOf(meter, disk, new ScriptedMock([ok([RTX])])).execute()).toStrictEqual({
      ok: true,
      value: {
        cpu: 25,
        cores: 8,
        memory: { used: 12 * GB, total: 32 * GB },
        disk: [{ kind: 'private', used: 20 * GB, free: 80 * GB, total: 100 * GB }],
        gpu: [RTX],
      },
    });
  });
});
