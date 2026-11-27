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
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

function handler(store: Store, link: Link): RemoveHandler {
  const profiles = new ProfilesRepository(store, new Keychain());
  return new RemoveHandler(
    new RemoveService(
      profiles,
      new ConnectService(profiles, link, new Launcher()),
      new ListService(profiles, link),
    ),
  );
}

describe('RemoveHandler (validation)', () => {
  test('[REMOVE-VAL-U01] refuses an empty id and touches nothing', async () => {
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

  test('[REMOVE-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(new Store(), new Link()), {})).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      }),
    );
  });

  test('[REMOVE-VAL-U03] refuses fields the contract does not know', async () => {
    expect(
      await dispatch(handler(new Store(), new Link()), { id: 'srv-vm', force: true }),
    ).toStrictEqual(fail({ code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' }));
  });
});
