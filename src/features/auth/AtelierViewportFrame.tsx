import React, { useEffect } from 'react';
import {
  syncDocumentViewportLayout,
  useViewportLayoutMode,
} from './viewportLayoutConfig';

export interface AtelierViewportFrameProps {
  surface: 'app' | 'login';
}

export const AtelierViewportFrame: React.FC<AtelierViewportFrameProps> = ({ surface }) => {
  const mode = useViewportLayoutMode();

  useEffect(() => {
    syncDocumentViewportLayout(mode);
  }, [mode]);

  if (mode !== 'option_c') return null;

  return (
    <>
      {surface === 'login' && (
        <div
          data-testid="alora-top-navy-crown"
          aria-hidden="true"
          className="alora-top-navy-crown no-print"
        />
      )}
      <div
        data-testid="alora-bottom-navy-anchor"
        aria-hidden="true"
        className="alora-bottom-navy-anchor no-print"
      />
    </>
  );
};
