import { useEffect, useState } from "react";
import { toast } from "sonner";

const CATEGORIES = [
  { id: "all", label: "Semua" },
  { id: "greetings", label: "Salam & Sopan Santun" },
  { id: "restaurant", label: "Restoran & Belanja" },
  { id: "transport", label: "Transportasi & Arah" },
  { id: "work", label: "Kerja & Teknologi" },
  { id: "emergency", label: "Darurat & Kesehatan" },
];

const PHRASES = [
  {
    category: "greetings",
    japanese: "おはようございます",
    romaji: "Ohayou gozaimasu",
    meaning: "Selamat pagi (sopan)",
    tip: "Umumnya digunakan sampai sekitar pukul 10 pagi atau saat pertama bertemu rekan kerja.",
  },
  {
    category: "greetings",
    japanese: "こんにちは",
    romaji: "Konnichiwa",
    meaning: "Selamat siang / Halo",
    tip: "Sapaan standar dari siang hingga sore hari.",
  },
  {
    category: "greetings",
    japanese: "こんばんは",
    romaji: "Konbanwa",
    meaning: "Selamat malam",
    tip: "Dipakai saat bertemu pada malam hari, bukan untuk berpamitan tidur.",
  },
  {
    category: "greetings",
    japanese: "ありがとうございます",
    romaji: "Arigatou gozaimasu",
    meaning: "Terima kasih banyak",
    tip: "Tambahan gozaimasu membuat ucapan terdengar lebih sopan.",
  },
  {
    category: "greetings",
    japanese: "すみません",
    romaji: "Sumimasen",
    meaning: "Permisi / Maaf",
    tip: "Bisa untuk menarik perhatian, meminta maaf ringan, atau memanggil pelayan.",
  },
  {
    category: "greetings",
    japanese: "ごめんなさい",
    romaji: "Gomen nasai",
    meaning: "Maaf",
    tip: "Ungkapan permintaan maaf yang lebih personal dan tulus.",
  },
  {
    category: "greetings",
    japanese: "お願いします",
    romaji: "Onegaishimasu",
    meaning: "Tolong / Mohon bantuannya",
    tip: "Sering dipakai untuk mengakhiri permintaan dengan sopan.",
  },
  {
    category: "greetings",
    japanese: "はじめまして",
    romaji: "Hajimemashite",
    meaning: "Salam kenal",
    tip: "Ucapkan saat pertama kali berkenalan dengan seseorang.",
  },
  {
    category: "greetings",
    japanese: "よろしくお願いします",
    romaji: "Yoroshiku onegaishimasu",
    meaning: "Mohon kerja samanya",
    tip: "Ungkapan sopan yang umum setelah berkenalan atau memulai kerja sama.",
  },
  {
    category: "greetings",
    japanese: "さようなら",
    romaji: "Sayounara",
    meaning: "Selamat tinggal",
    tip: "Terdengar seperti perpisahan yang cukup lama; untuk pamit santai, gunakan jaa mata.",
  },
  {
    category: "restaurant",
    japanese: "これをください",
    romaji: "Kore o kudasai",
    meaning: "Tolong yang ini",
    tip: "Sambil menunjuk menu atau barang yang diinginkan.",
  },
  {
    category: "restaurant",
    japanese: "おすすめは何ですか",
    romaji: "Osusume wa nan desu ka?",
    meaning: "Apa rekomendasinya?",
    tip: "Cara mudah meminta rekomendasi makanan atau barang.",
  },
  {
    category: "restaurant",
    japanese: "水をください",
    romaji: "Mizu o kudasai",
    meaning: "Tolong beri saya air",
    tip: "Mizu berarti air; untuk air putih di restoran, frasa ini mudah dipahami.",
  },
  {
    category: "restaurant",
    japanese: "メニューをお願いします",
    romaji: "Menyuu o onegaishimasu",
    meaning: "Menunya, tolong",
    tip: "Gunakan saat meminta menu kepada staf restoran.",
  },
  {
    category: "restaurant",
    japanese: "お会計をお願いします",
    romaji: "Okaikei o onegaishimasu",
    meaning: "Minta tagihannya, tolong",
    tip: "Dipakai untuk meminta total pembayaran di restoran.",
  },
  {
    category: "restaurant",
    japanese: "これはいくらですか",
    romaji: "Kore wa ikura desu ka?",
    meaning: "Ini harganya berapa?",
    tip: "Kore berarti ini; ganti dengan sore untuk menanyakan barang yang dekat lawan bicara.",
  },
  {
    category: "restaurant",
    japanese: "袋はいりません",
    romaji: "Fukuro wa irimasen",
    meaning: "Saya tidak perlu kantong",
    tip: "Berguna saat berbelanja jika membawa tas sendiri.",
  },
  {
    category: "restaurant",
    japanese: "アレルギーがあります",
    romaji: "Arerugii ga arimasu",
    meaning: "Saya punya alergi",
    tip: "Sebutkan nama bahan setelah frasa ini, misalnya tamago (telur).",
  },
  {
    category: "transport",
    japanese: "駅はどこですか",
    romaji: "Eki wa doko desu ka?",
    meaning: "Stasiun ada di mana?",
    tip: "Ganti eki dengan tempat tujuan lain, seperti toire (toilet).",
  },
  {
    category: "transport",
    japanese: "この電車は東京に行きますか",
    romaji: "Kono densha wa Toukyou ni ikimasu ka?",
    meaning: "Apakah kereta ini pergi ke Tokyo?",
    tip: "Ganti Tokyo dengan nama kota tujuanmu.",
  },
  {
    category: "transport",
    japanese: "ここに行きたいです",
    romaji: "Koko ni ikitai desu",
    meaning: "Saya ingin pergi ke sini",
    tip: "Tunjukkan alamat atau lokasi di ponsel sambil mengucapkannya.",
  },
  {
    category: "transport",
    japanese: "次の駅で降ります",
    romaji: "Tsugi no eki de orimasu",
    meaning: "Saya turun di stasiun berikutnya",
    tip: "Berguna saat memberi tahu teman perjalanan atau staf.",
  },
  {
    category: "transport",
    japanese: "タクシーを呼んでください",
    romaji: "Takushii o yonde kudasai",
    meaning: "Tolong panggilkan taksi",
    tip: "Kata takushii berarti taksi; yonde kudasai berarti tolong panggilkan.",
  },
  {
    category: "transport",
    japanese: "道に迷いました",
    romaji: "Michi ni mayoimashita",
    meaning: "Saya tersesat",
    tip: "Lanjutkan dengan sumimasen untuk meminta bantuan dengan sopan.",
  },
  {
    category: "work",
    japanese: "もう一度お願いします",
    romaji: "Mou ichido onegaishimasu",
    meaning: "Tolong ulangi sekali lagi",
    tip: "Gunakan jika belum mendengar atau memahami ucapan lawan bicara.",
  },
  {
    category: "work",
    japanese: "ゆっくり話してください",
    romaji: "Yukkuri hanashite kudasai",
    meaning: "Tolong bicara pelan-pelan",
    tip: "Bisa dilanjutkan dengan Nihongo de (dalam bahasa Jepang).",
  },
  {
    category: "work",
    japanese: "少々お待ちください",
    romaji: "Shoushou omachi kudasai",
    meaning: "Mohon tunggu sebentar",
    tip: "Ungkapan formal yang sering terdengar di toko dan tempat kerja.",
  },
  {
    category: "work",
    japanese: "会議は何時からですか",
    romaji: "Kaigi wa nanji kara desu ka?",
    meaning: "Rapat mulai jam berapa?",
    tip: "Nanji kara berarti mulai pukul berapa.",
  },
  {
    category: "work",
    japanese: "パソコンが動きません",
    romaji: "Pasokon ga ugokimasen",
    meaning: "Komputer saya tidak berfungsi",
    tip: "Frasa praktis untuk menjelaskan kendala teknis di kantor.",
  },
  {
    category: "work",
    japanese: "メールで送ります",
    romaji: "Meeru de okurimasu",
    meaning: "Saya akan mengirim lewat email",
    tip: "Ganti meeru dengan chaatto untuk mengatakan akan mengirim lewat chat.",
  },
  {
    category: "emergency",
    japanese: "助けてください",
    romaji: "Tasukete kudasai",
    meaning: "Tolong bantu saya",
    tip: "Gunakan saat membutuhkan pertolongan segera.",
  },
  {
    category: "emergency",
    japanese: "病院はどこですか",
    romaji: "Byouin wa doko desu ka?",
    meaning: "Rumah sakit ada di mana?",
    tip: "Byouin berarti rumah sakit.",
  },
  {
    category: "emergency",
    japanese: "救急車を呼んでください",
    romaji: "Kyuukyuusha o yonde kudasai",
    meaning: "Tolong panggil ambulans",
    tip: "Gunakan untuk meminta bantuan medis darurat.",
  },
  {
    category: "emergency",
    japanese: "ここが痛いです",
    romaji: "Koko ga itai desu",
    meaning: "Bagian sini terasa sakit",
    tip: "Tunjuk bagian tubuh yang sakit saat mengucapkannya.",
  },
  {
    category: "emergency",
    japanese: "気分が悪いです",
    romaji: "Kibun ga warui desu",
    meaning: "Saya merasa tidak enak badan",
    tip: "Bisa digunakan saat merasa mual, pusing, atau kurang sehat.",
  },
  {
    category: "emergency",
    japanese: "日本語がわかりません",
    romaji: "Nihongo ga wakarimasen",
    meaning: "Saya tidak mengerti bahasa Jepang",
    tip: "Setelahnya, kamu bisa bertanya eigo ga hanasemasu ka? (Apakah bisa bahasa Inggris?).",
  },
  {
    category: "emergency",
    japanese: "英語を話せる人はいますか",
    romaji: "Eigo o hanaseru hito wa imasu ka?",
    meaning: "Apakah ada yang bisa bahasa Inggris?",
    tip: "Berguna saat meminta bantuan di stasiun, hotel, atau rumah sakit.",
  },
  {
    category: "emergency",
    japanese: "財布をなくしました",
    romaji: "Saifu o nakushimashita",
    meaning: "Saya kehilangan dompet",
    tip: "Saifu berarti dompet; ganti dengan pasupooto untuk paspor.",
  },
];

function playPhrase(japanese) {
  if (!("speechSynthesis" in window)) {
    toast.info("Browser belum mendukung suara otomatis", {
      description: "Coba buka halaman ini dengan Chrome atau Edge terbaru.",
    });
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(japanese);
  utterance.lang = "ja-JP";
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

export default function FrasaPage() {
  const [activeCategory, setActiveCategory] = useState("all");
  const visiblePhrases =
    activeCategory === "all"
      ? PHRASES
      : PHRASES.filter((phrase) => phrase.category === activeCategory);

  useEffect(
    () => () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    []
  );

  return (
    <div className="page phrase-page">
      <section className="phrase-panel">
        <header className="phrase-header">
          <span className="phrase-header__icon" aria-hidden="true">💬</span>
          <div>
            <h1 className="phrase-title">Buku Saku Frasa Sehari-hari</h1>
            <p className="phrase-description">
              Ungkapan bahasa Jepang yang sering dipakai saat berwisata, bekerja, dan berbicara
              sopan.
            </p>
          </div>
        </header>

        <div className="phrase-categories" role="group" aria-label="Filter kategori frasa">
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`phrase-category${activeCategory === category.id ? " is-active" : ""}`}
              onClick={() => setActiveCategory(category.id)}
              aria-pressed={activeCategory === category.id}
            >
              {category.label}
            </button>
          ))}
        </div>

        <p className="phrase-count" aria-live="polite">
          Menampilkan {visiblePhrases.length} frasa
        </p>

        <div className="phrase-grid">
          {visiblePhrases.map((phrase) => (
            <article className="phrase-card" key={phrase.japanese}>
              <div className="phrase-card__top">
                <span className="phrase-card__category">
                  {CATEGORIES.find((category) => category.id === phrase.category)?.label}
                </span>
                <button
                  type="button"
                  className="phrase-card__audio"
                  onClick={() => playPhrase(phrase.japanese)}
                  aria-label={`Dengarkan ${phrase.japanese}`}
                  title={`Dengarkan ${phrase.japanese}`}
                >
                  🔊
                </button>
              </div>
              <h2 className="phrase-card__japanese" lang="ja">{phrase.japanese}</h2>
              <p className="phrase-card__romaji">{phrase.romaji}</p>
              <p className="phrase-card__meaning">{phrase.meaning}</p>
              <p className="phrase-card__tip">
                <span aria-hidden="true">💡</span>
                {phrase.tip}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
