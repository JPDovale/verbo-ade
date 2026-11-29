import { useState, type ReactElement, type ReactNode } from 'react';
import { Drawer } from '../../../design-system/primitives/drawer.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Splitter } from '../../../design-system/primitives/splitter.primitive';
import { useWidth } from '../hooks/use-width.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A moldura de uma seção de terminal ao lado do conteúdo: a divisa que muda a largura, o topo com os
 * botões dela (mais os dados), maximizar e recolher, as abas e as telas.
 */
export function FrameComponent({
  label,
  actions,
  tabs,
  onHide,
  children,
}: {
  readonly label: string;
  /** Os botões antes de maximizar e recolher. */
  readonly actions?: ReactNode;
  readonly tabs: ReactNode;
  readonly onHide: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const wording = useWording();
  const { width, drag } = useWidth();
  const [maximized, setMaximized] = useState(false);
  return (
    <>
      {!maximized && <Splitter label={wording.resize} onResize={drag} orientation="vertical" />}
      <Drawer
        actions={
          <>
            {actions}
            <IconButton
              icon={maximized ? 'shrink' : 'enlarge'}
              label={maximized ? wording.restore : wording.maximize}
              onPress={() => setMaximized((current) => !current)}
              shape="tiny"
            />
            <IconButton icon="close" label={wording.hide} onPress={onHide} shape="tiny" />
          </>
        }
        label={label}
        maximized={maximized}
        tabs={tabs}
        width={width}
      >
        {children}
      </Drawer>
    </>
  );
}
