import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { RecordedMock } from '../../../shared/providers/ipc/mocks/recorded.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { MarksService } from '../services/marks.service';
import { MarksHandler } from './marks.handler';

describe('MarksHandler (validation)', () => {
  test('[MARKS-VAL-U01] refuses an input out of the contract, and asks nothing of the machines', async () => {
    const fleet = new Fleet();
    const handler = new MarksHandler(
      new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000])),
    );
    expect(await dispatch(handler, { machine: 'local' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "machine"' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
