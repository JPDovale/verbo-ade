import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { AlignService } from '../services/align.service';
import { AlignHandler } from './align.handler';

describe('AlignHandler (validation)', () => {
  test('[ALIGN-VAL-U01] refuses an input out of the contract, and asks no server anything', async () => {
    const fleet = new Fleet();
    const handler = new AlignHandler(new AlignService(fleet, new InstantMock()));
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'machine: Invalid input: expected string, received undefined',
      },
    });
    expect(await dispatch(handler, { machine: 'forja', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
