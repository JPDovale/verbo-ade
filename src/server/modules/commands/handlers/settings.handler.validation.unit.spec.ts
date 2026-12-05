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

describe('SettingsHandler (validation)', () => {
  test('[CMSETH-VAL-U01] refuses a project that is not an absolute path', async () => {
    expect(await dispatch(world().settings, { project: 'app' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'project: Use o caminho absoluto da pasta do projeto.',
      },
    });
  });
});
