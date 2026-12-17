import type { ReactNode } from "react";
import { Component, useEffect, useState } from "react";

type LangModule = typeof import("@openuidev/react-lang");
type GenUiModule = typeof import("@openuidev/react-ui/genui-lib");

type OpenUiRuntime = {
  Renderer: LangModule["Renderer"];
  library: GenUiModule["openuiChatLibrary"];
};

// OpenUI (charts, tables, forms) is large. It loads the first time a message contains an
// ```openui fence, never with the chat.
let openUiLoad: Promise<OpenUiRuntime> | undefined;

function loadOpenUi(): Promise<OpenUiRuntime> {
  openUiLoad ??= Promise.all([
    import("@openuidev/react-lang"),
    import("@openuidev/react-ui/genui-lib"),
    import("@openuidev/react-ui/styles/index.css"),
  ]).then(
    ([lang, genui]) => ({ Renderer: lang.Renderer, library: genui.openuiChatLibrary }),
    (error: unknown) => {
      // A failed chunk load is retried by the next block instead of failing every later one.
      openUiLoad = undefined;
      throw error;
    },
  );
  return openUiLoad;
}

/** The loaded renderer: undefined while it loads, null when it cannot load. */
function useOpenUiRuntime(): OpenUiRuntime | null | undefined {
  const [runtime, setRuntime] = useState<OpenUiRuntime | null>();
  useEffect(() => {
    let current = true;
    loadOpenUi().then(
      (loaded) => {
        if (current) setRuntime(loaded);
      },
      () => {
        if (current) setRuntime(null);
      },
    );
    return () => {
      current = false;
    };
  }, []);
  return runtime;
}

type BoundaryProps = { fallback: ReactNode; children: ReactNode };

/** A renderer that throws while drawing leaves the code block on screen. */
class OpenUiBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * An ```openui fence drawn by the OpenUI renderer. While the renderer loads, when it cannot
 * load, when it reports errors, or when it throws, the code block stays visible instead, so
 * the source is never lost.
 */
export function OpenUiBlock({ source, fallback }: { source: string; fallback: ReactNode }) {
  const runtime = useOpenUiRuntime();
  const [rejected, setRejected] = useState(false);
  if (!runtime || rejected) return fallback;
  return (
    <div className="rk-chat-markdown-openui" data-testid="chat-openui">
      <OpenUiBoundary fallback={fallback}>
        <runtime.Renderer
          response={source}
          library={runtime.library}
          onError={(errors) => setRejected(errors.length > 0)}
        />
      </OpenUiBoundary>
    </div>
  );
}
