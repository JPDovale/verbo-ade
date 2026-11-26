import type { ReactElement } from 'react';
import imagoMark from '../../../assets/imago.svg';
import { VersionsComponent } from '../../system/components/versions.component';

/** A tela de boas-vindas. */
export function WelcomeView(): ReactElement {
  return (
    <>
      <img alt="Imago" className="logo" src={imagoMark} />
      <div className="creator">Imago ADE</div>
      <div className="text">
        Agentes no centro do <span className="react">desenvolvimento</span>
      </div>
      <p className="tip">
        Pressione <code>F12</code> para abrir o DevTools
      </p>
      <VersionsComponent />
    </>
  );
}
