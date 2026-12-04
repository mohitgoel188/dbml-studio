/** 16px stroke icons drawn in `currentColor`, so they follow the editor theme. */
const paths = {
  zoomIn: "M7 3v8M3 7h8M11.5 11.5 14 14",
  zoomOut: "M3 7h8M11.5 11.5 14 14",
  fit: "M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4",
  minimap: "M2 3h12v10H2zM8.5 8.5h4v3h-4z",
  fullscreen: "M2 6V2h4M2 2l4 4M10 2h4v4M14 2l-4 4M14 10v4h-4M14 14l-4-4M6 14H2v-4M2 14l4-4",
  exitFullscreen: "M6 2v4H2M2 2l4 4M10 2v4h4M14 2l-4 4M14 10h-4v4M14 14l-4-4M2 10h4v4M2 14l4-4",
  hide: "M2 8s2.5-4.5 6-4.5S14 8 14 8s-2.5 4.5-6 4.5S2 8 2 8zM3 13 13 3",
  show: "M2 8s2.5-4.5 6-4.5S14 8 14 8s-2.5 4.5-6 4.5S2 8 2 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z",
  layout: "M2 2h5v4H2zM9 10h5v4H9zM9 2h5v4H9zM4.5 6v6H9",
  note: "M3 2h10v8l-4 4H3zM9 14v-4h4",
  export: "M8 2v8M5 7l3 3 3-3M3 12v2h10v-2",
  chevron: "M4 6l4 4 4-4",
  column: "M2.5 2.5h11v11h-11zM8 2.5v11",
  table: "M2.5 2.5h11v11h-11zM2.5 6h11M6.5 6v7.5",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  const zoom = name === "zoomIn" || name === "zoomOut";
  return (
    <svg className="dbml-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {zoom ? <circle cx="7" cy="7" r="4.5" /> : null}
      <path d={paths[name]} />
    </svg>
  );
}
