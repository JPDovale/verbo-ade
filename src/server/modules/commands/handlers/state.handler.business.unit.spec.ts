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

const COMMAND = { id: 'a', command: 'vitest', cwd: '/work', since: '2026-12-05T10:00:00.000Z' };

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

describe('StateHandler', () => {
  test('[CMSTAH-BUS-U01] what runs and what waits in the queue of the project now', async () => {
    const w = world();
    await w.lanes.enter(w.repo, '1/a', COMMAND, 1);
    void w.lanes.enter(w.repo, '2/b', { ...COMMAND, id: 'b' }, 1);
    expect(await dispatch(w.state, { project: w.repo })).toStrictEqual({
      ok: true,
      value: { running: [COMMAND], waiting: [{ ...COMMAND, id: 'b' }] },
    });
  });
});
