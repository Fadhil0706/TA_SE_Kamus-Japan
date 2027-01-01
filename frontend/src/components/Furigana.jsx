/**
 * Menampilkan kalimat contoh dengan furigana (ruby) bila ada token sentence_ruby;
 * kalau tidak ada (mis. kalimat murni hiragana), tampil sebagai teks biasa.
 */
export default function Furigana({ contoh, teks, className = "" }) {
  const token = contoh?.sentence_ruby;
  if (Array.isArray(token) && token.length > 0) {
    return (
      <span className={className}>
        {token.map((tok, i) =>
          Array.isArray(tok) && tok.length > 1 ? (
            <ruby key={i}>
              {tok[0]}
              <rt>{tok[1]}</rt>
            </ruby>
          ) : (
            <span key={i}>{Array.isArray(tok) ? tok[0] : tok}</span>
          )
        )}
      </span>
    );
  }
  return <span className={className}>{contoh?.sentence_jp || teks || ""}</span>;
}
