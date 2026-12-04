import { getNodesBounds, type Node } from "@xyflow/react";
import { toPng, toSvg } from "html-to-image";

export type ExportFormat = "png" | "svg";

/** Room around the nodes: group hulls extend past their members (see groups/hulls.ts). */
const MARGIN = 80;
const PNG_PIXEL_RATIO = 2;

/**
 * Renders every visible node, edge and group hull at 100% zoom into a PNG or SVG `data:` URL,
 * independent of the current pan/zoom. The live viewport element is cloned by html-to-image with a
 * transform override, so the canvas on screen does not move.
 */
export async function renderDiagram(format: ExportFormat, nodes: Node[]): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("The diagram is not on screen.");
  const visible = nodes.filter((n) => !n.hidden);
  if (visible.length === 0) throw new Error("There is nothing to export.");

  const bounds = getNodesBounds(visible);
  const width = Math.ceil(bounds.width + MARGIN * 2);
  const height = Math.ceil(bounds.height + MARGIN * 2);
  const background = getComputedStyle(document.documentElement).getPropertyValue("--dbml-bg").trim() || "#ffffff";
  const options = {
    backgroundColor: background,
    width,
    height,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${MARGIN - bounds.x}px, ${MARGIN - bounds.y}px) scale(1)`,
    },
  };
  return format === "png"
    ? toPng(viewport, { ...options, pixelRatio: PNG_PIXEL_RATIO })
    : toSvg(viewport, options);
}
