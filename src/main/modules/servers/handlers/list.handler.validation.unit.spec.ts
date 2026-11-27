import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

describe('ListHandler (validation)', () => {
  test('[LIST-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const link = new Link();
    const handler = new ListHandler(
      new ListService(new ProfilesRepository(new Store(), new Keychain()), link),
    );
    expect(await dispatch(handler, { id: 'local' })).toStrictEqual(
      fail({ code: 'invalid-input', message: '(raiz): Unrecognized key: "id"' }),
    );
  });
});
