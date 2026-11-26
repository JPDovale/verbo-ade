import { describe, expect, test } from 'vitest';
import { ProcessAdapter } from './process.adapter';

const MISSING = {
  code: 'runtime-unknown',
  message: 'O processo não informa as versões do Electron, do Chromium e do Node.',
};

describe('ProcessAdapter', () => {
  test('[PROC-BUS-U01] reads the versions the process reports', () => {
    const adapter = new ProcessAdapter({
      electron: '44.0.0',
      chrome: '140.0',
      node: '24.1.0',
      v8: '1',
    });
    expect(adapter.versions()).toStrictEqual({
      ok: true,
      value: { electron: '44.0.0', chrome: '140.0', node: '24.1.0' },
    });
  });

  test('[PROC-BUS-U02] without the Electron version it fails', () => {
    expect(new ProcessAdapter({ chrome: '1', node: '1' }).versions()).toStrictEqual({
      ok: false,
      error: MISSING,
    });
  });

  test('[PROC-BUS-U03] without the Chromium version it fails', () => {
    expect(new ProcessAdapter({ electron: '1', node: '1' }).versions()).toStrictEqual({
      ok: false,
      error: MISSING,
    });
  });

  test('[PROC-BUS-U04] without the Node version it fails', () => {
    expect(new ProcessAdapter({ electron: '1', chrome: '1' }).versions()).toStrictEqual({
      ok: false,
      error: MISSING,
    });
  });
});
