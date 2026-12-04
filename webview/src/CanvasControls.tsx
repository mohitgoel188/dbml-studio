import { Panel, useReactFlow } from "@xyflow/react";
import { fitOptions } from "./fit";
import { Icon, type IconName } from "./icons";

function ControlButton({
  icon,
  label,
  onClick,
  pressed,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className="dbml-ctl"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      data-tip={label}
    >
      <Icon name={icon} />
    </button>
  );
}

export interface CanvasControlsProps {
  hidden: boolean;
  onHiddenChange: (hidden: boolean) => void;
  minimap: boolean;
  onMinimapChange: (shown: boolean) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}

/**
 * Bottom-left control stack: zoom, fit, minimap, full screen and "hide controls". When hidden, a
 * single faint button remains to bring everything back.
 */
export function CanvasControls(props: CanvasControlsProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  if (props.hidden) {
    return (
      <Panel position="bottom-left" className="dbml-controls dbml-controls--collapsed">
        <ControlButton icon="show" label="Show controls" onClick={() => props.onHiddenChange(false)} />
      </Panel>
    );
  }
  return (
    <Panel position="bottom-left" className="dbml-controls" aria-label="Canvas controls">
      <div className="dbml-controls__group">
        <ControlButton icon="zoomIn" label="Zoom in (⌘ +)" onClick={() => void zoomIn({ duration: 150 })} />
        <ControlButton icon="zoomOut" label="Zoom out (⌘ −)" onClick={() => void zoomOut({ duration: 150 })} />
        <ControlButton icon="fit" label="Fit to view (⌘ 0)" onClick={() => void fitView(fitOptions(250))} />
      </div>
      <div className="dbml-controls__group">
        <ControlButton
          icon="minimap"
          label={props.minimap ? "Hide the minimap" : "Show the minimap"}
          pressed={props.minimap}
          onClick={() => props.onMinimapChange(!props.minimap)}
        />
        <ControlButton
          icon={props.fullscreen ? "exitFullscreen" : "fullscreen"}
          label={props.fullscreen ? "Exit full screen" : "Full screen (diagram only, tool windows hidden)"}
          pressed={props.fullscreen}
          onClick={props.onToggleFullscreen}
        />
        <ControlButton icon="hide" label="Hide controls" onClick={() => props.onHiddenChange(true)} />
      </div>
    </Panel>
  );
}
