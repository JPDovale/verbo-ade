import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { PersonService } from './person.service';

describe('PersonService', () => {
  test('[PJPRSS-BUS-U01] the person is the git user.name in kebab-case, without accents', async () => {
    expect(await new PersonService(new FixedMock([], 'João Paulo')).execute('/p')).toStrictEqual({
      ok: true,
      value: 'joao-paulo',
    });
  });

  test('[PJPRSS-BUS-U02] without a user.name there is no person', async () => {
    expect(await new PersonService(new FixedMock([], null)).execute('/p')).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[PJPRSS-BUS-U03] a name without letters or digits is no person either', async () => {
    expect(await new PersonService(new FixedMock([], '?!')).execute('/p')).toStrictEqual({
      ok: true,
      value: null,
    });
  });
});
