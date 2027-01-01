import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import KanjiIndexPanel from "../components/KanjiIndexPanel";

const BASIC_ROWS = [
  { label: "Vokal", items: [["あ", "a"], ["い", "i"], ["う", "u"], ["え", "e"], ["お", "o"]] },
  { label: "K", items: [["か", "ka"], ["き", "ki"], ["く", "ku"], ["け", "ke"], ["こ", "ko"]] },
  { label: "S", items: [["さ", "sa"], ["し", "shi"], ["す", "su"], ["せ", "se"], ["そ", "so"]] },
  { label: "T", items: [["た", "ta"], ["ち", "chi"], ["つ", "tsu"], ["て", "te"], ["と", "to"]] },
  { label: "N", items: [["な", "na"], ["に", "ni"], ["ぬ", "nu"], ["ね", "ne"], ["の", "no"]] },
  { label: "H", items: [["は", "ha"], ["ひ", "hi"], ["ふ", "fu"], ["へ", "he"], ["ほ", "ho"]] },
  { label: "M", items: [["ま", "ma"], ["み", "mi"], ["む", "mu"], ["め", "me"], ["も", "mo"]] },
  { label: "Y", items: [["や", "ya"], ["ゆ", "yu"], ["よ", "yo"]] },
  { label: "R", items: [["ら", "ra"], ["り", "ri"], ["る", "ru"], ["れ", "re"], ["ろ", "ro"]] },
  { label: "W", items: [["わ", "wa"], ["を", "wo"]] },
  { label: "N nasal", items: [["ん", "n"]] },
];

const VOICED_ROWS = [
  {
    label: "Dakuten · G",
    type: "dakuten",
    items: [["が", "ga", "か"], ["ぎ", "gi", "き"], ["ぐ", "gu", "く"], ["げ", "ge", "け"], ["ご", "go", "こ"]],
  },
  {
    label: "Dakuten · Z",
    type: "dakuten",
    items: [["ざ", "za", "さ"], ["じ", "ji", "し"], ["ず", "zu", "す"], ["ぜ", "ze", "せ"], ["ぞ", "zo", "そ"]],
  },
  {
    label: "Dakuten · D",
    type: "dakuten",
    items: [["だ", "da", "た"], ["ぢ", "ji", "ち"], ["づ", "zu", "つ"], ["で", "de", "て"], ["ど", "do", "と"]],
  },
  {
    label: "Dakuten · B",
    type: "dakuten",
    items: [["ば", "ba", "は"], ["び", "bi", "ひ"], ["ぶ", "bu", "ふ"], ["べ", "be", "へ"], ["ぼ", "bo", "ほ"]],
  },
  {
    label: "Handakuten · P",
    type: "handakuten",
    items: [["ぱ", "pa", "は"], ["ぴ", "pi", "ひ"], ["ぷ", "pu", "ふ"], ["ぺ", "pe", "へ"], ["ぽ", "po", "ほ"]],
  },
];

const ROWS = [...BASIC_ROWS, ...VOICED_ROWS];
const KANA_ITEMS = ROWS.flatMap((row) =>
  row.items.map(([hiragana, romaji, baseKana]) => ({
    hiragana,
    romaji,
    baseKana,
    type: row.type,
  }))
);
const INITIAL_KANA = "あ";

function toKatakana(hiragana) {
  return String.fromCodePoint(...Array.from(hiragana, (char) => {
    const code = char.codePointAt(0);
    return code >= 0x3041 && code <= 0x3096 ? code + 0x60 : code;
  }));
}

function KanaSection({ title, rows, mode, selected, onSelect }) {
  return (
    <section className="kana-section" aria-label={title}>
      <h2 className="kana-section__title">{title}</h2>
      <div className="kana-rows">
        {rows.map((row) => (
          <div className="kana-row" key={row.label} role="group" aria-label={`${row.label} baris`}>
            {row.items.map(([hiragana, romaji, baseKana]) => {
              const character = mode === "katakana" ? toKatakana(hiragana) : hiragana;
              const isSelected = selected?.hiragana === hiragana;
              return (
                <button
                  type="button"
                  key={hiragana}
                  className={`kana-cell${isSelected ? " is-selected" : ""}`}
                  onClick={() => onSelect({ hiragana, romaji, baseKana, type: row.type })}
                  aria-pressed={isSelected}
                  aria-label={`${character}, dibaca ${romaji}. Dengarkan pelafalan`}
                  title={`Dengarkan ${character} (${romaji})`}
                >
                  <span className="kana-cell__character" lang="ja">{character}</span>
                  <span className="kana-cell__romaji">{romaji}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function KanaPage() {
  const location = useLocation();
  const initialKanji =
    typeof location.state?.kanjiChar === "string" ? location.state.kanjiChar : "";
  const [activeTable, setActiveTable] = useState(() => (initialKanji ? "kanji" : "kana"));
  const [mode, setMode] = useState("hiragana");
  const [selectedHiragana, setSelectedHiragana] = useState(INITIAL_KANA);

  const selected = KANA_ITEMS.find((item) => item.hiragana === selectedHiragana) || null;

  const selectedCharacter = selected
    ? mode === "katakana" ? toKatakana(selected.hiragana) : selected.hiragana
    : "";
  const baseCharacter = selected?.baseKana
    ? mode === "katakana" ? toKatakana(selected.baseKana) : selected.baseKana
    : "";

  const playPronunciation = (kana) => {
    if (!("speechSynthesis" in window)) {
      toast.info("Browser belum mendukung suara otomatis", {
        description: "Coba buka halaman ini dengan Chrome atau Edge terbaru.",
      });
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(kana);
    utterance.lang = "ja-JP";
    utterance.rate = 0.8;
    window.speechSynthesis.speak(utterance);
  };

  useEffect(
    () => () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    []
  );

  const pilihKana = (item) => {
    setSelectedHiragana(item.hiragana);
    playPronunciation(mode === "katakana" ? toKatakana(item.hiragana) : item.hiragana);
  };

  const tips = selected?.type === "dakuten"
    ? `Dari ${baseCharacter} + tanda tenten (゛) menjadi bunyi "${selected.romaji}".`
    : selected?.type === "handakuten"
      ? `Dari ${baseCharacter} + tanda maru (゜) menjadi bunyi "${selected.romaji}".`
      : `Dibaca "${selected?.romaji}". Ucapkan perlahan sambil mengingat bentuk hurufnya.`;

  return (
    <div className="page kana-page">
      <div className="kana-panel">
        <header className="kana-header">
          <div className="kana-header__copy">
            <h1 className="kana-title">
              <span lang="ja" aria-hidden="true">あ</span>
              Tabel Kana &amp; Kanji
            </h1>
            <p className="kana-description">
              Pelajari huruf Kana dengan audio atau telusuri kanji berdasarkan bacaan dan arti.
            </p>
          </div>
        </header>

        <div className="kana-page-tabs" role="group" aria-label="Pilih tabel">
          <button
            type="button"
            className={`kana-page-tab${activeTable === "kana" ? " is-active" : ""}`}
            onClick={() => setActiveTable("kana")}
            aria-pressed={activeTable === "kana"}
          >
            あ Tabel Kana
          </button>
          <button
            type="button"
            className={`kana-page-tab${activeTable === "kanji" ? " is-active" : ""}`}
            onClick={() => setActiveTable("kanji")}
            aria-pressed={activeTable === "kanji"}
          >
            漢 Kelompok Kanji
          </button>
        </div>

        {activeTable === "kana" ? (
          <>
            <div className="kana-view-header">
              <h2 className="kana-section__title">Tabel Interaktif Hiragana &amp; Katakana</h2>
              <div className="kana-tabs" role="group" aria-label="Pilih jenis Kana">
                <button
                  type="button"
                  className={`kana-tab${mode === "hiragana" ? " is-active" : ""}`}
                  onClick={() => setMode("hiragana")}
                  aria-pressed={mode === "hiragana"}
                >
                  Hiragana <span>(Asli Jepang)</span>
                </button>
                <button
                  type="button"
                  className={`kana-tab${mode === "katakana" ? " is-active" : ""}`}
                  onClick={() => setMode("katakana")}
                  aria-pressed={mode === "katakana"}
                >
                  Katakana <span>(Kata Serapan)</span>
                </button>
              </div>
            </div>

            <div className="kana-tip" aria-live="polite">
              <span className="kana-tip__character" lang="ja">{selectedCharacter}</span>
              <span className="kana-tip__text">
                (dibaca <strong>"{selected?.romaji}"</strong>) — {tips}
              </span>
              <button
                type="button"
                className="kana-tip__play"
                onClick={() => selected && playPronunciation(selectedCharacter)}
                aria-label={`Dengarkan ${selectedCharacter}`}
                title="Putar pelafalan"
              >
                🔊
              </button>
            </div>

            <div className="kana-columns">
              <KanaSection
                title="Huruf Dasar (Gojūon — 46 Huruf)"
                rows={BASIC_ROWS}
                mode={mode}
                selected={selected}
                onSelect={pilihKana}
              />
              <KanaSection
                title="Bunyi Tebal & Letup (Dakuten / Handakuten)"
                rows={VOICED_ROWS}
                mode={mode}
                selected={selected}
                onSelect={pilihKana}
              />
            </div>
          </>
        ) : (
          <KanjiIndexPanel initialKanji={initialKanji} />
        )}
      </div>
    </div>
  );
}
