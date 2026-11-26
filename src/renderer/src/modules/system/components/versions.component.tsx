import type { ReactElement } from 'react';
import { useVersions } from '../hooks/use-versions.hook';

/** As versões do Electron, do Chromium e do Node, ou por que não vieram. */
export function VersionsComponent(): ReactElement {
  const state = useVersions();
  if (state.status === 'loading') return <p className="versions">Carregando versões…</p>;
  if (state.status === 'failed') return <p className="versions">{state.error.message}</p>;
  return (
    <ul className="versions">
      <li className="electron-version">Electron v{state.versions.electron}</li>
      <li className="chrome-version">Chromium v{state.versions.chrome}</li>
      <li className="node-version">Node v{state.versions.node}</li>
    </ul>
  );
}
