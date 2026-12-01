import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PresetsWorkspace } from "./PresetsWorkspace";

vi.mock("next/navigation", () => ({
  usePathname: () => "/presets",
}));

describe("PresetsWorkspace (T-016)", () => {
  it("renders preset header, counter badge, and Sakuga CTA", () => {
    const html = renderToStaticMarkup(<PresetsWorkspace />);

    expect(html).toContain("Preset Watermark Saya");
    expect(html).toContain("0 / 20 Preset Terpakai");
    expect(html).toContain("+ Unggah Preset Baru");
    expect(html).toContain("<sakuga-button");
    expect(html).not.toContain("Mode Tamu");
    expect(html).not.toContain("\u2014");
  });
});
