// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StartFlowButton } from "./StartFlowButton";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

describe("StartFlowButton (T-006)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    pushMock.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("navigates to /editor when /api/auth/session returns authenticated: true", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ authenticated: true, user: { id: "u1" } }), {
        status: 200,
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    act(() => {
      root.render(<StartFlowButton>Mulai</StartFlowButton>);
    });

    const btn = container.querySelector("button")!;
    await act(async () => {
      btn.click();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", {
      cache: "no-store",
    });
    expect(pushMock).toHaveBeenCalledWith("/editor");
  });

  it("navigates to /login when /api/auth/session returns authenticated: false", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ authenticated: false, user: null }), {
        status: 200,
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    act(() => {
      root.render(<StartFlowButton>Mulai</StartFlowButton>);
    });

    const btn = container.querySelector("button")!;
    await act(async () => {
      btn.click();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", {
      cache: "no-store",
    });
    expect(pushMock).toHaveBeenCalledWith("/login");
  });
});

