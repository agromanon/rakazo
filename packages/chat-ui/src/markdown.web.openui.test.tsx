// @vitest-environment jsdom

import { flush } from "@rakazo/core/test-async";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMarkdown } from "./markdown.web";

// The OpenUI renderer draws charts and tables through its own library. The test replaces it with
// a marker element that echoes the source, so the fence wiring is checked without the package.
vi.mock("@openuidev/react-lang", async () => {
  const React = await import("react");
  function Renderer({
    response,
    onError,
  }: {
    response: string;
    onError?: (errors: unknown[]) => void;
  }) {
    React.useEffect(() => {
      if (response.includes("BROKEN")) {
        onError?.([{ source: "parser", code: "parse-failed", message: "bad program" }]);
      }
    }, [response, onError]);
    return React.createElement("div", { "data-testid": "openui-renderer" }, response);
  }
  return { Renderer };
});

vi.mock("@openuidev/react-ui/genui-lib", () => ({ openuiChatLibrary: { name: "chat" } }));
vi.mock("@openuidev/react-ui/styles/index.css", () => ({}));

let container: HTMLDivElement;
let root: Root;

async function render(markdown: string, streaming = false) {
  await act(async () => {
    root.render(<ChatMarkdown streaming={streaming}>{markdown}</ChatMarkdown>);
  });
  await act(async () => {
    await flush();
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

describe("web markdown openui blocks", () => {
  it("draws an openui fence where the code block was", async () => {
    const source = 'root = Card([Text("Olá")])';
    await render(`Before\n\n\`\`\`openui\n${source}\n\`\`\`\n\nAfter`);

    const block = container.querySelector('[data-testid="chat-openui"]');
    expect(block).not.toBeNull();
    expect(block?.textContent).toContain("root = Card");
    expect(container.querySelector("pre")).toBeNull();
    expect(container.textContent).toMatch(/Before[\s\S]*After/);
  });

  it("keeps the code block when the renderer reports errors", async () => {
    await render("```openui\nroot = BROKEN\n```");
    expect(container.querySelector('[data-testid="chat-openui"]')).toBeNull();
    expect(container.querySelector("pre")?.textContent).toContain("root = BROKEN");
  });

  it("shows a fence still being streamed as code, and draws it once it closes", async () => {
    const source = 'root = Card([Text("Olá")])';
    await render(`Drafting\n\n\`\`\`openui\n${source}`, true);
    expect(container.querySelector('[data-testid="chat-openui"]')).toBeNull();
    expect(container.querySelector("pre")?.textContent).toContain(source);

    await render(`Drafting\n\n\`\`\`openui\n${source}\n\`\`\`\n\nmore`, true);
    expect(container.querySelector('[data-testid="chat-openui"]')).not.toBeNull();
  });

  it("leaves other fences and empty openui fences as code", async () => {
    await render("```ts\nconst a = 1;\n```\n\n```openui\n\n```");
    expect(container.querySelectorAll("pre")).toHaveLength(2);
    expect(container.querySelector('[data-testid="chat-openui"]')).toBeNull();
  });
});
