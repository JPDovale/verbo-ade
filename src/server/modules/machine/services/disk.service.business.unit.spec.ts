import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { RecordedMock as Containers } from '../../../shared/providers/containers/mocks/recorded.mock';
import { FixedMock as Meter } from '../../../shared/providers/meter/mocks/fixed.mock';
import { DiskRepository } from '../repositories/disk.repository';
import { DiskService } from './disk.service';

const GB = 1024 ** 3;

/** A pasta privada: 40 de 100 GB ocupados, no dispositivo 1. */
const OWN = ok({ device: 1, used: 40 * GB, free: 55 * GB, total: 100 * GB });

/** A raiz dos contêineres noutro disco (o 2), quase cheio. */
const APART = ok({ device: 2, used: 450 * GB, free: 50 * GB, total: 500 * GB });

/** A raiz dos contêineres noutro disco, mais vazio que o da pasta privada. */
const ROOMY = ok({ device: 2, used: 100 * GB, free: 400 * GB, total: 500 * GB });

/** O serviço, com os discos das pastas, a raiz dos contêineres e onde ele grava. */
function diskOf(
  volumes: ConstructorParameters<typeof Meter>[3],
  root: ConstructorParameters<typeof Containers>[1],
  disk: DiskRepository,
): DiskService {
  return new DiskService(
    new Meter({}, undefined, undefined, volumes),
    new Containers({}, root),
    disk,
  );
}

/** O disco da pasta privada como a máquina o mostra. */
const PRIVATE_VOLUME = { kind: 'private', used: 40 * GB, free: 55 * GB, total: 100 * GB } as const;

describe('DiskService', () => {
  test('[DISK0-BUS-U01] without containers, only the disk of the private folder, and it is kept', async () => {
    const disk = new DiskRepository();
    expect(await diskOf({ '/privada': OWN }, ok(null), disk).execute('/privada')).toStrictEqual({
      ok: true,
      value: [PRIVATE_VOLUME],
    });
    expect(disk.read()).toStrictEqual([PRIVATE_VOLUME]);
  });

  test('[DISK0-BUS-U02] the root of the containers on another device is the second disk, the fuller first', async () => {
    const disk = new DiskRepository();
    const containers = { kind: 'containers', used: 450 * GB, free: 50 * GB, total: 500 * GB };
    const service = diskOf(
      { '/privada': OWN, '/var/lib/docker': APART },
      ok('/var/lib/docker'),
      disk,
    );
    expect(await service.execute('/privada')).toStrictEqual({
      ok: true,
      value: [containers, PRIVATE_VOLUME],
    });
    expect(disk.read()).toStrictEqual([containers, PRIVATE_VOLUME]);
  });

  test('[DISK0-BUS-U03] a roomier disk of the containers comes after the private folder', async () => {
    const service = diskOf(
      { '/privada': OWN, '/dados': ROOMY },
      ok('/dados'),
      new DiskRepository(),
    );
    expect(await service.execute('/privada')).toStrictEqual({
      ok: true,
      value: [
        PRIVATE_VOLUME,
        { kind: 'containers', used: 100 * GB, free: 400 * GB, total: 500 * GB },
      ],
    });
  });

  test('[DISK0-BUS-U04] the root of the containers on the same device is the same disk: only one', async () => {
    const same = ok({ device: 1, used: 40 * GB, free: 55 * GB, total: 100 * GB });
    const service = diskOf(
      { '/privada': OWN, '/var/lib/docker': same },
      ok('/var/lib/docker'),
      new DiskRepository(),
    );
    expect(await service.execute('/privada')).toStrictEqual({ ok: true, value: [PRIVATE_VOLUME] });
  });

  test('[DISK0-BUS-U05] containers that fail, or whose root cannot be read, leave the private folder alone', async () => {
    const failing = diskOf(
      { '/privada': OWN },
      fail({ code: 'docker-failed', message: 'docker info: sem daemon' }),
      new DiskRepository(),
    );
    const unreadable = diskOf({ '/privada': OWN }, ok('/sumiu'), new DiskRepository());
    expect(await failing.execute('/privada')).toStrictEqual({ ok: true, value: [PRIVATE_VOLUME] });
    expect(await unreadable.execute('/privada')).toStrictEqual({
      ok: true,
      value: [PRIVATE_VOLUME],
    });
  });

  test('[DISK0-BUS-U06] the private folder that cannot be read is the error, and nothing is written', async () => {
    const disk = new DiskRepository();
    disk.write([PRIVATE_VOLUME]);
    expect(
      await diskOf({ '/var/lib/docker': APART }, ok('/var/lib/docker'), disk).execute('/privada'),
    ).toStrictEqual({
      ok: false,
      error: { code: 'disk-unreadable', message: 'Sem disco em /privada.' },
    });
    expect(disk.read()).toStrictEqual([PRIVATE_VOLUME]);
  });
});
