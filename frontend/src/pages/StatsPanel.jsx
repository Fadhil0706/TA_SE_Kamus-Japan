import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";
import { getQuizStats, resetQuizStats } from "../api";

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StatsPanel() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setStats(await getQuizStats());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReset = async () => {
    if (!window.confirm("Hapus seluruh riwayat latihan dan statistik? Tindakan ini tidak bisa dibatalkan.")) {
      return;
    }
    try {
      await resetQuizStats();
      await load();
    } catch (err) {
      toast.error("Gagal mereset statistik", { description: err.message });
    }
  };

  if (loading) {
    return (
      <div className="panel">
        <div className="empty">Memuat statistik...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel">
        <div className="notice notice--err">{error}</div>
      </div>
    );
  }

  const kosong = !stats || stats.total_sessions === 0;

  return (
    <>
      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-card__label">Sesi latihan</span>
          <span className="stat-card__value">{stats.total_sessions}</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Total jawaban</span>
          <span className="stat-card__value">{stats.total_answers}</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Akurasi keseluruhan</span>
          <span className="stat-card__value">{stats.accuracy}%</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Kata pernah dilatih</span>
          <span className="stat-card__value">{stats.unique_words_practiced}</span>
        </div>
      </div>

      {kosong ? (
        <div className="empty">
          <div className="empty__icon">📊</div>
          Belum ada latihan. Buka <strong>🎯 Mulai Kuis</strong> di menu, jawab beberapa kartu,
          lalu statistik di sini akan terisi otomatis.
        </div>
      ) : (
        <>
          <div className="panel">
            <div className="panel__head">
              <div>
                <h2 className="panel__title">Progres per Level JLPT</h2>
                <p className="panel__desc">
                  Berdasarkan jawabanmu di kuis. Akurasi tertinggi per sesi: {stats.best_accuracy}%
                </p>
              </div>
              <button type="button" onClick={handleReset} className="btn btn--sm btn--danger">
                Hapus riwayat
              </button>
            </div>

            {stats.per_jlpt.length === 0 ? (
              <p className="hint">Belum ada jawaban tercatat.</p>
            ) : (
              <div className="progress-list">
                {stats.per_jlpt.map((item) => (
                  <div className="progress-row" key={item.level}>
                    <span className="progress-row__label">JLPT {item.level}</span>
                    <div className="progress-row__bar">
                      <div style={{ width: `${item.accuracy}%` }} />
                    </div>
                    <span className="progress-row__value">
                      {item.correct}/{item.answered} · {item.accuracy}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <h2 className="panel__title">Kata yang Sering Salah</h2>
            <p className="panel__desc">Urut dari yang paling sering keliru dijawab.</p>

            {stats.hardest_words.length === 0 ? (
              <p className="hint">Belum ada kata yang salah. Bagus!</p>
            ) : (
              <div className="table-wrap" style={{ marginTop: "12px" }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kanji / Kana</th>
                      <th>Arti</th>
                      <th>Level</th>
                      <th>Salah</th>
                      <th>Akurasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.hardest_words.map((word) => (
                      <tr key={word.word_id}>
                        <td className="jp">
                          {word.kanji || word.kana} <em>({word.kana})</em>
                        </td>
                        <td>{word.meaning_id}</td>
                        <td>
                          <span className="badge badge--jlpt">{word.jlpt_level}</span>
                        </td>
                        <td>
                          {word.wrong}/{word.total}
                        </td>
                        <td>{word.accuracy}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel">
            <h2 className="panel__title">Riwayat Latihan</h2>
            <p className="panel__desc">Sesi terbaru, maksimal 8 sesi.</p>

            <div className="table-wrap" style={{ marginTop: "12px" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Level</th>
                    <th>Benar</th>
                    <th>Akurasi</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recent_sessions.map((session) => (
                    <tr key={session.id}>
                      <td>{formatDate(session.created_at)}</td>
                      <td>{session.jlpt_level ? `JLPT ${session.jlpt_level}` : "Campuran"}</td>
                      <td>
                        {session.correct_answers}/{session.total_questions}
                      </td>
                      <td>{session.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
