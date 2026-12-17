import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as Download } from '../../../shared/providers/download/mocks/scripted.mock';
import { FixedMock as Lifecycle } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { ScriptedMock as Processes } from '../../../shared/providers/processes/mocks/scripted.mock';
import { RecordedMock as Transport } from '../../../shared/providers/transport/mocks/recorded.mock';
import { UpgradeRepository } from '../repositories/upgrade.repository';
import { RunService } from '../services/run.service';
import { StageService } from '../services/stage.service';
import { UpgradeService } from '../services/upgrade.service';
import { UpgradeHandler } from './upgrade.handler';

/** O handler de um servidor sem interface, com a sincronização que ele guarda. */
function handler() {
  const upgrades = new UpgradeRepository(new Transport(), new Clock());
  const run = new RunService(new Processes(), new Clock());
  const stage = new StageService(upgrades, new Download(), run, new FsAdapter('/'));
  const identity = {
    version: '1.2.3',
    build: 'b1',
    hostname: 'forja',
    releases: 'https://github.com/dono/verbo-ade/releases/download',
    root: '/inexistente/verbo-ade-server',
  };
  const service = new UpgradeService(
    upgrades,
    stage,
    new Lifecycle(identity),
    new FsAdapter('/inexistente'),
  );
  return { handler: new UpgradeHandler(service), upgrades };
}

const REFUSED = {
  ok: false,
  error: { code: 'invalid-input', message: 'version: Use uma versão como 1.2.3.' },
} as const;

describe('UpgradeHandler (validation)', () => {
  test('[UPGRAD-VAL-U01] a version with a path in it (.. or /) is refused, and nothing starts', async () => {
    const { handler: upgrade, upgrades } = handler();
    expect(await dispatch(upgrade, { version: '..' })).toStrictEqual(REFUSED);
    expect(await dispatch(upgrade, { version: '1.2.3-a..b' })).toStrictEqual(REFUSED);
    expect(await dispatch(upgrade, { version: '1.2.3/../x' })).toStrictEqual(REFUSED);
    expect(await dispatch(upgrade, { version: '../1.2.3' })).toStrictEqual(REFUSED);
    expect(upgrades.state()).toBe(null);
  });

  test('[UPGRAD-VAL-U02] an empty version, one with two numbers or a too long one is refused', async () => {
    const { handler: upgrade, upgrades } = handler();
    expect(await dispatch(upgrade, { version: '' })).toStrictEqual(REFUSED);
    expect(await dispatch(upgrade, { version: '1.2' })).toStrictEqual(REFUSED);
    expect(await dispatch(upgrade, { version: `1.2.3-${'a'.repeat(40)}` })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'version: Too big: expected string to have <=40 characters',
      },
    });
    expect(upgrades.state()).toBe(null);
  });

  test('[UPGRAD-VAL-U03] a field the contract does not know, or no version, is refused', async () => {
    const { handler: upgrade, upgrades } = handler();
    expect(await dispatch(upgrade, { version: '1.3.0', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(await dispatch(upgrade, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'version: Invalid input: expected string, received undefined',
      },
    });
    expect(upgrades.state()).toBe(null);
  });
});
