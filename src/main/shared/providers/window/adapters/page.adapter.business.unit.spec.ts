import { describe, expect, test } from 'vitest';
import { PageAdapter } from './page.adapter';

describe('PageAdapter', () => {
  test('[PAGE-BUS-U01] the buttons of the title bar do nothing, and the window is never maximized', () => {
    const page = new PageAdapter();
    expect(page.minimize()).toStrictEqual({ ok: true, value: { maximized: false } });
    expect(page.toggleMaximize()).toStrictEqual({ ok: true, value: { maximized: false } });
    expect(page.close()).toStrictEqual({ ok: true, value: { maximized: false } });
    expect(page.state()).toStrictEqual({ ok: true, value: { maximized: false } });
  });

  test('[PAGE-BUS-U02] the folder dialog of the system is refused as unavailable', async () => {
    expect(await new PageAdapter().chooseFolder()).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: 'O diálogo de pasta do sistema está indisponível no modo web: digite o caminho.',
      },
    });
  });
});
