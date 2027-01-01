import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import KanaPage from "./KanaPage";

describe("KanaPage", () => {
  it("renders all basic and voiced kana as accessible buttons", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <KanaPage />
      </MemoryRouter>
    );
    const kanaButtons = markup.match(/class="kana-cell(?: is-selected)?"/g) || [];

    expect(kanaButtons).toHaveLength(71);
    expect(markup).toContain('aria-label="が, dibaca ga. Dengarkan pelafalan"');
    expect(markup).toContain('aria-label="ぱ, dibaca pa. Dengarkan pelafalan"');
  });

  it("provides Hiragana and Katakana controls with a pronunciation action", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <KanaPage />
      </MemoryRouter>
    );

    expect(markup).toContain("Tabel Kana &amp; Kanji");
    expect(markup).toContain('aria-label="Pilih jenis Kana"');
    expect(markup).toContain("Katakana");
    expect(markup).toContain('aria-label="Dengarkan あ"');
  });

  it("opens the Kanji table when navigation state contains a Kanji character", () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    let markup;
    try {
      markup = renderToStaticMarkup(
        <MemoryRouter initialEntries={[{ pathname: "/kana", state: { kanjiChar: "食" } }]}>
          <KanaPage />
        </MemoryRouter>
      );
    } finally {
      vi.unstubAllGlobals();
    }

    expect(markup).toContain('class="kana-page-tab is-active"');
    expect(markup).toContain("Kelompok Kanji");
    expect(markup).toContain("食");
  });
});
