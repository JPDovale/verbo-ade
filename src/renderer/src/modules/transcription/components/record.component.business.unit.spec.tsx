import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail } from '../../../../../shared/kernel/result';
import { RecordComponent } from './record.component';

afterEach(cleanup);

describe('RecordComponent', () => {
  test('[RECO2-BUS-U01] the microphone says what it does, and stays off while the chat cannot send', () => {
    document.documentElement.lang = 'pt';
    const view = within(
      render(<RecordComponent disabled onFailure={() => {}} onText={() => {}} />).container,
    );
    const button = view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' });
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  test('[RECO2-BUS-U02] a recording that cannot start says why and the microphone stays there', async () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve(fail({ code: 'io-failed', message: 'disco cheio' })),
    );
    const failures: string[] = [];
    const view = within(
      render(
        <RecordComponent
          disabled={false}
          onFailure={(message) => failures.push(message)}
          onText={() => {}}
        />,
      ).container,
    );
    await act(async () => {
      fireEvent.click(
        view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }),
      );
      await Promise.resolve();
    });
    expect(failures).toStrictEqual(['disco cheio']);
    expect(
      view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }).tagName,
    ).toBe('BUTTON');
  });
});
