// Saat dijalankan lewat Docker, alamat ini ditanam saat build (ARG VITE_API_URL)
const API_ORIGIN = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_ORIGIN}/api`;

// --- Helper Manajemen Token & User Session ---
export function getToken() {
  return localStorage.getItem("kamus_token");
}

export function getSavedUser() {
  const raw = localStorage.getItem("kamus_user");
  return raw ? JSON.parse(raw) : null;
}

export function saveAuthSession(token, user) {
  localStorage.setItem("kamus_token", token);
  localStorage.setItem("kamus_user", JSON.stringify(user));
}

/** Perbarui data user di localStorage (mis. setelah ganti foto profil) lalu beri tahu App. */
export function updateSavedUser(patch) {
  const raw = localStorage.getItem("kamus_user");
  if (!raw) return;
  try {
    const gabungan = { ...JSON.parse(raw), ...patch };
    localStorage.setItem("kamus_user", JSON.stringify(gabungan));
    window.dispatchEvent(new CustomEvent("kamus:user-updated", { detail: gabungan }));
  } catch {
    /* abaikan data lama yang rusak */
  }
}

export function clearAuthSession() {
  localStorage.removeItem("kamus_token");
  localStorage.removeItem("kamus_user");
}

// Helper Fetch dengan Header Authorization Otomatis
async function authFetch(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // Jangan set Content-Type manual jika body adalah FormData (upload file)
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    const offline = new Error(
      "Tidak bisa terhubung ke server. Pastikan backend jalan di port 8000 dan buka situs lewat http://localhost:5173"
    );
    offline.status = 0;
    throw offline;
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    let pesan = errorData.detail || `Terjadi kesalahan (${response.status})`;

    // Validasi Pydantic (422) mengirim detail berupa array
    if (Array.isArray(pesan)) {
      pesan = pesan
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "";
          const msg = String(item.msg || "tidak valid").replace(/^Value error, /, "");
          return field ? `${field}: ${msg}` : msg;
        })
        .join(" · ");
    }

    const err = new Error(pesan);
    err.status = response.status;
    if (response.status === 401) {
      clearAuthSession();
      err.message = "Sesi kamu sudah berakhir. Silakan login lagi.";
    }
    throw err;
  }

  return response.json();
}

// ==========================================
// 1. ENDPOINT AUTENTIKASI & USER
// ==========================================

export async function registerUser({ username, email, password }) {
  return authFetch("/users/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password }),
  });
}

export async function loginUser(usernameOrEmail, password) {
  // FastAPI OAuth2PasswordRequestForm menggunakan format x-www-form-urlencoded
  const formBody = new URLSearchParams();
  formBody.append("username", usernameOrEmail);
  formBody.append("password", password);

  const response = await fetch(`${API_BASE_URL}/users/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formBody,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Login gagal");
  }

  const data = await response.json();
  saveAuthSession(data.access_token, data.user);
  return data;
}

export async function forgotPassword(email) {
  return authFetch("/users/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordWithToken({ token, newPassword }) {
  return authFetch("/users/reset-password-token", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function getUserBookmarks() {
  return authFetch("/users/bookmarks");
}

export async function toggleBookmark(wordId) {
  return authFetch(`/users/bookmarks/${wordId}`, {
    method: "POST",
  });
}

// ==========================================
// 2. ENDPOINT KAMUS PUBLIK (PENCARIAN)
// ==========================================

export async function searchWords({
  q = "",
  jlpt = "",
  pos = "",
  jenis = "",
  sort = "newest",
  strokesMin = null,
  strokesMax = null,
  page = 1,
  limit = 20,
  signal,
} = {}) {
  const params = new URLSearchParams();
  if (q) params.append("q", q);
  if (jlpt) params.append("jlpt", jlpt);
  if (pos) params.append("pos", pos);
  if (jenis) params.append("jenis", jenis);
  if (sort) params.append("sort", sort);
  if (strokesMin) params.append("strokes_min", String(strokesMin));
  if (strokesMax) params.append("strokes_max", String(strokesMax));
  params.append("page", String(page));
  params.append("limit", String(limit));

  return authFetch(`/words/?${params.toString()}`, { signal });
}

export async function getWordDetail(wordId) {
  return authFetch(`/words/${wordId}`);
}

export async function getWordExamples(wordId, page = 1, limit = 10) {
  return authFetch(`/words/${wordId}/examples?page=${page}&limit=${limit}`);
}

// ==========================================
// 3. ENDPOINT KHUSUS ADMIN (BULK IMPORT & CRUD)
// ==========================================

export function getCsvTemplateUrl() {
  return `${API_BASE_URL}/words/admin/template-csv`;
}

export async function importWordsCsv(file, defaultJenis = "") {
  const formData = new FormData();
  formData.append("file", file);
  if (defaultJenis) formData.append("default_jenis", defaultJenis);

  return authFetch("/words/admin/import-csv", {
    method: "POST",
    body: formData,
  });
}

export async function createWord(wordData) {
  return authFetch("/words/", {
    method: "POST",
    body: JSON.stringify(wordData),
  });
}

export async function updateWord(wordId, wordData) {
  return authFetch(`/words/${wordId}`, {
    method: "PUT",
    body: JSON.stringify(wordData),
  });
}

export async function deleteWord(wordId) {
  return authFetch(`/words/${wordId}`, {
    method: "DELETE",
  });
}

export async function ubahJenisKata(wordId, jenis) {
  return authFetch(`/words/${wordId}/jenis`, {
    method: "PATCH",
    body: JSON.stringify({ jenis }),
  });
}

// ==========================================
// 3. PENGELOMPOKKAN PER KANJI
// ==========================================

export async function getKanjiIndex() {
  return authFetch("/words/kanji-index");
}

export async function getWordsByKanji(kanjiChar) {
  return authFetch(`/words/kanji/${encodeURIComponent(kanjiChar)}`);
}

// ==========================================
// 4. KUIS & STATISTIK HAFALAN
// ==========================================

export async function submitQuizSession({ answers, jlptLevel = null }) {
  return authFetch("/quiz/sessions", {
    method: "POST",
    body: JSON.stringify({ answers, jlpt_level: jlptLevel }),
  });
}

export async function getQuizStats() {
  return authFetch("/quiz/stats");
}

export async function getQuizHistory(limit = 20) {
  return authFetch(`/quiz/sessions?limit=${limit}`);
}

export async function resetQuizStats() {
  return authFetch("/quiz/sessions", { method: "DELETE" });
}

export async function downloadWordsCsv({ q = "", jlpt = "", pos = "", jenis = "" } = {}) {
  const params = new URLSearchParams();
  if (q) params.append("q", q);
  if (jlpt) params.append("jlpt", jlpt);
  if (pos) params.append("pos", pos);
  if (jenis) params.append("jenis", jenis);

  const token = getToken();
  const response = await fetch(
    `${API_BASE_URL}/words/admin/export-csv${params.toString() ? `?${params}` : ""}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} }
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Gagal mengekspor (${response.status})`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const namaBerkas = /filename=([^;]+)/.exec(disposition)?.[1] || "kamus-jepang.csv";

  const url = URL.createObjectURL(blob);
  const tautan = document.createElement("a");
  tautan.href = url;
  tautan.download = namaBerkas.trim();
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  URL.revokeObjectURL(url);

  return { filename: namaBerkas.trim(), size: blob.size };
}

// ---------- Manajemen pengguna (admin) ----------
export async function listUsers({ q = "", page = 1, limit = 20, status = "", sort = "" } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q) params.append("q", q);
  if (status) params.append("status", status);
  if (sort) params.append("sort", sort);
  return authFetch(`/users/admin/users?${params}`);
}

export async function getUserProgress(userId) {
  return authFetch(`/users/admin/users/${userId}/progress`);
}

export async function setUserRole(userId, role) {
  return authFetch(`/users/admin/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export async function updateMyCredentials({ email, currentPassword, newPassword } = {}) {
  const payload = { current_password: currentPassword };
  if (email !== undefined) payload.email = email;
  if (newPassword) payload.new_password = newPassword;
  return authFetch("/users/me/credentials", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteUser(userId) {
  return authFetch(`/users/admin/users/${userId}`, { method: "DELETE" });
}

// ---------- Profil ----------
export async function getProfile() {
  return authFetch("/users/me/profile");
}

export async function updateProfile(payload) {
  return authFetch("/users/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// ---------- Koleksi pribadi: folder & kata ----------
export async function getFolders() {
  return authFetch("/folders/");
}

export async function createFolder({ name, parent_id = null }) {
  return authFetch("/folders/", {
    method: "POST",
    body: JSON.stringify({ name, parent_id }),
  });
}

export async function updateFolder(folderId, payload) {
  return authFetch(`/folders/${folderId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteFolder(folderId) {
  return authFetch(`/folders/${folderId}`, { method: "DELETE" });
}

export async function importPersonalCsv(file, folderId = null) {
  const formData = new FormData();
  formData.append("file", file);
  const query = folderId != null ? `?folder_id=${folderId}` : "";
  return authFetch(`/folders/import-csv${query}`, { method: "POST", body: formData });
}

export async function getPersonalWords({ folder_id = null, include_children = true, q = "" } = {}) {
  const params = new URLSearchParams();
  if (folder_id != null) params.append("folder_id", String(folder_id));
  params.append("include_children", include_children ? "true" : "false");
  if (q) params.append("q", q);
  return authFetch(`/folders/words?${params}`);
}

export async function movePersonalWord(wordId, folderId) {
  return authFetch(`/folders/words/${wordId}`, {
    method: "PATCH",
    body: JSON.stringify({ folder_id: folderId }),
  });
}

export async function deletePersonalWord(wordId) {
  return authFetch(`/folders/words/${wordId}`, { method: "DELETE" });
}

export async function savePersonalSession({
  folder_id = null,
  label = null,
  total_questions,
  correct_answers,
}) {
  return authFetch("/folders/sessions", {
    method: "POST",
    body: JSON.stringify({ folder_id, label, total_questions, correct_answers }),
  });
}

/** Ambil semua kata dari folder tercentang (termasuk subfolder) + kata tercentang. */
export async function pickPersonalWords({ folder_ids = [], word_ids = [] } = {}) {
  return authFetch("/folders/words/pick", {
    method: "POST",
    body: JSON.stringify({ folder_ids, word_ids }),
  });
}

export async function getPersonalSessions(limit = 10) {
  return authFetch(`/folders/sessions?limit=${limit}`);
}

// ---------- Aksi massal: kelompokkan / hapus banyak item ----------
export async function batchMoveItems({ folder_ids = [], word_ids = [], target_folder_id = null }) {
  return authFetch("/folders/batch/move", {
    method: "POST",
    body: JSON.stringify({ folder_ids, word_ids, target_folder_id }),
  });
}

export async function batchDeleteItems({ folder_ids = [], word_ids = [] }) {
  return authFetch("/folders/batch/delete", {
    method: "POST",
    body: JSON.stringify({ folder_ids, word_ids }),
  });
}

// ---------- Hapus banyak kosakata (panel admin) ----------
export async function batchDeleteWords(word_ids) {
  return authFetch("/words/admin/batch-delete", {
    method: "POST",
    body: JSON.stringify({ word_ids }),
  });
}

/** Unduh koleksi pribadi (folder aktif bila dipilih) sebagai CSV. */
export async function downloadPersonalCsv({ folder_id = null, include_children = true } = {}) {
  const params = new URLSearchParams();
  if (folder_id != null) params.append("folder_id", String(folder_id));
  params.append("include_children", include_children ? "true" : "false");

  const token = getToken();
  const response = await fetch(`${API_BASE_URL}/folders/export-csv?${params}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Gagal mengekspor (${response.status})`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const namaBerkas = /filename=([^;]+)/.exec(disposition)?.[1] || "koleksi-pribadi.csv";

  const url = URL.createObjectURL(blob);
  const tautan = document.createElement("a");
  tautan.href = url;
  tautan.download = namaBerkas.trim();
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  URL.revokeObjectURL(url);

  return { filename: namaBerkas.trim(), size: blob.size };
}

// ==========================================
// Kuis pra-login (publik, pengunjung yang belum mendaftar)
// ==========================================

export async function getPraKuis() {
  return authFetch("/quiz/pra-login");
}
