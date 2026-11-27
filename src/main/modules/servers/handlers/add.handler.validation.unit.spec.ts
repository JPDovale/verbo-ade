import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { AddService } from '../services/add.service';
import { ListService } from '../services/list.service';
import { AddHandler } from './add.handler';

function handler(link: Link): AddHandler {
  const profiles = new ProfilesRepository(new Store(), new Keychain());
  return new AddHandler(new AddService(profiles, link, new ListService(profiles, link)));
}

describe('AddHandler (validation)', () => {
  test('[ADD-VAL-U01] refuses an address that is not ws:// or wss:// and pairs nothing', async () => {
    const link = new Link();
    expect(
      await dispatch(handler(link), { name: 'VM', address: 'http://vm:7420', code: '1' }),
    ).toStrictEqual(
      fail({
        code: 'invalid-input',
        message:
          'address: Invalid string: must match pattern /^wss?:\\/\\/[^\\s/]+(?::\\d+)?\\/?$/',
      }),
    );
    expect(link.calls).toStrictEqual([]);
  });

  test('[ADD-VAL-U02] refuses an address with a path', async () => {
    expect(
      await dispatch(handler(new Link()), { name: 'VM', address: 'ws://vm:7420/x', code: '1' }),
    ).toStrictEqual(
      fail({
        code: 'invalid-input',
        message:
          'address: Invalid string: must match pattern /^wss?:\\/\\/[^\\s/]+(?::\\d+)?\\/?$/',
      }),
    );
  });

  test('[ADD-VAL-U03] refuses an empty name and an empty code', async () => {
    expect(
      await dispatch(handler(new Link()), { name: '  ', address: 'ws://vm', code: ' ' }),
    ).toStrictEqual(
      fail({
        code: 'invalid-input',
        message:
          'name: Too small: expected string to have >=1 characters; code: Too small: expected string to have >=1 characters',
      }),
    );
  });

  test('[ADD-VAL-U04] refuses a name longer than 80 characters', async () => {
    expect(
      await dispatch(handler(new Link()), { name: 'a'.repeat(81), address: 'ws://vm', code: '1' }),
    ).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'name: Too big: expected string to have <=80 characters',
      }),
    );
  });

  test('[ADD-VAL-U05] refuses fields the contract does not know', async () => {
    expect(
      await dispatch(handler(new Link()), {
        name: 'VM',
        address: 'ws://vm',
        code: '1',
        token: 't',
      }),
    ).toStrictEqual(fail({ code: 'invalid-input', message: '(raiz): Unrecognized key: "token"' }));
  });
});
