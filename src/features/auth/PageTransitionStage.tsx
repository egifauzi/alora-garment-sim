import React, { forwardRef } from 'react';

export interface PageTransitionStageProps {
  transitionKey: string;
  children?: React.ReactNode;
}

export const PageTransitionStage = forwardRef<HTMLDivElement, PageTransitionStageProps>(
  ({ transitionKey, children }, ref) => (
    <div ref={ref} className="alora-page-stage">
      <div key={transitionKey} className="alora-page-enter">
        {children}
      </div>
    </div>
  )
);

PageTransitionStage.displayName = 'PageTransitionStage';

export default PageTransitionStage;
