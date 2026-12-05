import React from 'react';
import type { TransitionMode } from './moduleTransition';

export interface PageTransitionStageProps {
  transitionKey: string;
  transitionMode: TransitionMode;
  children?: React.ReactNode;
}

export const PageTransitionStage: React.FC<PageTransitionStageProps> = ({
  transitionKey,
  transitionMode,
  children,
}) => (
  <div className="alora-page-stage">
    <div
      key={transitionKey}
      className={transitionMode === 'css' ? 'alora-page-enter' : undefined}
    >
      {children}
    </div>
  </div>
);

export default PageTransitionStage;
