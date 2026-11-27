import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from './paired.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-paired-'));
  dirs.push(dir);
  return dir;
}

const broken = { code: 'io', message: 'disco cheio' };

const laptop = {
  id: 'd1',
  name: 'Notebook',
  paired: '2026-11-26T12:00:00.000Z',
  seen: null,
};

const desktop = {
  id: 'd2',
  name: 'Desktop',
  paired: '2026-11-25T12:00:00.000Z',
  seen: '2026-11-26T08:00:00.000Z',
};

describe('PairedRepository', () => {
  test('[PAIRED-BUS-U01] without the file there are no devices', () => {
    expect(new PairedRepository(new FsAdapter(tempDir()), new MemoryMock()).all()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[PAIRED-BUS-U02] saves devices in devices.json, replacing the one with the same id', () => {
    const dir = tempDir();
    const devices = new PairedRepository(new FsAdapter(dir), new MemoryMock());
    const renamed = { ...laptop, name: 'Notebook novo' };
    expect(devices.save(laptop)).toStrictEqual({ ok: true, value: laptop });
    devices.save(desktop);
    expect(devices.save(renamed)).toStrictEqual({ ok: true, value: renamed });
    expect(JSON.parse(readFileSync(join(dir, 'devices.json'), 'utf8'))).toStrictEqual({
      version: 1,
      devices: [desktop, renamed],
    });
  });

  test('[PAIRED-BUS-U03] keeps the token of a device in the vault, under device-<id>', () => {
    const secrets = new MemoryMock();
    const devices = new PairedRepository(new FsAdapter(tempDir()), secrets);
    expect(devices.keep('d1', 'tok')).toStrictEqual({ ok: true, value: 'device-d1' });
    expect(devices.token('d1')).toStrictEqual({ ok: true, value: 'tok' });
    expect(secrets.read('device-d1')).toStrictEqual({ ok: true, value: 'tok' });
  });

  test('[PAIRED-BUS-U04] a device without a token is not-found', () => {
    const devices = new PairedRepository(new FsAdapter(tempDir()), new MemoryMock());
    expect(devices.token('d1')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "device-d1".' },
    });
  });

  test('[PAIRED-BUS-U05] removes the device and its token', () => {
    const secrets = new MemoryMock({ 'device-d1': 'tok', 'device-d2': 'outro' });
    const devices = new PairedRepository(new FsAdapter(tempDir()), secrets);
    devices.save(laptop);
    devices.save(desktop);
    expect(devices.remove('d1')).toStrictEqual({ ok: true, value: 'd1' });
    expect(devices.all()).toStrictEqual({ ok: true, value: [desktop] });
    expect(secrets.read('device-d1').ok).toBe(false);
    expect(secrets.read('device-d2')).toStrictEqual({ ok: true, value: 'outro' });
  });

  test('[PAIRED-BUS-U06] removing a device that is not paired is not-found', () => {
    const devices = new PairedRepository(new FsAdapter(tempDir()), new MemoryMock());
    expect(devices.remove('d9')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina pareada com o id "d9".' },
    });
  });

  test('[PAIRED-BUS-U07] a file out of the schema is invalid-devices, in every operation', () => {
    const documents = new FsAdapter(tempDir());
    documents.writeData('devices.json', { version: 2, devices: [] });
    const devices = new PairedRepository(documents, new MemoryMock());
    const error = {
      code: 'invalid-devices',
      message: 'devices.json: version: Invalid input: expected 1',
    };
    expect(devices.all()).toStrictEqual({ ok: false, error });
    expect(devices.save(laptop)).toStrictEqual({ ok: false, error });
    expect(devices.remove('d1')).toStrictEqual({ ok: false, error });
  });

  test('[PAIRED-BUS-U08] passes on a failure to read the file', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'devices.json': broken });
    const devices = new PairedRepository(documents, new MemoryMock());
    expect(devices.all()).toStrictEqual({ ok: false, error: broken });
  });

  test('[PAIRED-BUS-U09] passes on a failure to forget the token, after the device left the list', () => {
    const devices = new PairedRepository(
      new FsAdapter(tempDir()),
      new MemoryMock({}, { remove: broken }),
    );
    devices.save(laptop);
    expect(devices.remove('d1')).toStrictEqual({ ok: false, error: broken });
    expect(devices.all()).toStrictEqual({ ok: true, value: [] });
  });
});
