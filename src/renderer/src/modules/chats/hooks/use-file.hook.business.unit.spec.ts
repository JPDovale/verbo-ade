import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useFile } from './use-file.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

describe('useFile', () => {
  test('[CHFILK-BUS-U01] without a path, nothing is read', async () => {
    const calls = mainAnswering({});
    const { result } = renderHook((props: { path?: string }) => useFile('ola', props.path), {
      initialProps: {},
    });
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'idle' }));
    expect(calls).toStrictEqual([]);
  });

  test('[CHFILK-BUS-U02] an image becomes a data URL ready for the src', async () => {
    const calls = mainAnswering({
      'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }),
    });
    const { result } = renderHook(() => useFile('ola', 'attachments/a.png'));
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'image',
        source: 'data:image/png;base64,iVBO',
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/a.png' } },
    ]);
  });

  test('[CHFILK-BUS-U03] the output of a command comes as text', async () => {
    mainAnswering({ 'chats:file': ok({ kind: 'text', text: 'total 0\n' }) });
    const { result } = renderHook(() => useFile('ola', 'outputs/call-1.log'));
    await waitFor(() =>
      expect(result.current).toStrictEqual({ status: 'text', text: 'total 0\n' }),
    );
  });

  test('[CHFILK-BUS-U04] a file that could not be read says why', async () => {
    mainAnswering({
      'chats:file': fail({ code: 'not-found', message: 'outputs/x.log não existe.' }),
    });
    const { result } = renderHook(() => useFile('ola', 'outputs/x.log'));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'failed',
        message: 'outputs/x.log não existe.',
      }),
    );
  });
});
