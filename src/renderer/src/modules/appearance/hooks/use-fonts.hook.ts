import { useEffect, useState } from 'react';

/** As famílias de fonte instaladas no sistema, em ordem alfabética (sem acesso a elas, nenhuma). */
export function useFonts(): readonly string[] {
  const [fonts, setFonts] = useState<readonly string[]>([]);
  useEffect(() => {
    const query = window.queryLocalFonts;
    if (!query) return;
    let alive = true;
    void query()
      .then((found) => {
        const families = [...new Set(found.map((face) => face.family))];
        if (alive) setFonts(families.toSorted((a, b) => a.localeCompare(b)));
      })
      .catch(() => setFonts([]));
    return () => {
      alive = false;
    };
  }, []);
  return fonts;
}
