import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ConnectService } from '../services/connect.service';
import { ListService } from '../services/list.service';
import { SelectService } from '../services/select.service';
import { SelectHandler } from './select.handler';

function handler(store: Store, link: Link): SelectHandler {
  const profiles = new ProfilesRepository(store, new Keychain());
  return new SelectHandler(
    new SelectService(
      profiles,
      new ConnectService(profiles, link, new Launcher()),
      new ListService(profiles, link),
    ),
  );
}

describe('SelectHandler (validation)', () => {
  test('[SELECT-VAL-U01] refuses an empty id and touches nothing', async () => {
    const store = new Store();
    const link = new Link();
    expect(await dispatch(handler(store, link), { id: '' })).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'id: Too small: expected string to have >=1 characters',
      }),
    );
    expect(store.contents()).toStrictEqual({});
    expect(link.calls).toStrictEqual([]);
  });

  test('[SELECT-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(new Store(), new Link()), {})).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      }),
    );
  });

  test('[SELECT-VAL-U03] refuses fields the contract does not know', async () => {
    expect(
      await dispatch(handler(new Store(), new Link()), { id: 'srv-vm', force: true }),
    ).toStrictEqual(fail({ code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' }));
  });
});
