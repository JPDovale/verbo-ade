import { useEffect, useState } from 'react';

/** Se a janela do app está à vista e em foco agora. */
function present(): boolean {
  return document.visibilityState === 'visible' && document.hasFocus();
}

/**
 * Se a pessoa está com o app em primeiro plano: a janela dele à vista e em foco. Muda quando ela vai
 * para outro programa (ou minimiza) e quando volta. Um chat só conta como lido assim.
 */
export function usePresence(): boolean {
  const [here, setHere] = useState(present);
  useEffect(() => {
    const check = (): void => setHere(present());
    window.addEventListener('focus', check);
    window.addEventListener('blur', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('focus', check);
      window.removeEventListener('blur', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return here;
}
