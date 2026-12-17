import { join } from 'node:path';
import { unpacked } from '../../shared/kernel/asar';
import { cycle } from '../../shared/kernel/background';
import type { Job } from '../../shared/kernel/job';
import { ok } from '../../shared/kernel/result';
import { LimitHandler } from '../modules/machine/handlers/limit.handler';
import { LimitsHandler } from '../modules/machine/handlers/limits.handler';
import { UsageHandler } from '../modules/machine/handlers/usage.handler';
import { DiskRepository } from '../modules/machine/repositories/disk.repository';
import { LimitsRepository } from '../modules/machine/repositories/limits.repository';
import { DiskService } from '../modules/machine/services/disk.service';
import { LimitService } from '../modules/machine/services/limit.service';
import { LimitsService } from '../modules/machine/services/limits.service';
import { UsageService } from '../modules/machine/services/usage.service';
import { DockerCliAdapter } from '../shared/providers/containers/adapters/docker-cli.adapter';
import { FsAdapter } from '../shared/providers/documents/adapters/fs.adapter';
import { TreeAdapter } from '../shared/providers/meter/adapters/tree.adapter';
import type { Assembled, Base } from './base';
import { processTree } from './system';

/** De quanto em quanto tempo os discos da máquina são lidos de novo (5 minutos). */
const DISK_MS = 5 * 60_000;

/** O que a máquina expõe às filas: os limites dela (um só, com quem avisar quando mudam). */
export interface Machine {
  readonly limits: LimitsRepository;
}

/**
 * Os contêineres desta máquina, só para dizer onde guardam os dados: a raiz não depende do launcher
 * dos sandboxes, mas o adapter pede o dele (o mesmo caminho que os sandboxes usam).
 */
function containers(): DockerCliAdapter {
  const system = process.platform === 'win32' ? 'windows' : 'posix';
  return new DockerCliAdapter({
    launchers: unpacked(join(import.meta.dirname, '..', '..', 'resources', 'bin', system)),
    runtime: process.execPath,
    entry: join(import.meta.dirname, 'server.js'),
    files: (folder) => new FsAdapter(folder),
  });
}

/**
 * O trabalho da máquina: lê os discos ao subir o servidor e de novo a cada 5 minutos (o sistema de
 * arquivos da pasta privada e o dos contêineres, quando é outro); uma leitura que falha fica no
 * registro, e a próxima tenta de novo.
 */
function machineJob(base: Base, disk: DiskService): Job {
  const halt = new AbortController();
  const failed = (error: unknown): void => {
    base.log.write({
      level: 'error',
      scope: 'machine',
      message: 'A leitura do disco lançou.',
      error,
    });
  };
  async function reading(): Promise<void> {
    const read = await disk.execute(base.secret);
    if (!read.ok) base.log.write({ level: 'warn', scope: 'machine', message: read.error.message });
    await base.clock.sleep(DISK_MS);
  }
  return {
    name: 'machine',
    start: () => {
      cycle({ step: reading, rest: () => base.clock.sleep(DISK_MS), stop: halt.signal, failed });
      return Promise.resolve(ok('o disco é lido de 5 em 5 minutos'));
    },
    stop: () => {
      halt.abort();
      return Promise.resolve(ok('leitura do disco parada'));
    },
  };
}

/**
 * A máquina do servidor: o quanto ela gasta (a CPU, a memória e os discos, lidos de 5 em 5 minutos)
 * e quantos trabalhos rodam nela ao mesmo tempo, somando todos os projetos (o `machine.yaml` da
 * pasta privada).
 */
export function machine(base: Base): Assembled<Machine> {
  const limits = new LimitsRepository(base.documents);
  const meter = new TreeAdapter(processTree);
  const disk = new DiskRepository();
  return {
    handlers: [
      new UsageHandler(new UsageService(meter, disk)),
      new LimitsHandler(new LimitsService(limits)),
      new LimitHandler(new LimitService(limits, base.transport)),
    ],
    jobs: [machineJob(base, new DiskService(meter, containers(), disk))],
    exports: { limits },
  };
}
