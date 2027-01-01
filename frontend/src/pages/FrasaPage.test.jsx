import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import FrasaPage from "./FrasaPage";

describe("FrasaPage", () => {
  it("shows practical phrases with Japanese, romaji, translations, and listening controls", () => {
    const markup = renderToStaticMarkup(<FrasaPage />);
    const phraseCards = markup.match(/class="phrase-card"/g) || [];

    expect(phraseCards).toHaveLength(38);
    expect(markup).toContain("Buku Saku Frasa Sehari-hari");
    expect(markup).toContain("おはようございます");
    expect(markup).toContain("Ohayou gozaimasu");
    expect(markup).toContain("Selamat pagi (sopan)");
    expect(markup).toContain('aria-label="Dengarkan おはようございます"');
  });

  it("offers the everyday phrase categories", () => {
    const markup = renderToStaticMarkup(<FrasaPage />);

    expect(markup).toContain("Salam &amp; Sopan Santun");
    expect(markup).toContain("Restoran &amp; Belanja");
    expect(markup).toContain("Transportasi &amp; Arah");
    expect(markup).toContain("Darurat &amp; Kesehatan");
  });
});
