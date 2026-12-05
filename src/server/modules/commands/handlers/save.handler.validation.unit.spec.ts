import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LanesRepository } from '../repositories/lanes.repository';
import { SettingsRepository } from '../repositories/settings.repository';
import { SaveService } from '../services/save.service';
import { SettingsService } from '../services/settings.service';
import { StateService } from '../services/state.service';
import { SaveHandler } from './save.handler';
import { SettingsHandler } from './settings.handler';
import { StateHandler } from './state.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um projeto vazio, as filas na memória e os handlers da fila de comandos. */
function world() {
  const repo = mkdtempSync(join(tmpdir(), 'verbo-commands-handlers-'));
  roots.push(repo);
  const settings = new SettingsRepository(new FsAdapter('/'));
  const lanes = new LanesRepository();
  return {
    repo,
    lanes,
    settings: new SettingsHandler(new SettingsService(settings)),
    save: new SaveHandler(new SaveService(settings)),
    state: new StateHandler(new StateService(lanes)),
  };
}

describe('SaveHandler (validation)', () => {
  test('[CMSAVH-VAL-U01] refuses no slot, a blank pattern, and writes nothing', async () => {
    const w = world();
    expect(
      await dispatch(w.save, { project: w.repo, concurrency: 0, queued: ['vitest', '  '] }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'concurrency: Too small: expected number to be >=1; queued.1: Too small: expected string to have >=1 characters',
      },
    });
    expect(await dispatch(w.settings, { project: w.repo })).toStrictEqual({
      ok: true,
      value: { concurrency: 1, queued: [] },
    });
  });

  test('[CMSAVH-VAL-U02] refuses a field the queue does not have, and a concurrency that is not whole', async () => {
    expect(
      await dispatch(world().save, { project: '/work', concurrency: 1.5, queued: [], extra: true }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'concurrency: Invalid input: expected int, received number; (raiz): Unrecognized key: "extra"',
      },
    });
  });
});
