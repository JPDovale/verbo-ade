import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { commandsContract } from '../../../../shared/contracts/commands.contract';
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

describe('SettingsHandler (contract)', () => {
  test('[CMSETH-CTR-U01] serves the settings operation of the commands contract', () => {
    expect(world().settings.contract).toBe(commandsContract.settings);
  });

  test('[CMSETH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const w = world();
    await dispatch(w.save, { project: w.repo, concurrency: 2, queued: ['vitest'] });
    expect(await dispatch(w.settings, { project: w.repo })).toStrictEqual({
      ok: true,
      value: { concurrency: 2, queued: ['vitest'] },
    });
  });
});
