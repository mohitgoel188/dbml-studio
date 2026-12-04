import type { FitViewOptions } from "@xyflow/react";

/**
 * Fit-to-view keeps the diagram clear of the floating chrome: the toolbar across the top and the
 * control column on the left, plus room for group outlines, which sit outside the nodes React Flow
 * fits. Without it a fitted diagram slides under the toolbar.
 */
export const FIT_PADDING: FitViewOptions["padding"] = { top: "104px", bottom: "40px", left: "84px", right: "40px" };

export const fitOptions = (duration?: number): FitViewOptions => ({
  padding: FIT_PADDING,
  ...(duration ? { duration } : {}),
});
