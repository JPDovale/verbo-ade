import { useSyncExternalStore } from 'react';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Texts } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';

export type { Texts } from '../catalogs/en.catalog';

const CATALOGS: Readonly<Record<Language, Texts>> = { en: enCatalog, pt: ptCatalog };

/** O idioma da página: o `lang` do <html> (o usePreferences o põe); sem ele, inglês. */
function pageLanguage(): Language {
  return document.documentElement.lang === 'pt' ? 'pt' : 'en';
}

/** Avisa a cada troca do `lang` do <html>; devolve como parar de avisar. */
function watchLanguage(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  return () => observer.disconnect();
}

/**
 * Os textos da interface no idioma escolhido. O idioma mora no `lang` do <html>: o hook o lê e
 * acompanha as trocas, então qualquer componente pega os textos sem recebê-los por props.
 */
export function useText(): Texts {
  return CATALOGS[useSyncExternalStore(watchLanguage, pageLanguage)];
}
