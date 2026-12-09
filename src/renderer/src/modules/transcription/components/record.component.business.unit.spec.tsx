import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { RecordComponent } from './record.component';

afterEach(cleanup);

const MODEL = {
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;

describe('RecordComponent', () => {
  test('[RECO2-BUS-U01] the microphone says what it does, and stays off while the chat cannot send', () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(MODEL)));
    const view = within(
      render(<RecordComponent disabled onFailure={() => {}} onText={() => {}} />).container,
    );
    const button = view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' });
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  test('[RECO2-BUS-U02] a recording that cannot start says why and the microphone stays there', async () => {
    document.documentElement.lang = 'pt';
    const answers: Record<string, unknown> = {
      'transcription:model': ok({ ...MODEL, status: 'ready' }),
      'transcription:start': fail({ code: 'io-failed', message: 'disco cheio' }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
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
    await act(() => Promise.resolve());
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

  test('[RECO2-BUS-U03] without the speech model on this machine, the microphone does not record and says where to download it', async () => {
    document.documentElement.lang = 'pt';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(ok(MODEL));
    });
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
    await act(() => Promise.resolve());
    fireEvent.click(view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }));
    expect(failures).toStrictEqual([
      'Baixe o modelo de fala em Configurações › Transcrição para ditar.',
    ]);
    expect(calls).toStrictEqual(['transcription:model']);
  });
});
