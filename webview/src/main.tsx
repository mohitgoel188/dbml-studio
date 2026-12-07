import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import demo from "./fixtures/demo-schema.json";
import sample from "./fixtures/sample-schema.json";
import { DARK_THEME, LIGHT_THEME } from "./theme";

// Dev-only harness: a light/dark toggle and an auto-render of a fixture.
// Query options: `fixture=demo` (the README schema, docs/demo/shop.dbml), `schemaUrl=<json url>`,
// `theme=dark`, and
// `clean` to drop the toggle button (for screenshots).
// `import.meta.env.DEV` is a literal `false` in production, so Vite dead-code
// eliminates this branch (and tree-shakes Dev/sample/theme) from the plugin bundle.
const params = new URLSearchParams(window.location.search);

function Dev() {
  const [dark, setDark] = useState(params.get("theme") === "dark");
  if (params.has("clean")) return <App />;
  return (
    <>
      <button
        style={{ position: "absolute", top: 8, right: 8, zIndex: 20 }}
        onClick={() => {
          const next = !dark;
          setDark(next);
          window.applyTheme(next ? DARK_THEME : LIGHT_THEME);
        }}
      >
        {dark ? "Light" : "Dark"}
      </button>
      <App />
    </>
  );
}

const root = createRoot(document.getElementById("root")!);

if (import.meta.env.DEV) {
  root.render(
    <StrictMode>
      <Dev />
    </StrictMode>,
  );
  window.__onNavigate = (p) => console.log("navigate", p);
  const fixture = params.get("fixture") === "demo" ? demo : sample;
  // Same handshake the IDE uses: wait until App has installed its window hooks.
  const start = async () => {
    if (params.get("theme") === "dark") window.applyTheme(DARK_THEME);
    // `schemaUrl` loads any extracted schema JSON (see DemoSchemaTest), e.g. /@fs/<abs path>.
    const url = params.get("schemaUrl");
    const json = url ? await (await fetch(url)).text() : JSON.stringify(fixture);
    window.render(json, "dev-1");
  };
  if (window.__dbmlReady) void start();
  else window.addEventListener("dbml-webview-ready", () => void start(), { once: true });
} else {
  // Production: Kotlin drives window.render / applyTheme after the ready handshake.
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
