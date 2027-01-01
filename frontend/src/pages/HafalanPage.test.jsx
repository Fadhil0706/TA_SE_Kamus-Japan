import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import HafalanPage from "./HafalanPage";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HafalanPage", () => {
  it("shows the usage guide and keeps quiz and statistics inside the page", () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <HafalanPage />
      </MemoryRouter>
    );

    expect(markup).toContain("Langkah penggunaan");
    expect(markup).toContain("Daftar Hafalan");
    expect(markup).toContain("Mulai Kuis");
    expect(markup).toContain("Statistik Hafalan");
    expect(markup).toContain("Koleksi Pribadi");
  });
});
