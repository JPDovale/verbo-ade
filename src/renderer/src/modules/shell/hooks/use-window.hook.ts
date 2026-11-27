import { useEffect, useState } from 'react';

export interface WindowControls {
  readonly maximized: boolean;
  readonly minimize: () => void;
  readonly toggleMaximize: () => void;
  readonly close: () => void;
}

/** Os controles da janela (a barra de título é do app): minimizar, maximizar ou restaurar, fechar. */
export function useWindow(): WindowControls {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    void window.verbo.window.state({}).then((result) => {
      if (result.ok) setMaximized(result.value.maximized);
    });
  }, []);
  return {
    maximized,
    minimize: () => void window.verbo.window.minimize({}),
    toggleMaximize: () =>
      void window.verbo.window.maximize({}).then((result) => {
        if (result.ok) setMaximized(result.value.maximized);
      }),
    close: () => void window.verbo.window.close({}),
  };
}
