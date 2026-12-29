import { useState, useEffect, useCallback } from "react";
import * as wanakana from "wanakana";

const SPEED_OPTIONS = [
  { id: "slow", label: "0.5x (Lambat)", duration: 1.1 },
  { id: "normal", label: "1x (Normal)", duration: 0.55 },
  { id: "fast", label: "2x (Cepat)", duration: 0.25 },
];

import Modal, { ModalClose, ModalTitle } from "./Modal";

export default function KanjiStrokeModal({ kanjiChar, onClose, onLihatKelompok }) {
  const [svgContent, setSvgContent] = useState("");
  const [strokeCount, setStrokeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [animKey, setAnimKey] = useState(0);
  const [showNumbers, setShowNumbers] = useState(true);
  const [speed, setSpeed] = useState(SPEED_OPTIONS[1]); // Default: Normal 1x

  // Data Onyomi & Kunyomi dari KanjiAPI
  const [readings, setReadings] = useState({
    onyomi: [],
    kunyomi: [],
    loading: true,
  });

  // 1. Ambil data Onyomi (Katakana) & Kunyomi (Hiragana)
  useEffect(() => {
    if (!kanjiChar) return;
    let isMounted = true;
    setReadings({ onyomi: [], kunyomi: [], loading: true });

    fetch(`https://kanjiapi.dev/v1/kanji/${encodeURIComponent(kanjiChar)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted) return;
        if (data) {
          setReadings({
            onyomi: (data.on_readings || []).map((r) => ({
              kana: wanakana.toKatakana(r),
              romaji: wanakana.toRomaji(r),
            })),
            kunyomi: (data.kun_readings || []).map((r) => ({
              kana: wanakana.toHiragana(r),
              romaji: wanakana.toRomaji(r.replace(/\./g, "-")),
            })),
            loading: false,
          });
        } else {
          setReadings({ onyomi: [], kunyomi: [], loading: false });
        }
      })
      .catch(() => {
        if (isMounted) setReadings({ onyomi: [], kunyomi: [], loading: false });
      });

    return () => {
      isMounted = false;
    };
  }, [kanjiChar]);

  // 2. Ambil SVG urutan goresan dari KanjiVG & terapkan kecepatan animasi
  const loadKanjiSvg = useCallback(async () => {
    if (!kanjiChar) return;
    setLoading(true);
    setError("");

    try {
      const codePoint = kanjiChar.codePointAt(0).toString(16).padStart(5, "0");
      const url = `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${codePoint}.svg`;

      const res = await fetch(url);
      if (!res.ok) {
        throw new Error("Data goresan untuk karakter ini tidak ditemukan.");
      }

      const rawSvg = await res.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawSvg, "image/svg+xml");
      const svgEl = doc.querySelector("svg");

      if (!svgEl) {
        throw new Error("Format SVG tidak valid.");
      }

      svgEl.setAttribute("width", "210");
      svgEl.setAttribute("height", "210");
      svgEl.style.overflow = "visible";

      const paths = svgEl.querySelectorAll("path");
      setStrokeCount(paths.length);

      const guideGroup = doc.createElementNS("http://www.w3.org/2000/svg", "g");
      guideGroup.setAttribute("stroke", "#e2e8f0");
      guideGroup.setAttribute("stroke-width", "4");
      guideGroup.setAttribute("fill", "none");
      guideGroup.setAttribute("stroke-linecap", "round");
      guideGroup.setAttribute("stroke-linejoin", "round");

      const d = speed.duration;

      paths.forEach((p, idx) => {
        const guidePath = p.cloneNode(true);
        guideGroup.appendChild(guidePath);

        const length = 150;
        p.style.stroke = "#4f46e5";
        p.style.strokeWidth = "4";
        p.style.fill = "none";
        p.style.strokeLinecap = "round";
        p.style.strokeLinejoin = "round";
        p.style.strokeDasharray = `${length}`;
        p.style.strokeDashoffset = `${length}`;
        p.style.animation = `drawStroke ${d}s ease forwards ${idx * d}s`;
      });

      svgEl.insertBefore(guideGroup, svgEl.firstChild);

      const numberGroups = svgEl.querySelectorAll('[id^="kvg:StrokeNumbers"]');
      numberGroups.forEach((ng) => {
        ng.style.display = showNumbers ? "inline" : "none";
        ng.style.fontSize = "8px";
        ng.style.fill = "#e11d48";
        ng.style.fontWeight = "700";
      });

      setSvgContent(svgEl.outerHTML);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [kanjiChar, showNumbers, speed]);

  useEffect(() => {
    loadKanjiSvg();
  }, [loadKanjiSvg]);

  // 3. Auto-loop: ulangi animasi secara otomatis setelah selesai + jeda 1,2 detik
  useEffect(() => {
    if (loading || error || strokeCount === 0) return;

    const totalDurationMs = strokeCount * speed.duration * 1000 + 1200;
    const timer = setInterval(() => {
      setAnimKey((k) => k + 1);
    }, totalDurationMs);

    return () => clearInterval(timer);
  }, [loading, error, strokeCount, speed]);

  if (!kanjiChar) return null;

  return (
    <Modal onClose={onClose} wide customHeader className="modal--kanji">
      <style>{`
        @keyframes drawStroke {
          to {
            stroke-dashoffset: 0;
          }
        }
      `}</style>

      <div className="modal__head" style={{ alignItems: "flex-start" }}>
        <div>
          <span className="tag-pill">
            URUTAN GORESAN &amp; CARA BACA
          </span>
          <ModalTitle asChild>
            <h3 className="modal__title" style={{ marginTop: "6px", fontSize: "18px" }}>
              Kanji:{" "}
              <span className="jp-font" style={styles.kanjiHighlight}>
                {kanjiChar}
              </span>
            </h3>
          </ModalTitle>
        </div>
        <ModalClose asChild>
          <button type="button" className="icon-btn" title="Tutup (Esc)" aria-label="Tutup">
            ✕
          </button>
        </ModalClose>
      </div>

        {/* Kotak Kanvas Latihan Menulis */}
        <div style={styles.canvasWrapper}>
          <div style={styles.gridBox}>
            <div style={styles.crosshairV} />
            <div style={styles.crosshairH} />

            {loading ? (
              <div style={styles.statusText}>Memuat urutan goresan...</div>
            ) : error ? (
              <div style={styles.errorText}>{error}</div>
            ) : (
              <div
                key={`${animKey}-${speed.id}-${showNumbers}`}
                dangerouslySetInnerHTML={{ __html: svgContent }}
                style={{ position: "relative", zIndex: 2 }}
              />
            )}
          </div>
        </div>

        {/* Kontrol Kecepatan & Nomor Goresan */}
        <div style={styles.controlPanel}>
          <div style={styles.speedRow}>
            <span style={styles.controlLabel}>Kecepatan:</span>
            <div style={styles.speedGroup}>
              {SPEED_OPTIONS.map((opt) => {
                const active = speed.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSpeed(opt);
                      setAnimKey((k) => k + 1);
                    }}
                    style={{
                      ...styles.speedBtn,
                      backgroundColor: active ? "var(--brand-600)" : "var(--surface)",
                      color: active ? "#ffffff" : "var(--ink-500)",
                      borderColor: active ? "#4f46e5" : "#cbd5e1",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={styles.metaRow}>
            <span style={styles.strokeBadge}>Total: {strokeCount} Goresan • Auto-Loop</span>
            <label style={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={showNumbers}
                onChange={(e) => setShowNumbers(e.target.checked)}
              />
              Nomor Urutan
            </label>
          </div>
        </div>

        {/* Bagian Onyomi (Katakana) & Kunyomi (Hiragana) + Romaji */}
        <div style={styles.readingsBox}>
          {readings.loading ? (
            <div style={styles.readingEmpty}>Memuat cara baca...</div>
          ) : (
            <>
              <div style={styles.readingRow}>
                <span style={styles.onBadge}>ONYOMI</span>
                <div style={styles.readingList}>
                  {readings.onyomi.length > 0 ? (
                    readings.onyomi.map((item, idx) => (
                      <span key={`on-${idx}`} style={styles.readingPill}>
                        <strong className="jp-font">{item.kana}</strong>{" "}
                        <span style={styles.romajiText}>({item.romaji})</span>
                      </span>
                    ))
                  ) : (
                    <span style={styles.readingEmpty}>-</span>
                  )}
                </div>
              </div>

              <div style={styles.readingRow}>
                <span style={styles.kunBadge}>KUNYOMI</span>
                <div style={styles.readingList}>
                  {readings.kunyomi.length > 0 ? (
                    readings.kunyomi.map((item, idx) => (
                      <span key={`kun-${idx}`} style={styles.readingPill}>
                        <strong className="jp-font">{item.kana}</strong>{" "}
                        <span style={styles.romajiText}>({item.romaji})</span>
                      </span>
                    ))
                  ) : (
                    <span style={styles.readingEmpty}>-</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {onLihatKelompok && (
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={() => onLihatKelompok(kanjiChar)}
            title="Buka daftar kosakata yang memakai kanji ini"
          >
            🗂️ Lihat kelompok kanji {kanjiChar} — kosakata yang memakainya →
          </button>
        )}
    </Modal>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    backdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "16px",
    zIndex: 1100,
  },
  modal: {
    backgroundColor: "#ffffff",
    borderRadius: "20px",
    padding: "22px",
    width: "100%",
    maxWidth: "430px",
    maxHeight: "92vh",
    overflowY: "auto",
    boxShadow: "0 20px 45px rgba(0, 0, 0, 0.25)",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "10px",
  },
  tag: {
    fontSize: "10px",
    fontWeight: "800",
    letterSpacing: "0.06em",
    color: "#4f46e5",
    backgroundColor: "#eef2ff",
    padding: "3px 8px",
    borderRadius: "999px",
  },
  title: {
    margin: "6px 0 0 0",
    fontSize: "18px",
    color: "#0f172a",
  },
  kanjiHighlight: {
    color: "#4f46e5",
    fontSize: "24px",
  },
  closeBtn: {
    background: "#f1f5f9",
    border: "none",
    borderRadius: "50%",
    width: "32px",
    height: "32px",
    cursor: "pointer",
    fontWeight: "700",
    color: "#475569",
  },
  canvasWrapper: {
    display: "flex",
    justifyContent: "center",
    margin: "8px 0 14px",
  },
  gridBox: {
    width: "225px",
    height: "225px",
    border: "2px solid #cbd5e1",
    borderRadius: "16px",
    backgroundColor: "#fafafa",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  crosshairV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "50%",
    borderLeft: "1px dashed #cbd5e1",
    pointerEvents: "none",
  },
  crosshairH: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    borderTop: "1px dashed #cbd5e1",
    pointerEvents: "none",
  },
  statusText: { fontSize: "13px", color: "var(--ink-500)", zIndex: 2 },
  errorText: { fontSize: "13px", color: "#dc2626", padding: "16px", textAlign: "center", zIndex: 2 },
  controlPanel: {
    backgroundColor: "var(--surface-2)",
    border: "1px solid var(--line)",
    borderRadius: "12px",
    padding: "10px 12px",
    marginBottom: "12px",
  },
  speedRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    flexWrap: "wrap",
    marginBottom: "8px",
  },
  controlLabel: {
    fontSize: "12px",
    fontWeight: "700",
    color: "var(--ink-700)",
  },
  speedGroup: {
    display: "flex",
    gap: "6px",
  },
  speedBtn: {
    padding: "4px 10px",
    border: "1px solid",
    borderRadius: "8px",
    fontSize: "11px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  metaRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: "8px",
    borderTop: "1px dashed var(--line)",
  },
  strokeBadge: {
    fontSize: "12px",
    fontWeight: "700",
    color: "var(--ink-900)",
  },
  checkboxLabel: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    color: "var(--ink-500)",
    cursor: "pointer",
  },
  readingsBox: {
    backgroundColor: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: "12px",
    padding: "12px",
    marginBottom: "14px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  readingRow: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
  },
  onBadge: {
    fontSize: "10px",
    fontWeight: "800",
    backgroundColor: "#dbeafe",
    color: "#1d4ed8",
    padding: "3px 8px",
    borderRadius: "6px",
    minWidth: "62px",
    textAlign: "center",
    marginTop: "2px",
  },
  kunBadge: {
    fontSize: "10px",
    fontWeight: "800",
    backgroundColor: "#dcfce7",
    color: "#15803d",
    padding: "3px 8px",
    borderRadius: "6px",
    minWidth: "62px",
    textAlign: "center",
    marginTop: "2px",
  },
  readingList: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    flex: 1,
  },
  readingPill: {
    fontSize: "12px",
    backgroundColor: "var(--surface-2)",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "2px 8px",
    color: "var(--ink-900)",
  },
  romajiText: {
    color: "var(--ink-500)",
    fontWeight: "500",
  },
  readingEmpty: {
    fontSize: "12px",
    color: "var(--ink-400)",
  },
  actions: {
    display: "flex",
    gap: "10px",
  },
  replayBtn: {
    flex: 2,
    padding: "10px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
  },
  doneBtn: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#f1f5f9",
    color: "#334155",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
  },
};