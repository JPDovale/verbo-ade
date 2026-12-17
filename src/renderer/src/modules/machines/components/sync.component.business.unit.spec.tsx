import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineSync } from '../../../../../shared/schemas/remote.schema';
import type { Machine } from '../hooks/use-fleet.hook';
import { SyncComponent } from './sync.component';

const farm: Machine = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  state: 'connected',
  error: null,
  server: { id: 'srv-1', name: 'fazenda', version: '0.0.9', build: 'abc' },
};

/** A remota com a sincronização dada (na versão 0.1.0 do app). */
function syncing(state: MachineSync['state'], more: Partial<MachineSync> = {}): Machine {
  return {
    ...farm,
    sync: { state, version: '0.1.0', received: null, total: null, reason: null, ...more },
  };
}

/** Os textos à mostra, cada um com a cor dele. */
function shown(machine: Machine): (readonly [string | null, string])[] {
  const { container } = render(<SyncComponent machine={machine} />);
  return [...container.querySelectorAll('p')].map((line) => [line.textContent, line.className]);
}

const MUTED = 'text-xs text-muted';
const FAINT = 'text-xs text-faint';
const DANGER = 'text-xs text-danger';

describe('SyncComponent', () => {
  test('[SYNC0-BUS-U01] each step of the sync in a sentence: up to date, installing, waiting for the turns there', () => {
    document.documentElement.lang = 'en';
    expect(shown(syncing('current'))).toStrictEqual([['Up to date with this app', MUTED]]);
    expect(shown(syncing('syncing'))).toStrictEqual([['Installing version 0.1.0…', MUTED]]);
    expect(shown(syncing('waiting'))).toStrictEqual([
      ['Version 0.1.0 is installed: the server there restarts once its turns are over.', MUTED],
    ]);
  });

  test('[SYNC0-BUS-U02] downloading says how much came: the percentage with the size, the bytes without it, nothing before the first', () => {
    document.documentElement.lang = 'en';
    expect(shown(syncing('downloading', { received: 450, total: 900 }))).toStrictEqual([
      ['Downloading version 0.1.0: 50%', MUTED],
    ]);
    expect(shown(syncing('downloading', { received: 512 * 1024 * 1024 }))).toStrictEqual([
      ['Downloading version 0.1.0: 512 MB', MUTED],
    ]);
    expect(shown(syncing('downloading'))).toStrictEqual([['Downloading version 0.1.0…', MUTED]]);
  });

  test('[SYNC0-BUS-U03] a failure is in the color of danger, with its reason below; contested says the version the server has now', () => {
    document.documentElement.lang = 'en';
    const failed = 'The server there did not move to version 0.1.0.';
    expect(shown(syncing('failed', { reason: 'checksum-mismatch' }))).toStrictEqual([
      [failed, DANGER],
      [
        'The downloaded package does not match the SHA-256 of the release: nothing was installed.',
        FAINT,
      ],
    ]);
    expect(shown(syncing('failed', { reason: 'contested' }))).toStrictEqual([
      [failed, DANGER],
      [
        'Another app moved the server there to version 0.0.9 after this app had brought it to its own.',
        FAINT,
      ],
    ]);
    expect(shown(syncing('failed', { reason: 'server-offline' }))).toStrictEqual([
      [failed, DANGER],
      ['The server there did not answer the request.', FAINT],
    ]);
  });

  test('[SYNC0-BUS-U04] unavailable says only why; manual, or no sync at all, say nothing here', () => {
    document.documentElement.lang = 'en';
    expect(shown(syncing('unavailable', { reason: 'development' }))).toStrictEqual([
      [
        'This is a development app: it does not change the version of the server of another machine.',
        FAINT,
      ],
    ]);
    expect(shown(syncing('unavailable', { reason: 'app' }))).toStrictEqual([
      ['The server there is the one of a Verbo app: it follows its own app.', FAINT],
    ]);
    expect(shown(syncing('manual'))).toStrictEqual([]);
    expect(shown(farm)).toStrictEqual([]);
  });

  test('[SYNC0-BUS-U05] in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    expect(shown(syncing('current'))).toStrictEqual([['Em dia com este app', MUTED]]);
    expect(shown(syncing('failed', { reason: 'install-failed' }))).toStrictEqual([
      ['O servidor de lá não ficou na versão 0.1.0.', DANGER],
      ['A instalação não terminou: o servidor de lá segue na versão dele.', FAINT],
    ]);
    document.documentElement.lang = 'en';
  });
});
