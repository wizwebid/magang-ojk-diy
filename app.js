// Portal Magang OJK DIY v4.0 — Full-Screen Live Camera HUD, Mini-Map Transparan, Multi-Foto Logbook, Pengajuan Edit, & Full CRUD Admin
const SUPABASE_URL = 'https://uizircibtifpzmjivjln.supabase.co';
const SUPABASE_KEY = 'sb_publishable_8r4u_eu63PCthJSmTvtguQ_8n8Igvtl';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const DEFAULT_UNITS = ['LMS', 'EPK', 'Perbankan', 'IKNB', 'Pasar Modal', 'Sekretariat & Humas', 'Umum'];
const CHEVRON_SVG = '<svg class="acc-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

const state = {
  session: null,
  profile: null,
  kantor: {
    nama_kantor: 'Kantor OJK Daerah Istimewa Yogyakarta',
    alamat: 'Jl. Ipda Tut Harsono No. 2, Muja Muju, Kec. Umbulharjo, Kota Yogyakarta 55165',
    latitude: -7.7830584,
    longitude: 110.3687544,
    radius_meter: 80,
    jam_masuk_batas: '08:00:00',
    jam_pulang_minimal: '16:30:00',
    wajib_lock_gps: true,
    izinkan_luar_kantor: true,
    wajib_approval_daftar: true,
    daftar_unit: DEFAULT_UNITS,
    kop_judul_absensi: 'DAFTAR KEHADIRAN PESERTA PKL OJK',
    kop_judul_logbook: 'LAPORAN KEGIATAN HARIAN PESERTA PKL OJK',
    kop_satuan_kerja: 'OJK Provinsi Jawa Tengah',
    kop_unit_kerja: 'OJK Daerah Istimewa Yogyakarta',
    kop_gedung: 'Kantor OJK Daerah Istimewa Yogyakarta',
    ttd_label: 'Mengetahui,',
    ttd_jabatan: 'Manajer',
    ttd_nama: 'Gilang Erlangga Rangkuti',
    ttd_kota: 'Yogyakarta',
    nama_sistem: 'Portal Magang OJK DIY',
    kop_logo_path: '',
    tampilkan_qr: true
  },
  absenMode: 'WFO',
  facingMode: 'user',
  nextAbsenAction: 'masuk',
  coords: null,
  jarakMeter: null,
  geoWatchId: null,
  miniMap: null,
  miniOfficeMarker: null,
  miniOfficeCircle: null,
  miniUserMarker: null,
  cameraStream: null,
  fallbackFile: null,
  myAbsensi: [],
  myLogbook: [],
  pengumuman: [],
  myTugas: [],
  allTugas: [],
  allProfiles: [],
  allAbsensi: [],
  allLogbook: [],
  auditLogs: [],
  reminderFlags: {},
  signedUrlCache: new Map(),
  deferredInstallPrompt: null
};

const $ = (id) => document.getElementById(id);

if (location.protocol === 'http:' || location.protocol === 'https:') {
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = './manifest.json';
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
}

const APP_BOOT_TS = Date.now();
function hideSplash() {
  const el = $('splash-loader');
  if (!el || el.classList.contains('fade-out')) return;
  const delay = Math.max(0, 850 - (Date.now() - APP_BOOT_TS));
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.classList.add('hidden'), 300);
  }, delay);
}

function setBusy(active, text = 'Memproses') {
  $('busy-text').textContent = text;
  $('busy-overlay').classList.toggle('hidden', !active);
}

let toastTimer = null;
function showToast(msg, type = 'info') {
  const container = $('toast-container');
  container.innerHTML = '';
  container.classList.add('has-toast');
  if (toastTimer) clearTimeout(toastTimer);

  const iconSvg = type === 'success'
    ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg>'
    : type === 'error'
      ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
      : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';

  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-err' : type === 'success' ? 'toast-ok' : ''}`;
  el.innerHTML = `<div class="toast-icon">${iconSvg}</div><div class="toast-msg">${escapeHtml(msg)}</div><button type="button" class="toast-ok-btn">Oke</button>`;

  const dismiss = () => {
    container.classList.remove('has-toast');
    container.innerHTML = '';
    if (toastTimer) clearTimeout(toastTimer);
  };
  el.querySelector('.toast-ok-btn').addEventListener('click', dismiss);
  container.onclick = (e) => { if (e.target === container) dismiss(); };
  container.appendChild(el);
  if (type !== 'error') toastTimer = setTimeout(dismiss, 3200);
}

function escapeHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function todayWIB() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function fmtTimeWIB(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace('.', ':');
}

function fmtDuration(startIso, endIso) {
  if (!startIso) return '0j 00m';
  const startMs = new Date(startIso).getTime();
  const endMs = endIso ? new Date(endIso).getTime() : Date.now();
  const mins = Math.max(0, Math.floor((endMs - startMs) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}j ${String(m).padStart(2, '0')}m`;
}

function isWeekendDate(isoDate) {
  if (!isoDate) return false;
  const dow = new Date(isoDate + 'T00:00:00').getDay();
  return dow === 0 || dow === 6;
}

function fmtDateTimeWIB(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
}

function initialsOf(name) {
  const parts = String(name || 'OJ').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'OJ';
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function badgeClass(status) {
  if (status === 'Tepat Waktu' || status === 'Disetujui') return 'badge-ok';
  if (status === 'Terlambat' || status === 'Menunggu' || status === 'Izin') return 'badge-warn';
  if (status === 'Revisi' || status === 'Sakit' || status === 'Ditolak') return 'badge-err';
  return 'badge-neutral';
}

function getLogbookPhotos(r) {
  const arr = Array.isArray(r.foto_bukti_urls) ? r.foto_bukti_urls.filter(Boolean) : [];
  if (!arr.length && r.foto_bukti_url) arr.push(r.foto_bukti_url);
  return arr;
}

function makeAccCard({ title, sub, badgeText, badgeType = 'badge-neutral', bodyHtml, open = false, checkGroup = '', checkId = '' }) {
  const cb = checkGroup && checkId
    ? `<input type="checkbox" class="batch-cb" data-batch-group="${escapeHtml(checkGroup)}" value="${escapeHtml(checkId)}" style="width:18px; height:18px; accent-color:var(--brand); flex-shrink:0;" />`
    : '';
  return `<details class="acc-card"${open ? ' open' : ''}>
    <summary>
      ${cb}
      <div class="acc-main"><div class="acc-title">${title}</div>${sub ? `<div class="acc-sub">${sub}</div>` : ''}</div>
      <div class="acc-right">${badgeText ? `<span class="badge ${badgeType}">${escapeHtml(badgeText)}</span>` : ''}${CHEVRON_SVG}</div>
    </summary>
    <div class="acc-body">${bodyHtml}</div>
  </details>`;
}

// ==================== FULL-SCREEN LIVE CAMERA HUD & MINI-MAP ====================
function initOrUpdateMiniMap() {
  if (!window.L || !$('fs-mini-map')) return;
  const oLat = Number(state.kantor.latitude);
  const oLng = Number(state.kantor.longitude);
  const rad = Number(state.kantor.radius_meter) || 80;
  const inRadius = state.jarakMeter != null && state.jarakMeter <= rad;

  if (!state.miniMap) {
    state.miniMap = window.L.map('fs-mini-map', {
      zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false
    }).setView([oLat, oLng], 16);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(state.miniMap);
  }

  if (state.miniOfficeMarker) state.miniMap.removeLayer(state.miniOfficeMarker);
  if (state.miniOfficeCircle) state.miniMap.removeLayer(state.miniOfficeCircle);

  state.miniOfficeMarker = window.L.circleMarker([oLat, oLng], {
    radius: 5, color: '#FFFFFF', weight: 1.5, fillColor: '#831B1B', fillOpacity: 1
  }).addTo(state.miniMap);

  state.miniOfficeCircle = window.L.circle([oLat, oLng], {
    radius: rad, color: inRadius ? '#10B981' : '#EF4444', weight: 1.5, fillOpacity: 0.2
  }).addTo(state.miniMap);

  if (state.coords) {
    if (state.miniUserMarker) state.miniMap.removeLayer(state.miniUserMarker);
    state.miniUserMarker = window.L.circleMarker([state.coords.latitude, state.coords.longitude], {
      radius: 5, color: '#FFFFFF', weight: 1.5, fillColor: '#3B82F6', fillOpacity: 1
    }).addTo(state.miniMap);
    const bounds = window.L.latLngBounds([[oLat, oLng], [state.coords.latitude, state.coords.longitude]]).pad(0.4);
    state.miniMap.fitBounds(bounds, { maxZoom: 17 });
  } else {
    state.miniMap.setView([oLat, oLng], 16);
  }
  setTimeout(() => state.miniMap?.invalidateSize(), 150);
}

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((t) => t.stop());
    state.cameraStream = null;
  }
}

async function startFsCamera() {
  stopCamera();
  $('fs-camera-fallback').classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia) {
    $('fs-camera-fallback').classList.remove('hidden');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: state.facingMode,
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    });
    state.cameraStream = stream;
    const videoEl = $('fs-camera-video');
    videoEl.srcObject = stream;
    videoEl.classList.toggle('mirrored', state.facingMode === 'user');
    const track = stream.getVideoTracks()[0];
    if (track?.getCapabilities && track?.applyConstraints) {
      try {
        const cap = track.getCapabilities();
        if (cap.zoom) {
          await track.applyConstraints({ advanced: [{ zoom: cap.zoom.min || 1 }] });
        }
      } catch { /* ignore unsupported zoom constraint */ }
    }
  } catch {
    $('fs-camera-fallback').classList.remove('hidden');
  }
}

function setFsMode(mode) {
  state.absenMode = mode;
  document.querySelectorAll('[data-fs-mode]').forEach((b) => b.classList.toggle('active', b.dataset.fsMode === mode));
  $('fs-lokasi-luar').classList.toggle('hidden', mode !== 'Luar Kantor');
  $('fs-wm-title').textContent = `OJK DIY · ${mode}`;
}

function getAttendanceTimingWarning(direction) {
  const nowHHMM = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  const maxIn = (state.kantor?.jam_masuk_batas || '08:00').slice(0, 5);
  const minOut = (state.kantor?.jam_pulang_minimal || '16:30').slice(0, 5);
  if (direction === 'masuk' && nowHHMM > maxIn) {
    return { type: 'terlambat', label: `Lewat jam masuk (${maxIn} WIB) · Wajib isi alasan singkat keterlambatan` };
  }
  if (direction === 'pulang' && nowHHMM < minOut) {
    return { type: 'pulang_awal', label: `Sebelum jam pulang (${minOut} WIB) · Wajib isi alasan singkat pulang lebih awal` };
  }
  return null;
}

function updateFsReasonPrompt() {
  const banner = $('fs-reason-banner');
  const inp = $('fs-catatan');
  if (!banner || !inp) return;
  const warn = getAttendanceTimingWarning(state.nextAbsenAction);
  if (warn) {
    banner.textContent = warn.label;
    banner.classList.remove('hidden');
    inp.placeholder = warn.type === 'terlambat'
      ? 'Wajib isi alasan singkat terlambat...'
      : 'Wajib isi alasan singkat pulang lebih awal...';
    inp.classList.add('fs-input-warn');
  } else {
    banner.classList.add('hidden');
    inp.placeholder = 'Keterangan singkat kehadiran (opsional)';
    inp.classList.remove('fs-input-warn');
  }
}

function openFullScreenCamera(mode = 'WFO') {
  const isApproved = state.profile?.status_pendaftaran === 'Disetujui' || state.profile?.role === 'admin' || state.profile?.role === 'mentor';
  if (!isApproved) return showToast('Akun Anda masih menunggu persetujuan Admin', 'error');
  setFsMode(mode);
  state.fallbackFile = null;
  $('camera-fullscreen-overlay').classList.remove('hidden');
  $('fs-wm-user').textContent = `${state.profile?.nama_lengkap || '-'} · Unit ${state.profile?.unit_kerja || '-'}`;
  updateSmartAttendanceButtons();
  updateFsReasonPrompt();
  startFsCamera();
  startLiveGPS();
  initOrUpdateMiniMap();
}

function closeFullScreenCamera() {
  stopCamera();
  $('camera-fullscreen-overlay').classList.add('hidden');
}

$('btn-close-fs-camera').addEventListener('click', closeFullScreenCamera);
$('btn-flip-camera').addEventListener('click', () => {
  state.facingMode = state.facingMode === 'user' ? 'environment' : 'user';
  startFsCamera();
});
$('btn-fs-open-riwayat').addEventListener('click', () => {
  closeFullScreenCamera();
  switchTab('absensi');
});
document.querySelectorAll('[data-fs-mode]').forEach((b) => b.addEventListener('click', () => setFsMode(b.dataset.fsMode)));

$('fallback-camera-input').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (f) {
    state.fallbackFile = f;
    showToast('Foto kamera alternatif siap. Geser atau ketuk tombol Absen di bawah', 'success');
  }
});

async function captureWatermarkedBlob() {
  const video = $('fs-camera-video');
  let source = null;
  let natW = 0, natH = 0;

  if (state.cameraStream && video.videoWidth > 0) {
    source = video;
    natW = video.videoWidth;
    natH = video.videoHeight;
  } else if (state.fallbackFile) {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(state.fallbackFile);
    });
    natW = source.naturalWidth;
    natH = source.naturalHeight;
  } else {
    throw new Error('Kamera belum siap. Izinkan kamera atau tekan Buka Kamera Perangkat');
  }

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(natW * scale);
  canvas.height = Math.round(natH * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  // Watermark transparan elegan di bawah foto
  const barH = Math.max(66, Math.round(canvas.height * 0.12));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
  ctx.fillRect(0, canvas.height - barH, canvas.width, barH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 15px Poppins, sans-serif';
  const nowStr = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  ctx.fillText(`OJK DIY · ${state.absenMode} · ${nowStr} WIB`, 16, canvas.height - barH + 24);
  ctx.font = '400 13px Poppins, sans-serif';
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(`${state.profile?.nama_lengkap || '-'} (Unit ${state.profile?.unit_kerja || '-'})`, 16, canvas.height - barH + 44);
  ctx.font = '400 11.5px monospace';
  const gpsStr = state.coords
    ? `${state.coords.latitude.toFixed(5)}, ${state.coords.longitude.toFixed(5)} · Jarak ${state.jarakMeter ?? '-'} m`
    : 'GPS tidak tersedia';
  ctx.fillText(`GPS: ${gpsStr}`, 16, canvas.height - 10);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal memproses swafoto'))), 'image/jpeg', 0.8);
  });
}

function initSwipeToAbsen() {
  const track = $('swipe-track');
  const thumb = $('swipe-thumb');
  const fill = $('swipe-fill');
  if (!track || !thumb) return;
  let dragging = false, startX = 0, currentX = 0, maxDist = 0;

  const resetThumb = () => {
    thumb.style.transform = 'translateX(0px)';
    fill.style.width = '0px';
    currentX = 0;
  };

  track.addEventListener('pointerdown', (e) => {
    if (state.nextAbsenAction === 'done') return;
    dragging = true;
    startX = e.clientX;
    maxDist = Math.max(1, track.clientWidth - thumb.clientWidth - 10);
    track.setPointerCapture(e.pointerId);
  });

  track.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    currentX = Math.max(0, Math.min(maxDist, e.clientX - startX));
    thumb.style.transform = `translateX(${currentX}px)`;
    fill.style.width = `${currentX + 26}px`;
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (currentX >= maxDist * 0.68) {
      resetThumb();
      submitCameraAttendance(state.nextAbsenAction);
    } else {
      resetThumb();
    }
  };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
}

$('btn-fs-tap-submit').addEventListener('click', () => {
  if (state.nextAbsenAction !== 'done') submitCameraAttendance(state.nextAbsenAction);
});

// ==================== PASSWORD, STORAGE & AUDIT ====================
function evaluatePassword(pw) {
  let score = 0; const missing = [];
  if (pw.length >= 8) score++; else missing.push('min. 8 karakter');
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++; else missing.push('huruf besar & kecil');
  if (/\d/.test(pw)) score++; else missing.push('angka');
  if (/[^A-Za-z0-9]/.test(pw)) score++; else missing.push('simbol');
  return { score, valid: score === 4, missing };
}

function bindStrengthMeter(inputId, meterId, labelId) {
  const input = $(inputId), meter = $(meterId), label = $(labelId);
  if (!input || !meter || !label) return;
  input.addEventListener('input', () => {
    const { score, valid, missing } = evaluatePassword(input.value);
    meter.querySelectorAll('.strength-bar').forEach((b, i) => { b.className = 'strength-bar' + (i < score ? ` lvl-${score}` : ''); });
    label.textContent = !input.value ? 'Kombinasi huruf besar, kecil, angka, dan simbol' : valid ? 'Password kuat' : `Tambahkan: ${missing.join(', ')}`;
  });
}

async function logAudit(aksi, target = '', detail = {}) {
  if (!state.session?.user) return;
  try { await sb.from('audit_logs').insert({ actor_id: state.session.user.id, actor_email: state.session.user.email || '', aksi, target, detail }); } catch {}
}

async function compressImage(fileOrBlob, maxDim = 1080, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const r = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * r);
          height = Math.round(height * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal kompresi gambar'))), 'image/jpeg', quality);
      };
      img.onerror = () => reject(new Error('Gambar tidak valid'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(fileOrBlob);
  });
}

async function uploadPrivateMedia(fileOrBlob, prefix, origName = '') {
  if (fileOrBlob.size > 5 * 1024 * 1024) throw new Error('Ukuran file melebihi 5 MB');
  const mime = fileOrBlob.type || 'image/jpeg';
  const isImg = mime.startsWith('image/');
  const body = isImg && mime !== 'image/png' ? await compressImage(fileOrBlob) : fileOrBlob;
  const ext = isImg ? (mime === 'image/png' ? 'png' : 'jpg') : (origName.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${state.session.user.id}/${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}.${ext}`;
  const { error } = await sb.storage.from('internship-media').upload(path, body, {
    contentType: isImg ? (mime === 'image/png' ? 'image/png' : 'image/jpeg') : mime,
    upsert: true
  });
  if (error) throw error;
  return path;
}

async function getSignedUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('./')) return pathOrUrl;
  const cached = state.signedUrlCache.get(pathOrUrl);
  if (cached && cached.exp > Date.now()) return cached.url;
  const { data, error } = await sb.storage.from('internship-media').createSignedUrl(pathOrUrl, 3600);
  if (error || !data?.signedUrl) return '';
  state.signedUrlCache.set(pathOrUrl, { url: data.signedUrl, exp: Date.now() + 3400 * 1000 });
  return data.signedUrl;
}

// ==================== CLOCK, GPS & SMART LOCK ====================
function getGreetingWIB(date = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', hour12: false, timeZone: 'Asia/Jakarta'
  }).format(date));
  if (hour >= 4 && hour < 11) return 'Selamat Pagi,';
  if (hour >= 11 && hour < 15) return 'Selamat Siang,';
  if (hour >= 15 && hour < 18) return 'Selamat Sore,';
  return 'Selamat Malam,';
}

function startClock() {
  const tick = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Jakarta' }).replace(/\./g, ':');
    const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
    if ($('home-greeting-prefix')) $('home-greeting-prefix').textContent = getGreetingWIB(now);
    if ($('live-clock')) $('live-clock').textContent = timeStr;
    if ($('today-date-label')) $('today-date-label').textContent = dateStr;
    if ($('fs-wm-time')) $('fs-wm-time').textContent = `${timeStr} WIB · ${now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })}`;

    // Hitung durasi kerja live jika sudah absen masuk hari ini
    const row = state.myAbsensi.find((a) => a.tanggal === todayWIB());
    if (row?.jam_masuk && $('shift-duration-val')) {
      $('shift-duration-val').textContent = fmtDuration(row.jam_masuk, row.jam_pulang);
    }

    checkScheduleReminders(now);
  };
  tick();
  setInterval(tick, 1000);
}

function sendBrowserNotif(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: './logo-app.png', tag });
  } catch { /* ignore */ }
}

function checkScheduleReminders(now = new Date()) {
  if (!state.session || !state.profile) return;
  if (state.profile.role !== 'peserta') return;
  const today = todayWIB();
  if (isWeekendDate(today)) return;
  const hm = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(now);
  const absToday = state.myAbsensi.find((a) => a.tanggal === today);
  const hasLogToday = state.myLogbook.some((l) => l.tanggal === today);

  if (hm >= '08:00' && hm <= '09:30' && !absToday && !state.reminderFlags[`in-${today}`]) {
    state.reminderFlags[`in-${today}`] = true;
    sendBrowserNotif('Pengingat Absen Masuk · iTrack', 'Waktunya presensi masuk pagi di Kantor OJK DIY.', `in-${today}`);
  }
  if (hm >= '16:00' && hm <= '18:00' && absToday?.jam_masuk && !hasLogToday && !state.reminderFlags[`log-${today}`]) {
    state.reminderFlags[`log-${today}`] = true;
    sendBrowserNotif('Pengingat Logbook · iTrack', 'Anda belum mengisi logbook kegiatan hari ini.', `log-${today}`);
  }
  if (hm >= '16:45' && hm <= '18:30' && absToday?.jam_masuk && !absToday?.jam_pulang && !state.reminderFlags[`out-${today}`]) {
    state.reminderFlags[`out-${today}`] = true;
    sendBrowserNotif('Pengingat Absen Pulang · iTrack', 'Jangan lupa melakukan presensi pulang sebelum meninggalkan kantor.', `out-${today}`);
  }
}

$('btn-enable-notif')?.addEventListener('click', async () => {
  if (!('Notification' in window)) return showToast('Browser ini belum mendukung notifikasi pengingat', 'error');
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    $('btn-enable-notif').textContent = 'Pengingat aktif';
    sendBrowserNotif('Pengingat iTrack Aktif', 'Anda akan menerima pengingat absen & tugas mentor.', 'itrack-welcome');
    showToast('Pengingat browser diaktifkan', 'success');
  } else {
    showToast('Izin notifikasi ditolak di pengaturan browser', 'error');
  }
});

function applyGpsPosition(pos) {
  const { latitude, longitude } = pos.coords;
  state.coords = { latitude, longitude };
  const rad = Number(state.kantor.radius_meter) || 80;
  const dist = haversineMeters(latitude, longitude, Number(state.kantor.latitude), Number(state.kantor.longitude));
  state.jarakMeter = dist;
  const inRadius = dist <= rad;

  $('hero-gps-label').textContent = inRadius ? `Dalam radius (${dist} m)` : `Luar radius (${dist} m)`;
  $('hero-gps-dot').className = `gps-live-dot ${inRadius ? '' : 'warn'}`;
  $('fs-gps-badge').textContent = inRadius ? `${dist} m · Dalam radius ${rad} m` : `${dist} m · Di luar radius ${rad} m`;
  $('fs-gps-dot').className = `gps-live-dot ${inRadius ? '' : 'warn'}`;
  $('fs-wm-coords').textContent = `${latitude.toFixed(5)}, ${longitude.toFixed(5)} (${dist} m)`;
  initOrUpdateMiniMap();
}

function startLiveGPS() {
  if (!navigator.geolocation) return;
  if (state.geoWatchId != null) navigator.geolocation.clearWatch(state.geoWatchId);
  state.geoWatchId = navigator.geolocation.watchPosition(
    applyGpsPosition,
    (err) => {
      $('hero-gps-label').textContent = 'GPS belum aktif';
      $('fs-gps-badge').textContent = `GPS error: ${err.message}`;
      $('hero-gps-dot').className = 'gps-live-dot warn';
      $('fs-gps-dot').className = 'gps-live-dot warn';
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
  );
}

function updateSmartAttendanceButtons() {
  const today = todayWIB();
  const row = state.myAbsensi.find((a) => a.tanggal === today);
  const track = $('swipe-track'), thumb = $('swipe-thumb'), label = $('swipe-label');
  const heroCta = $('hero-cta-btn'), shiftIn = $('shift-in-time'), shiftOut = $('shift-out-time'), shiftDur = $('shift-duration-val'), btnIzin = $('btn-submit-izin');

  if (!row) {
    state.nextAbsenAction = 'masuk';
    track.className = 'swipe-track';
    thumb.classList.remove('hidden');
    label.textContent = 'Geser untuk Absen Masuk';
    heroCta.textContent = isWeekendDate(today) ? 'Buka kamera · Absen lembur' : 'Buka kamera · Absen masuk';
    if (shiftIn) shiftIn.textContent = '--:--';
    if (shiftOut) shiftOut.textContent = '--:--';
    if (shiftDur) shiftDur.textContent = '0j 00m';
    if (btnIzin) btnIzin.disabled = false;
    return;
  }

  if (row.mode_absensi === 'Izin' || row.mode_absensi === 'Sakit') {
    state.nextAbsenAction = 'done';
    track.className = 'swipe-track mode-done';
    thumb.classList.add('hidden');
    label.textContent = `${row.mode_absensi} tercatat (${row.status_approval})`;
    heroCta.textContent = `${row.mode_absensi} tercatat`;
    if (shiftIn) shiftIn.textContent = row.mode_absensi;
    if (shiftOut) shiftOut.textContent = '-';
    if (shiftDur) shiftDur.textContent = '-';
    if (btnIzin) btnIzin.disabled = true;
    return;
  }

  if (row.jam_masuk && !row.jam_pulang) {
    state.nextAbsenAction = 'pulang';
    track.className = 'swipe-track mode-pulang';
    thumb.classList.remove('hidden');
    label.textContent = 'Geser untuk Absen Pulang';
    heroCta.textContent = `Buka kamera · Absen pulang`;
    if (shiftIn) shiftIn.textContent = fmtTimeWIB(row.jam_masuk);
    if (shiftOut) shiftOut.textContent = '--:--';
    if (shiftDur) shiftDur.textContent = fmtDuration(row.jam_masuk, null);
    if (btnIzin) btnIzin.disabled = true;
    return;
  }

  state.nextAbsenAction = 'done';
  track.className = 'swipe-track mode-done';
  thumb.classList.add('hidden');
  label.textContent = `Selesai · ${fmtTimeWIB(row.jam_masuk)} - ${fmtTimeWIB(row.jam_pulang)}`;
  heroCta.textContent = `Presensi selesai (${fmtDuration(row.jam_masuk, row.jam_pulang)})`;
  if (shiftIn) shiftIn.textContent = fmtTimeWIB(row.jam_masuk);
  if (shiftOut) shiftOut.textContent = fmtTimeWIB(row.jam_pulang);
  if (shiftDur) shiftDur.textContent = fmtDuration(row.jam_masuk, row.jam_pulang);
  if (btnIzin) btnIzin.disabled = true;
}

async function submitCameraAttendance(direction) {
  const today = todayWIB();
  const existing = state.myAbsensi.find((a) => a.tanggal === today);
  const mode = state.absenMode;

  if (direction === 'masuk' && existing?.jam_masuk) return showToast('Anda sudah absen masuk hari ini', 'error');
  if (direction === 'pulang' && (!existing?.jam_masuk || existing?.jam_pulang)) return showToast('Absen pulang belum tersedia', 'error');

  // JEDA ANTI-SALAH-PENCET 1 JAM (60 MENIT) SETELAH ABSEN MASUK
  if (direction === 'pulang' && existing?.jam_masuk) {
    const diffMins = Math.floor((Date.now() - new Date(existing.jam_masuk).getTime()) / 60000);
    if (diffMins < 60) {
      const sisa = Math.max(1, 60 - diffMins);
      return showToast(`Absen pulang baru dapat dilakukan 1 jam setelah absen masuk (sisa ${sisa} menit)`, 'error');
    }
  }

  if (!state.coords) return showToast('GPS belum terkunci. Pastikan izin lokasi aktif', 'error');
  if (mode === 'WFO' && state.kantor.wajib_lock_gps && state.jarakMeter > Number(state.kantor.radius_meter)) {
    return showToast(`Jarak ${state.jarakMeter} m melebihi radius ${state.kantor.radius_meter} m. Pindah ke tab Luar kantor jika dinas luar`, 'error');
  }
  if (mode === 'Luar Kantor' && !state.kantor.izinkan_luar_kantor) return showToast('Mode Luar kantor dinonaktifkan Admin', 'error');
  const lokasiLuar = $('fs-lokasi-luar').value.trim();
  if (mode === 'Luar Kantor' && !lokasiLuar) return showToast('Isi lokasi & keperluan dinas luar terlebih dahulu', 'error');

  // WAJIB ALASAN SINGKAT BILA TERLAMBAT ATAU PULANG LEBIH AWAL
  const timingWarn = getAttendanceTimingWarning(direction);
  const rawCatatan = $('fs-catatan').value.trim();
  if (timingWarn && !rawCatatan) {
    return showToast(
      timingWarn.type === 'terlambat'
        ? 'Anda tercatat terlambat. Isi alasan singkat keterlambatan terlebih dahulu'
        : 'Anda pulang lebih awal. Isi alasan singkat pulang lebih awal terlebih dahulu',
      'error'
    );
  }

  // PENGINGAT PINTAR SEBELUM PULANG BILA LOGBOOK HARI INI BELUM DIISI
  if (direction === 'pulang' && !state.myLogbook.some((l) => l.tanggal === today)) {
    const lanjutPulang = await showConfirmSheet(
      'Logbook belum diisi',
      'Logbook kegiatan hari ini belum diisi. Tetap lanjut mencatat absen pulang sekarang?',
      'Lanjut pulang'
    );
    if (!lanjutPulang) {
      closeFullScreenCamera();
      switchTab('logbook');
      return;
    }
  }

  setBusy(true, direction === 'masuk' ? 'Mencatat Absen Masuk' : 'Mencatat Absen Pulang');
  try {
    const blob = await captureWatermarkedBlob();
    const fotoPath = await uploadPrivateMedia(blob, `absen-${direction}`);
    const nowIso = new Date().toISOString();

    if (direction === 'masuk') {
      const finalCatatan = timingWarn ? `[Terlambat] ${rawCatatan}` : rawCatatan;
      const { error } = await sb.from('absensi').upsert({
        user_id: state.session.user.id,
        tanggal: today,
        mode_absensi: mode,
        lokasi_luar_kantor: mode === 'Luar Kantor' ? lokasiLuar : '',
        jam_masuk: nowIso,
        lat_masuk: state.coords.latitude,
        lng_masuk: state.coords.longitude,
        jarak_masuk_meter: state.jarakMeter,
        foto_masuk_url: fotoPath,
        catatan: finalCatatan
      }, { onConflict: 'user_id,tanggal' });
      if (error) throw error;
      await logAudit('ABSEN_MASUK', `${mode} (${state.jarakMeter} m)`);
      showToast(mode === 'Luar Kantor' ? 'Absen masuk Luar kantor tercatat (menunggu approval)' : 'Absen masuk WFO berhasil', 'success');
    } else {
      const pulangNote = timingWarn ? `[Pulang Awal] ${rawCatatan}` : rawCatatan;
      const mergedCatatan = [existing.catatan, pulangNote].filter(Boolean).join(' · ');
      const { error } = await sb.from('absensi').update({
        jam_pulang: nowIso,
        lat_pulang: state.coords.latitude,
        lng_pulang: state.coords.longitude,
        jarak_pulang_meter: state.jarakMeter,
        foto_pulang_url: fotoPath,
        catatan: mergedCatatan || existing.catatan || ''
      }).eq('id', existing.id);
      if (error) throw error;
      await logAudit('ABSEN_PULANG', `${mode} (${state.jarakMeter} m)`);
      showToast('Absen pulang berhasil dicatat', 'success');
    }

    $('fs-catatan').value = '';
    $('fs-lokasi-luar').value = '';
    state.fallbackFile = null;
    closeFullScreenCamera();
    await loadAllData();
  } catch (err) {
    showToast(err.message || 'Gagal mencatat presensi', 'error');
  } finally {
    setBusy(false);
  }
}

$('absensi-jenis-izin')?.addEventListener('change', (e) => {
  const wrap = $('wrap-jam-izin');
  if (wrap) wrap.classList.toggle('hidden', e.target.value !== 'Izin Setengah Hari');
});

$('btn-submit-izin').addEventListener('click', async () => {
  const jenis = $('absensi-jenis-izin').value;
  const cat = $('absensi-catatan-izin').value.trim();
  const sf = $('absensi-surat-input').files[0];
  const startStr = $('absensi-izin-mulai')?.value || todayWIB();
  const endStr = $('absensi-izin-selesai')?.value || startStr;
  if (endStr < startStr) return showToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai', 'error');
  if (!cat) return showToast('Isi alasan izin atau sakit terlebih dahulu', 'error');
  if (!sf) return showToast('Wajib melampirkan surat izin atau surat dokter (PDF/gambar)', 'error');

  const dates = [];
  const cur = new Date(startStr + 'T00:00:00');
  const end = new Date(endStr + 'T00:00:00');
  while (cur <= end && dates.length < 31) {
    dates.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`);
    cur.setDate(cur.getDate() + 1);
  }
  if (!dates.length) return showToast('Rentang tanggal tidak valid', 'error');

  setBusy(true, `Mengirim pengajuan ${jenis} (${dates.length} hari)`);
  try {
    const suratPath = await uploadPrivateMedia(sf, 'surat-izin', sf.name);
    const jm = $('absensi-jam-masuk-izin')?.value;
    const jp = $('absensi-jam-pulang-izin')?.value;
    const payloads = dates.map((tgl) => {
      const row = {
        user_id: state.session.user.id, tanggal: tgl, mode_absensi: jenis,
        status_masuk: jenis, catatan: cat, bukti_izin_path: suratPath, status_approval: 'Menunggu'
      };
      if (jenis === 'Izin Setengah Hari') {
        if (jm) row.jam_masuk = `${tgl}T${jm}:00+07:00`;
        if (jp) row.jam_pulang = `${tgl}T${jp}:00+07:00`;
      }
      return row;
    });
    const { error } = await sb.from('absensi').upsert(payloads, { onConflict: 'user_id,tanggal' });
    if (error) throw error;
    await logAudit('AJUKAN_IZIN', `${startStr} s.d. ${endStr}`, { jenis, hari: dates.length });
    $('absensi-catatan-izin').value = '';
    $('absensi-surat-input').value = '';
    if ($('absensi-jam-masuk-izin')) $('absensi-jam-masuk-izin').value = '';
    if ($('absensi-jam-pulang-izin')) $('absensi-jam-pulang-izin').value = '';
    showToast(`Pengajuan ${jenis} (${dates.length} hari) terkirim ke Admin`, 'success');
    await loadAllData();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setBusy(false);
  }
});

// ==================== MULTI-FOTO LOGBOOK & PENGAJUAN EDIT (v10.0: 5x/HARI + KOMPRESI HD + HAPUS SATUAN) ====================
function renderLogbookPhotoPreview() {
  const files = state.logbookPendingFiles || [];
  $('logbook-photo-preview').innerHTML = files
    .map((f, idx) => `<div class="photo-thumb-wrap"><img src="${URL.createObjectURL(f)}" class="photo-thumb" alt="Pratinjau" /><button type="button" class="photo-remove-btn" data-remove-photo="${idx}" aria-label="Hapus foto">×</button></div>`)
    .join('');
  $('logbook-photo-preview').querySelectorAll('[data-remove-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logbookPendingFiles.splice(Number(btn.dataset.removePhoto), 1);
      renderLogbookPhotoPreview();
    });
  });
}

$('logbook-foto').addEventListener('change', (e) => {
  const picked = Array.from(e.target.files || []);
  state.logbookPendingFiles = [...(state.logbookPendingFiles || []), ...picked].slice(0, 4);
  renderLogbookPhotoPreview();
});

$('logbook-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = $('logbook-edit-id').value;
  const tglLog = $('logbook-tanggal').value;
  if (!editId) {
    const todayCount = (state.myLogbook || []).filter((l) => l.tanggal === tglLog).length;
    if (todayCount >= 5) {
      return showToast('Batas maksimal 5 logbook per hari telah tercapai (maks 20 foto/hari)', 'error');
    }
  }
  setBusy(true, 'Mengompresi & menyimpan logbook');
  try {
    const files = (state.logbookPendingFiles && state.logbookPendingFiles.length)
      ? state.logbookPendingFiles.slice(0, 4)
      : Array.from($('logbook-foto').files || []).slice(0, 4);
    const uploadedPaths = [];
    for (const f of files) {
      const hdFile = await compressImageHD(f, 1600, 0.86);
      uploadedPaths.push(await uploadPrivateMedia(hdFile, 'logbook', hdFile.name));
    }
    state.logbookPendingFiles = [];

    const payload = {
      user_id: state.session.user.id,
      tanggal: $('logbook-tanggal').value,
      unit_kerja: $('logbook-unit').value,
      judul: $('logbook-judul').value.trim(),
      deskripsi: $('logbook-deskripsi').value.trim(),
      status_persetujuan: 'Menunggu',
      pengajuan_edit_status: 'Tidak Ada',
      alasan_pengajuan_edit: '',
      updated_at: new Date().toISOString()
    };

    if (uploadedPaths.length) {
      payload.foto_bukti_url = uploadedPaths[0];
      payload.foto_bukti_urls = uploadedPaths;
    }

    if (editId) {
      const { error } = await sb.from('logbook').update(payload).eq('id', editId);
      if (error) throw error;
      showToast('Logbook diperbarui', 'success');
    } else {
      const { error } = await sb.from('logbook').insert(payload);
      if (error) throw error;
      showToast('Logbook tersimpan dan masuk antrean persetujuan', 'success');
    }
    resetLogbookForm();
    await loadAllData();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setBusy(false);
  }
});

function resetLogbookForm() {
  $('logbook-form').reset();
  $('logbook-edit-id').value = '';
  $('logbook-photo-preview').innerHTML = '';
  $('logbook-tanggal').value = todayWIB();
  $('logbook-unit').value = state.profile?.unit_kerja || 'LMS';
  $('logbook-form-title').textContent = 'Tulis kegiatan harian';
  $('btn-cancel-edit-logbook').classList.add('hidden');
}
$('btn-cancel-edit-logbook').addEventListener('click', resetLogbookForm);
$('logbook-filter-status').addEventListener('change', renderMyLogbook);

function openEditLogbook(id) {
  const item = state.myLogbook.find((x) => x.id === id);
  if (!item) return;
  $('logbook-edit-id').value = item.id;
  $('logbook-tanggal').value = item.tanggal;
  $('logbook-unit').value = item.unit_kerja;
  $('logbook-judul').value = item.judul;
  $('logbook-deskripsi').value = item.deskripsi;
  $('logbook-form-title').textContent = 'Edit kegiatan';
  $('btn-cancel-edit-logbook').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function requestEditLogbook(id) {
  const alasan = prompt('Tuliskan alasan pengajuan edit laporan ini:');
  if (!alasan || !alasan.trim()) return;
  setBusy(true, 'Mengirim pengajuan edit');
  const { error } = await sb.from('logbook').update({
    pengajuan_edit_status: 'Menunggu',
    alasan_pengajuan_edit: alasan.trim()
  }).eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('PENGAJUAN_EDIT_LOGBOOK', id, { alasan: alasan.trim() });
  showToast('Pengajuan edit terkirim ke Admin/Mentor', 'success');
  await loadAllData();
}

async function deleteLogbook(id) {
  if (!(await showConfirmSheet('Hapus logbook?', 'Catatan logbook ini akan dihapus permanen.', 'Ya, Hapus'))) return;
  setBusy(true, 'Menghapus logbook');
  const { error } = await sb.from('logbook').delete().eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  showToast('Logbook dihapus', 'success');
  await loadAllData();
}

// ==================== GLOBAL EVENTS & NAVIGATION ====================
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeFullScreenCamera();
    document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => m.classList.add('hidden'));
  }
});

document.addEventListener('click', async (e) => {
  const tp = e.target.closest('[data-toggle-pass]');
  if (tp) {
    const inp = $(tp.dataset.togglePass);
    if (inp) { const s = inp.type === 'password'; inp.type = s ? 'text' : 'password'; tp.textContent = s ? 'Tutup' : 'Lihat'; }
    return;
  }
  const cm = e.target.closest('[data-close-modal]');
  if (cm) { $(cm.dataset.closeModal)?.classList.add('hidden'); return; }
  if (e.target.classList.contains('modal-backdrop')) { e.target.classList.add('hidden'); return; }

  const camBtn = e.target.closest('[data-open-camera]');
  if (camBtn) { openFullScreenCamera(camBtn.dataset.openCamera || 'WFO'); return; }

  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) { switchTab(tabBtn.dataset.tab); return; }

  const act = e.target.closest('[data-action]');
  if (!act) return;
  const { action, id, path, status } = act.dataset;

  if (action === 'preview-media') {
    setBusy(true, 'Membuka lampiran privat');
    const url = await getSignedUrl(path);
    setBusy(false);
    if (!url) return showToast('Gagal memuat lampiran', 'error');
    if (/\.(pdf|docx?|xlsx?)$/i.test(path)) window.open(url, '_blank', 'noopener,noreferrer');
    else { $('modal-image-src').src = url; $('image-modal').classList.remove('hidden'); }
  } else if (action === 'edit-logbook') openEditLogbook(id);
  else if (action === 'request-edit-logbook') await requestEditLogbook(id);
  else if (action === 'delete-logbook') await deleteLogbook(id);
  else if (action === 'review-logbook') await reviewLogbook(id, status);
  else if (action === 'approve-edit-req') await handleEditRequest(id, status);
  else if (action === 'approve-daftar') await approvePendaftaran(id, status);
  else if (action === 'approve-absen') await approveAbsensi(id, status);
  else if (action === 'delete-absen') await deleteAbsensiAdmin(id);
  else if (action === 'toggle-aktif') await toggleUserAktif(id);
  else if (action === 'save-ploting') await savePlotingMagang(id);
  else if (action === 'delete-peserta') await deletePeserta(id);
  else if (action === 'delete-pengumuman') await deletePengumuman(id);
  else if (action === 'mark-tugas-read') await markTugasRead(id);
  else if (action === 'delete-tugas') await deleteTugas(id);
});

function withMorph(fn) {
  if (typeof document.startViewTransition === 'function') {
    document.startViewTransition(fn);
  } else {
    fn();
  }
}

function switchTab(tabName) {
  const isApproved = state.profile?.status_pendaftaran === 'Disetujui' || state.profile?.role === 'admin' || state.profile?.role === 'mentor';
  if (!isApproved && tabName !== 'profil') {
    withMorph(() => {
      ['beranda', 'absensi', 'logbook', 'laporan', 'admin', 'profil'].forEach((t) => $(`tab-${t}`)?.classList.add('hidden'));
      $('pending-approval-view').classList.remove('hidden');
    });
    return;
  }
  withMorph(() => {
    $('pending-approval-view').classList.add('hidden');
    ['beranda', 'absensi', 'logbook', 'laporan', 'admin', 'profil'].forEach((t) => $(`tab-${t}`)?.classList.toggle('hidden', t !== tabName));
    document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  });
  if (tabName === 'laporan') renderLaporanPreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.adminTab;
    document.querySelectorAll('[data-admin-tab]').forEach((b) => b.classList.toggle('active', b === btn));
    ['pendaftaran', 'izin', 'logbook', 'peserta', 'kantor', 'kop', 'pengumuman', 'audit'].forEach((p) => {
      $(`admin-panel-${p}`).classList.toggle('hidden', p !== t);
    });
  });
});

$('btn-open-notif').addEventListener('click', () => {
  openNotifCenterModal();
});

// ==================== AUTH & PROFIL ====================
function showAuthPanel(which) {
  $('auth-login-panel').classList.toggle('hidden', which !== 'login');
  $('auth-register-panel').classList.toggle('hidden', which !== 'register');
  $('auth-otp-panel')?.classList.toggle('hidden', which !== 'otp');
  $('auth-forgot-panel').classList.toggle('hidden', which !== 'forgot');
}
$('btn-go-register').addEventListener('click', () => showAuthPanel('register'));
$('btn-go-login').addEventListener('click', () => showAuthPanel('login'));
$('btn-show-otp')?.addEventListener('click', () => {
  const em = $('login-email').value.trim();
  if (em && $('otp-email')) $('otp-email').value = em;
  showAuthPanel('otp');
});
$('btn-otp-back')?.addEventListener('click', () => showAuthPanel('login'));
$('btn-show-forgot').addEventListener('click', () => {
  $('forgot-otp-form')?.classList.add('hidden');
  showAuthPanel('forgot');
});
$('btn-back-login').addEventListener('click', () => showAuthPanel('login'));
bindStrengthMeter('reg-password', 'reg-strength', 'reg-strength-label');
bindStrengthMeter('new-password-input', 'chg-strength', 'chg-strength-label');

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setBusy(true, 'Memverifikasi akun');
  try {
    const { error } = await sb.auth.signInWithPassword({ email: $('login-email').value.trim(), password: $('login-password').value });
    if (error) {
      if (/email not confirmed/i.test(error.message || '')) {
        if ($('otp-email')) $('otp-email').value = $('login-email').value.trim();
        showAuthPanel('otp');
        throw new Error('Email belum diverifikasi. Masukkan kode OTP 8 digit dari Gmail Anda.');
      }
      throw error;
    }
    showToast('Berhasil masuk ke iTrack OJK DIY', 'success');
  } catch (err) { showToast(err.message || 'Email atau password salah', 'error'); }
  finally { setBusy(false); }
});

$('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('reg-password').value, check = evaluatePassword(pw);
  if (!check.valid) return showToast(`Password lemah: ${check.missing.join(', ')}`, 'error');
  const email = $('reg-email').value.trim();
  setBusy(true, 'Mendaftarkan peserta');
  try {
    const { data, error } = await sb.auth.signUp({
      email, password: pw,
      options: {
        emailRedirectTo: window.location.origin + window.location.pathname,
        data: {
          nama_lengkap: $('reg-nama').value.trim(), nim_nis: $('reg-nim').value.trim(), no_hp: $('reg-hp').value.trim(),
          asal_instansi: $('reg-instansi').value.trim(), jurusan: $('reg-jurusan').value.trim(),
          unit_kerja: $('reg-unit').value, tanggal_mulai: $('reg-mulai').value || ''
        }
      }
    });
    if (error) throw error;
    $('register-form').reset();
    if (data?.user && !data.session) {
      if ($('otp-email')) $('otp-email').value = email;
      if ($('otp-code')) $('otp-code').value = '';
      showAuthPanel('otp');
      showToast('Kode OTP 8 digit telah dikirim ke Gmail Anda. Masukkan kode di bawah untuk verifikasi.', 'success');
    } else {
      showToast('Akun berhasil dibuat', 'success');
      showAuthPanel('login');
    }
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('otp-verify-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('otp-email').value.trim();
  const token = $('otp-code').value.replace(/\D/g, '').trim();
  if (!email || token.length !== 8) return showToast('Masukkan email dan 8 digit kode OTP', 'error');
  setBusy(true, 'Memverifikasi kode OTP');
  try {
    const { error } = await sb.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) throw error;
    $('otp-code').value = '';
    showToast('Email berhasil diverifikasi! Akun Anda kini aktif.', 'success');
    showAuthPanel('login');
  } catch (err) { showToast(err.message || 'Kode OTP tidak valid atau kedaluwarsa', 'error'); }
  finally { setBusy(false); }
});

$('btn-otp-resend')?.addEventListener('click', async () => {
  const email = $('otp-email').value.trim();
  if (!email) return showToast('Isi alamat email Gmail terlebih dahulu', 'error');
  setBusy(true, 'Mengirim ulang kode OTP');
  try {
    const { error } = await sb.auth.resend({ type: 'signup', email });
    if (error) throw error;
    showToast('Kode OTP baru telah dikirim ke Gmail Anda', 'success');
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('forgot-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('forgot-email').value.trim();
  if (!email) return showToast('Masukkan email Gmail terdaftar', 'error');
  setBusy(true, 'Mengirim kode OTP reset');
  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
    if (error) throw error;
    $('forgot-otp-form')?.classList.remove('hidden');
    showToast('Kode OTP 8 digit telah dikirim ke Gmail Anda. Masukkan kode di bawah.', 'success');
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('forgot-otp-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('forgot-email').value.trim();
  const token = $('forgot-otp-code').value.replace(/\D/g, '').trim();
  const pw = $('forgot-new-password').value;
  const check = evaluatePassword(pw);
  if (!email || token.length !== 8) return showToast('Masukkan 8 digit kode OTP dari Gmail', 'error');
  if (!check.valid) return showToast(`Password lemah: ${check.missing.join(', ')}`, 'error');
  setBusy(true, 'Memverifikasi OTP & menyimpan sandi');
  try {
    const { error: vErr } = await sb.auth.verifyOtp({ email, token, type: 'recovery' });
    if (vErr) throw vErr;
    const { error: uErr } = await sb.auth.updateUser({ password: pw });
    if (uErr) throw uErr;
    await logAudit('RESET_PASSWORD_OTP', email);
    $('forgot-otp-form').reset();
    $('forgot-otp-form').classList.add('hidden');
    showToast('Password baru berhasil disimpan!', 'success');
    showAuthPanel('login');
  } catch (err) { showToast(err.message || 'Kode OTP tidak valid atau kedaluwarsa', 'error'); }
  finally { setBusy(false); }
});

$('recovery-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('recovery-password').value, check = evaluatePassword(pw);
  if (!check.valid) return showToast(`Password lemah: ${check.missing.join(', ')}`, 'error');
  setBusy(true, 'Menyimpan password baru');
  try {
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) throw error;
    await logAudit('RESET_PASSWORD', state.session?.user?.email || '');
    $('recovery-modal').classList.add('hidden');
    showToast('Password baru tersimpan', 'success');
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('btn-logout').addEventListener('click', async () => {
  closeFullScreenCamera();
  if (state.geoWatchId != null) navigator.geolocation?.clearWatch(state.geoWatchId);
  await logAudit('LOGOUT', state.profile?.email || '');
  await sb.auth.signOut();
  state.session = null; state.profile = null;
  $('app-view').classList.add('hidden'); $('auth-view').classList.remove('hidden');
});

$('profil-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setBusy(true, 'Menyimpan profil');
  try {
    let avatarPath = state.profile.avatar_path || '';
    const af = $('prof-avatar-input').files[0];
    if (af) avatarPath = await uploadPrivateMedia(af, 'avatar', af.name);
    const { error } = await sb.from('profiles').update({
      nama_lengkap: $('prof-nama').value.trim(), nim_nis: $('prof-nim').value.trim(), no_hp: $('prof-hp').value.trim(),
      asal_instansi: $('prof-instansi').value.trim(), jurusan: $('prof-jurusan').value.trim(), unit_kerja: $('prof-unit').value,
      pembimbing_kampus: $('prof-pembimbing').value.trim(), tanggal_mulai: $('prof-mulai').value || null,
      tanggal_selesai: $('prof-selesai').value || null, bio: $('prof-bio').value.trim(), avatar_path: avatarPath
    }).eq('id', state.session.user.id);
    if (error) throw error;
    $('prof-avatar-input').value = '';
    showToast('Profil tersimpan', 'success');
    await loadSessionAndInit();
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('btn-upload-cv').addEventListener('click', async () => {
  const f = $('prof-cv-input').files[0];
  if (!f) return showToast('Pilih berkas CV (PDF/Word) terlebih dahulu', 'error');
  setBusy(true, 'Mengunggah CV');
  try {
    const cvPath = await uploadPrivateMedia(f, 'cv', f.name);
    const { error } = await sb.from('profiles').update({ cv_path: cvPath, cv_filename: f.name }).eq('id', state.session.user.id);
    if (error) throw error;
    $('prof-cv-input').value = '';
    await logAudit('UNGGAH_CV', f.name);
    showToast('CV berhasil diunggah', 'success');
    await loadSessionAndInit();
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('btn-download-my-cv').addEventListener('click', async () => {
  setBusy(true, 'Membuka CV'); const url = await getSignedUrl(state.profile?.cv_path); setBusy(false);
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
});

$('btn-delete-my-cv').addEventListener('click', async () => {
  if (!state.profile?.cv_path || !(await showConfirmSheet('Hapus CV?', 'Lampiran CV akan dihapus dari penyimpanan.', 'Ya, Hapus'))) return;
  setBusy(true, 'Menghapus CV');
  await sb.storage.from('internship-media').remove([state.profile.cv_path]);
  await sb.from('profiles').update({ cv_path: '', cv_filename: '' }).eq('id', state.session.user.id);
  setBusy(false); showToast('CV dihapus', 'success'); await loadSessionAndInit();
});

$('change-password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const oldPw = $('old-password-input').value, newPw = $('new-password-input').value, confPw = $('confirm-password-input').value;
  if (!oldPw) return showToast('Masukkan password lama', 'error');
  if (newPw !== confPw) return showToast('Konfirmasi password baru tidak sama', 'error');
  const check = evaluatePassword(newPw);
  if (!check.valid) return showToast(`Password lemah: ${check.missing.join(', ')}`, 'error');
  setBusy(true, 'Memperbarui password');
  try {
    const { error: reErr } = await sb.auth.signInWithPassword({ email: state.session.user.email, password: oldPw });
    if (reErr) throw new Error('Password lama tidak sesuai');
    const { error } = await sb.auth.updateUser({ password: newPw });
    if (error) throw error;
    await logAudit('GANTI_PASSWORD', state.session.user.email);
    $('change-password-form').reset(); showToast('Password berhasil diperbarui', 'success');
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

// ==================== LOAD SESSION & DATA ====================
function populateUnitSelects() {
  const units = Array.isArray(state.kantor.daftar_unit) && state.kantor.daftar_unit.length ? state.kantor.daftar_unit : DEFAULT_UNITS;
  const html = units.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join('');
  ['reg-unit', 'logbook-unit', 'prof-unit'].forEach((id) => {
    const el = $(id); if (!el) return;
    const prev = el.value; el.innerHTML = html;
    if (prev && units.includes(prev)) el.value = prev;
  });
}

async function loadSessionAndInit() {
  try {
    const { data: { session } } = await sb.auth.getSession();
    populateUnitSelects();
    if (!session) {
      $('auth-view').classList.remove('hidden'); $('app-view').classList.add('hidden');
      hideSplash(); return;
    }
    state.session = session;
    const { data: profile } = await sb.from('profiles').select('*').eq('id', session.user.id).single();
    if (!profile) { hideSplash(); return; }
    if (profile.is_deleted) {
      await sb.auth.signOut(); showToast('Akun Anda telah dihapus oleh Admin', 'error');
      $('auth-view').classList.remove('hidden'); $('app-view').classList.add('hidden');
      hideSplash(); return;
    }
    state.profile = profile;
    $('auth-view').classList.add('hidden'); $('app-view').classList.remove('hidden');

    const isStaff = profile.role === 'admin' || profile.role === 'mentor';
    $('topbar-admin-btn').classList.toggle('hidden', !isStaff);
    $('export-peserta-wrap').classList.toggle('hidden', !isStaff);
    // Peserta hanya boleh mengunduh format PDF saja; Admin/Mentor bisa PDF, Word, & Excel
    ['btn-exp-absensi-docx', 'btn-exp-absensi-xlsx', 'btn-exp-logbook-docx', 'btn-exp-logbook-xlsx'].forEach((id) => {
      $(id)?.classList.toggle('hidden', !isStaff);
    });

    $('home-user-name').textContent = profile.nama_lengkap;
    $('home-unit-accent').textContent = `(${profile.unit_kerja})`;

    // Virtual Intern ID Card
    $('idcard-name').textContent = profile.nama_lengkap;
    $('idcard-instansi').textContent = `${profile.asal_instansi || 'Peserta Magang'} · ${profile.jurusan || '-'}`;
    $('idcard-meta').textContent = `NIM ${profile.nim_nis || '-'} · Unit ${profile.unit_kerja} · ${profile.tanggal_mulai || '-'} s.d. ${profile.tanggal_selesai || '-'}`;
    $('idcard-status').textContent = profile.status_aktif ? `${profile.role.toUpperCase()} · Aktif` : 'Nonaktif';

    const initials = initialsOf(profile.nama_lengkap);
    if (profile.avatar_path) {
      const url = await getSignedUrl(profile.avatar_path);
      const imgHtml = url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(profile.nama_lengkap)}" />` : initials;
      $('home-avatar').innerHTML = imgHtml; $('idcard-avatar').innerHTML = imgHtml;
    } else {
      $('home-avatar').textContent = initials; $('idcard-avatar').textContent = initials;
    }

    $('prof-email').value = profile.email || ''; $('prof-nama').value = profile.nama_lengkap || '';
    $('prof-nim').value = profile.nim_nis || ''; $('prof-hp').value = profile.no_hp || '';
    $('prof-instansi').value = profile.asal_instansi || ''; $('prof-jurusan').value = profile.jurusan || '';
    $('prof-pembimbing').value = profile.pembimbing_kampus || '';
    $('prof-mulai').value = profile.tanggal_mulai || ''; $('prof-selesai').value = profile.tanggal_selesai || '';
    $('prof-bio').value = profile.bio || '';

    if (profile.cv_path) { $('cv-current-box').classList.remove('hidden'); $('cv-filename-label').textContent = profile.cv_filename || 'CV Peserta.pdf'; }
    else $('cv-current-box').classList.add('hidden');

    const today = todayWIB();
    $('logbook-tanggal').value = today;
    if (!$('export-end').value) $('export-end').value = today;
    if (!$('export-start').value) $('export-start').value = today.slice(0, 8) + '01';

    await loadAllData();
    $('prof-unit').value = profile.unit_kerja || 'LMS';
    $('logbook-unit').value = profile.unit_kerja || 'LMS';

    if (!isStaff && profile.status_pendaftaran !== 'Disetujui') {
      $('pending-message').textContent = profile.status_pendaftaran === 'Ditolak'
        ? `Pendaftaran ditolak Admin. Catatan: ${profile.catatan_pendaftaran || '-'}`
        : 'Pendaftaran Anda telah diterima. Menunggu persetujuan Admin OJK DIY.';
      switchTab('beranda'); hideSplash(); return;
    }
    switchTab('beranda');
    startLiveGPS();
  } finally { hideSplash(); }
}

async function loadAllData() {
  const isStaff = state.profile.role === 'admin' || state.profile.role === 'mentor';
  const [{ data: kantor }, { data: myAbs }, { data: myLog }, { data: ann }, { data: myTgs }] = await Promise.all([
    sb.from('pengaturan_kantor').select('*').eq('id', 1).single(),
    sb.from('absensi').select('*').eq('user_id', state.session.user.id).order('tanggal', { ascending: false }).limit(90),
    sb.from('logbook').select('*').eq('user_id', state.session.user.id).order('tanggal', { ascending: false }).limit(120),
    sb.from('pengumuman').select('*').order('created_at', { ascending: false }).limit(10),
    sb.from('tugas_notifikasi').select('*').or(`penerima_id.eq.${state.session.user.id},penerima_id.is.null`).order('created_at', { ascending: false }).limit(30)
  ]);

  if (kantor) {
    state.kantor = { ...state.kantor, ...kantor };
    populateUnitSelects();
    $('hero-radius-text').textContent = `Radius ${kantor.radius_meter} m`;
    $('cfg-nama').value = kantor.nama_kantor || ''; $('cfg-alamat').value = kantor.alamat || '';
    $('cfg-lat').value = kantor.latitude ?? ''; $('cfg-lng').value = kantor.longitude ?? '';
    $('cfg-radius').value = kantor.radius_meter ?? 80;
    $('cfg-jam-masuk').value = (kantor.jam_masuk_batas || '08:00:00').slice(0, 5);
    $('cfg-jam-pulang').value = (kantor.jam_pulang_minimal || '16:30:00').slice(0, 5);
    $('cfg-units').value = (Array.isArray(kantor.daftar_unit) ? kantor.daftar_unit : DEFAULT_UNITS).join(', ');
    $('cfg-lock-gps').checked = Boolean(kantor.wajib_lock_gps);
    $('cfg-luar-kantor').checked = Boolean(kantor.izinkan_luar_kantor);
    $('cfg-wajib-approval').checked = Boolean(kantor.wajib_approval_daftar);
    $('kop-judul-absensi').value = kantor.kop_judul_absensi || ''; $('kop-judul-logbook').value = kantor.kop_judul_logbook || '';
    $('kop-satuan').value = kantor.kop_satuan_kerja || ''; $('kop-unit').value = kantor.kop_unit_kerja || '';
    $('kop-gedung').value = kantor.kop_gedung || ''; $('kop-sistem').value = kantor.nama_sistem || '';
    $('ttd-label').value = kantor.ttd_label || ''; $('ttd-jabatan').value = kantor.ttd_jabatan || '';
    $('ttd-nama').value = kantor.ttd_nama || ''; $('ttd-kota').value = kantor.ttd_kota || '';
    $('kop-tampilkan-qr').checked = Boolean(kantor.tampilkan_qr);
  }

  state.myAbsensi = myAbs || [];
  state.myLogbook = myLog || [];
  state.pengumuman = ann || [];
  state.myTugas = myTgs || [];
  const unreadTugas = state.myTugas.filter((t) => !t.sudah_dibaca);
  $('notif-dot').classList.toggle('hidden', !state.pengumuman.length && !unreadTugas.length);
  if (unreadTugas.length && !state.reminderFlags['tugas-toast']) {
    state.reminderFlags['tugas-toast'] = true;
    sendBrowserNotif(`Tugas Baru dari ${unreadTugas[0].pengirim_nama}`, unreadTugas[0].judul, `tugas-${unreadTugas[0].id}`);
  }
  if ('Notification' in window && Notification.permission === 'granted' && $('btn-enable-notif')) {
    $('btn-enable-notif').textContent = 'Pengingat aktif';
  }

  if (isStaff) {
    const [profRes, absRes, logRes, auditRes, tugasRes] = await Promise.all([
      sb.from('profiles').select('*').eq('is_deleted', false).order('created_at', { ascending: false }),
      sb.from('absensi').select('*, profiles!absensi_user_id_fkey(nama_lengkap, nim_nis, unit_kerja)').order('tanggal', { ascending: false }).limit(300),
      sb.from('logbook').select('*, profiles!logbook_user_id_fkey(nama_lengkap, nim_nis, unit_kerja)').order('tanggal', { ascending: false }).limit(300),
      sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
      sb.from('tugas_notifikasi').select('*').order('created_at', { ascending: false }).limit(50)
    ]);
    if (logRes.error) showToast(`Error logbook: ${logRes.error.message}`, 'error');
    if (absRes.error) showToast(`Error absensi: ${absRes.error.message}`, 'error');
    state.allProfiles = profRes.data || [];
    state.allAbsensi = absRes.data || [];
    state.allLogbook = logRes.data || [];
    state.auditLogs = auditRes.data || [];
    state.allTugas = tugasRes.data || [];
    populatePesertaFilter();
    renderAdminPanels();
  }

  updateSmartAttendanceButtons();
  renderHomeAndAbsensi();
  renderMyLogbook();
  renderLaporanPreview();
}

// ==================== RENDER VIEWS ====================
function renderHomeAndAbsensi() {
  const today = todayWIB();
  const ym = today.slice(0, 7);
  const monthAbs = state.myAbsensi.filter((a) => a.tanggal.startsWith(ym));
  $('sum-hadir').textContent = monthAbs.filter((a) => a.status_masuk === 'Tepat Waktu').length;
  $('sum-telat').textContent = monthAbs.filter((a) => a.status_masuk === 'Terlambat').length;
  $('sum-izin').textContent = monthAbs.filter((a) => {
    const s = (a.status_masuk || a.mode_absensi || '').toLowerCase();
    return s.includes('izin') || s.includes('sakit');
  }).length;
  $('sum-log').textContent = state.myLogbook.filter((l) => l.tanggal.startsWith(ym) && l.status_persetujuan === 'Disetujui').length;

  // Pengingat logbook kontekstual
  const hasTodayLog = state.myLogbook.some((l) => l.tanggal === today);
  const hasTodayAbs = state.myAbsensi.some((a) => a.tanggal === today && a.jam_masuk);
  $('logbook-reminder-banner').classList.toggle('hidden', !hasTodayAbs || hasTodayLog);

  const { tanggal_mulai: sDate, tanggal_selesai: eDate } = state.profile || {};
  if (sDate && eDate) {
    const s = new Date(sDate + 'T00:00:00'), e = new Date(eDate + 'T00:00:00'), now = new Date(today + 'T00:00:00');
    const total = Math.max(1, Math.round((e - s) / 86400000));
    const passed = Math.min(total, Math.max(0, Math.round((now - s) / 86400000)));
    const pct = Math.round((passed / total) * 100);
    $('progress-pct').textContent = `${pct}%`;
    $('progress-bar-fill').style.width = `${pct}%`;
    $('progress-caption').textContent = `Hari ke-${passed} dari ${total} hari (selesai ${eDate})`;
  }

  const now = new Date();
  if (state.calYear == null) { state.calYear = now.getFullYear(); state.calMonth = now.getMonth(); }
  renderAttendanceCalendar();
  updateHeroShiftProgress();

  $('tugas-list').innerHTML = state.myTugas.length
    ? state.myTugas.map((t) => {
        const prioCls = t.prioritas === 'Mendesak' ? 'badge-err' : t.prioritas === 'Penting' ? 'badge-warn' : 'badge-neutral';
        return `<div style="padding:10px 12px; background:var(--surface-soft); border-left:3px solid ${t.sudah_dibaca ? 'var(--border-strong)' : 'var(--brand)'}; border-radius:0 10px 10px 0; margin-bottom:8px; opacity:${t.sudah_dibaca ? '0.78' : '1'};">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
            <span style="font-weight:600; font-size:13px;">${escapeHtml(t.judul)}</span>
            <span class="badge ${prioCls}">${escapeHtml(t.prioritas || 'Normal')}</span>
          </div>
          <div style="font-size:12.5px; color:var(--ink-secondary); margin-top:4px; white-space:pre-line;">${escapeHtml(t.pesan)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:8px; flex-wrap:wrap;">
            <span class="mono" style="font-size:10.5px; color:var(--ink-muted);">Dari ${escapeHtml(t.pengirim_nama)}${t.tenggat ? ` · Tenggat ${escapeHtml(t.tenggat)}` : ''}</span>
            ${!t.sudah_dibaca && t.penerima_id === state.session.user.id
              ? `<button type="button" class="btn btn-primary btn-sm" style="min-height:28px; padding:3px 10px; font-size:11px;" data-action="mark-tugas-read" data-id="${escapeHtml(t.id)}">Tandai dibaca</button>`
              : `<span class="badge ${t.sudah_dibaca ? 'badge-ok' : 'badge-brand'}">${t.sudah_dibaca ? 'Sudah dibaca' : 'Siaran aktif'}</span>`}
          </div>
        </div>`;
      }).join('')
    : '<div class="state-box">Belum ada tugas dari mentor/admin</div>';

  $('pengumuman-list').innerHTML = state.pengumuman.length
    ? state.pengumuman.map((p) => `<div style="padding:10px 12px; background:var(--surface-soft); border-left:2px solid var(--brand); border-radius:0 8px 8px 0; margin-bottom:8px;">
        <div style="font-weight:500; font-size:13px;">${escapeHtml(p.judul)}</div>
        <div style="font-size:12.5px; color:var(--ink-secondary); margin-top:2px;">${escapeHtml(p.isi)}</div>
        <div class="mono" style="font-size:11px; color:var(--ink-muted); margin-top:4px;">${fmtDateTimeWIB(p.created_at)}</div>
      </div>`).join('')
    : '<div class="state-box">Belum ada pengumuman aktif</div>';

  $('absensi-history-list').innerHTML = state.myAbsensi.length
    ? state.myAbsensi.slice(0, 20).map((a) => makeAccCard({
        title: `<span class="mono">${escapeHtml(a.tanggal)}</span> · ${escapeHtml(a.mode_absensi || 'WFO')}`,
        sub: `Masuk ${fmtTimeWIB(a.jam_masuk)} · Pulang ${fmtTimeWIB(a.jam_pulang)}`,
        badgeText: a.status_masuk || '-',
        badgeType: badgeClass(a.status_masuk),
        bodyHtml: `
          <div class="acc-kv"><span>Status persetujuan</span><span>${escapeHtml(a.status_approval || 'Disetujui')}</span></div>
          <div class="acc-kv"><span>Jarak GPS</span><span class="mono">${a.jarak_masuk_meter != null ? `${a.jarak_masuk_meter} m` : '-'}</span></div>
          ${a.lokasi_luar_kantor ? `<div class="acc-kv"><span>Lokasi dinas luar</span><span>${escapeHtml(a.lokasi_luar_kantor)}</span></div>` : ''}
          ${a.catatan ? `<div class="acc-kv"><span>Catatan</span><span>${escapeHtml(a.catatan)}</span></div>` : ''}
          <div class="acc-actions">
            ${a.tanggal < today && a.jam_masuk && !a.jam_pulang && !(a.mode_absensi || '').toLowerCase().includes('izin') && !(a.mode_absensi || '').toLowerCase().includes('sakit')
              ? `<button type="button" class="btn btn-primary btn-sm" data-action="koreksi-pulang" data-id="${escapeHtml(a.id)}" data-date="${escapeHtml(a.tanggal)}">Ajukan koreksi pulang</button>`
              : ''}
            ${a.foto_masuk_url ? `<button type="button" class="btn btn-secondary btn-sm" data-action="preview-media" data-path="${escapeHtml(a.foto_masuk_url)}">Selfie masuk</button>` : ''}
            ${a.foto_pulang_url ? `<button type="button" class="btn btn-secondary btn-sm" data-action="preview-media" data-path="${escapeHtml(a.foto_pulang_url)}">Selfie pulang</button>` : ''}
            ${a.bukti_izin_path ? `<button type="button" class="btn btn-secondary btn-sm" data-action="preview-media" data-path="${escapeHtml(a.bukti_izin_path)}">Surat izin</button>` : ''}
          </div>`
      })).join('')
    : '<div class="state-box"><strong>Belum ada riwayat presensi</strong>Ketuk tombol Absen di tengah bawah untuk membuka kamera</div>';

  renderProfilExtras();
  updateNotifCounterAndPopup();
}

function renderMyLogbook() {
  const filter = $('logbook-filter-status').value;
  const rows = state.myLogbook.filter((l) => filter === 'all' || l.status_persetujuan === filter);
  $('logbook-list-container').innerHTML = rows.length
    ? rows.map((l) => {
        const photos = getLogbookPhotos(l);
        const editPending = l.pengajuan_edit_status === 'Menunggu';
        return makeAccCard({
          title: escapeHtml(l.judul),
          sub: `<span class="mono">${escapeHtml(l.tanggal)}</span> · Unit ${escapeHtml(l.unit_kerja)}${photos.length ? ` · ${photos.length} foto` : ''}`,
          badgeText: editPending ? 'Ajukan edit' : l.status_persetujuan,
          badgeType: editPending ? 'badge-warn' : badgeClass(l.status_persetujuan),
          bodyHtml: `
            <p style="white-space:pre-line; margin-bottom:8px;">${escapeHtml(l.deskripsi)}</p>
            ${l.catatan_mentor ? `<div style="padding:8px 10px; background:var(--brand-soft); border-radius:8px; color:var(--brand); font-size:12.5px; margin-bottom:8px;">Catatan mentor: ${escapeHtml(l.catatan_mentor)}</div>` : ''}
            <div class="acc-actions">
              ${photos.map((p, idx) => `<button type="button" class="btn btn-secondary btn-sm" data-action="preview-media" data-path="${escapeHtml(p)}">Foto ${idx + 1}</button>`).join('')}
              ${l.status_persetujuan !== 'Disetujui'
                ? `<button type="button" class="btn btn-secondary btn-sm" data-action="edit-logbook" data-id="${escapeHtml(l.id)}">Ubah</button><button type="button" class="btn btn-ghost btn-sm" data-action="delete-logbook" data-id="${escapeHtml(l.id)}">Hapus</button>`
                : (!editPending ? `<button type="button" class="btn btn-secondary btn-sm" data-action="request-edit-logbook" data-id="${escapeHtml(l.id)}">Ajukan edit</button>` : '<span class="field-hint">Menunggu izin edit Admin</span>')}
            </div>`
        });
      }).join('')
    : '<div class="state-box"><strong>Belum ada logbook</strong>Tulis kegiatan harian dan unggah hingga 4 foto bukti</div>';
}

// ==================== SUPER ADMIN FULL CRUD PANELS ====================
function populatePesertaFilter() {
  const sel = $('export-peserta'), cur = sel.value;
  sel.innerHTML = '<option value="all">Semua peserta</option>' +
    state.allProfiles.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.nama_lengkap)} (${escapeHtml(p.unit_kerja)})</option>`).join('');
  if (cur) sel.value = cur;

  const tSel = $('tugas-penerima');
  if (tSel) {
    const tCur = tSel.value;
    const activeInterns = state.allProfiles.filter((p) => p.role === 'peserta' && p.status_aktif);
    tSel.innerHTML = '<option value="all">Semua peserta aktif</option>' +
      activeInterns.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.nama_lengkap)} (${escapeHtml(p.unit_kerja)})</option>`).join('');
    if (tCur) tSel.value = tCur;
  }
}

function renderAdminLiveBoard() {
  const box = $('admin-live-board');
  if (!box) return;
  const today = todayWIB();
  const activeInterns = state.allProfiles.filter((p) => p.role === 'peserta' && p.status_aktif && p.status_pendaftaran === 'Disetujui');
  const todayAbsMap = new Map();
  state.allAbsensi.filter((a) => a.tanggal === today).forEach((a) => todayAbsMap.set(a.user_id, a));
  const todayLogSet = new Set(state.allLogbook.filter((l) => l.tanggal === today).map((l) => l.user_id));

  let hadir = 0, izin = 0, belumAbsen = 0, belumLog = 0;
  const rowsHtml = activeInterns.map((p) => {
    const a = todayAbsMap.get(p.id);
    const hasLog = todayLogSet.has(p.id);
    if (!hasLog) belumLog++;
    let st = 'Belum Absen', bCls = 'badge-neutral', subMeta = `Unit ${p.unit_kerja || '-'} · Belum presensi`;
    if (a) {
      if (a.status_masuk === 'Izin' || a.status_masuk === 'Sakit') {
        izin++; st = a.status_masuk; bCls = 'badge-err';
        subMeta = `Unit ${p.unit_kerja || '-'} · ${a.catatan || 'Izin/Sakit'}`;
      } else {
        hadir++; st = a.status_masuk || 'Hadir';
        bCls = a.status_masuk === 'Terlambat' ? 'badge-warn' : 'badge-ok';
        const jamStr = a.jam_masuk ? `${fmtTimeWIB(a.jam_masuk)} WIB` : '-';
        const plgStr = a.jam_pulang ? ` s.d. ${fmtTimeWIB(a.jam_pulang)}` : '';
        subMeta = `Unit ${p.unit_kerja || '-'} · ${a.mode_absensi || 'WFO'} ${jamStr}${plgStr}`;
      }
    } else {
      belumAbsen++;
    }
    return `
      <div class="live-board-row">
        <div class="live-board-info">
          <div class="live-board-name">${escapeHtml(p.nama_lengkap)}</div>
          <div class="live-board-meta">${escapeHtml(subMeta)}</div>
        </div>
        <div class="live-board-badges">
          <span class="badge ${bCls}">${escapeHtml(st)}</span>
          <span class="badge ${hasLog ? 'badge-ok' : 'badge-neutral'}">${hasLog ? 'Logbook ✓' : 'Blm Logbook'}</span>
        </div>
      </div>`;
  }).join('');

  const datePretty = new Date(today + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  box.innerHTML = `
    <div class="live-board-head">
      <div>
        <h2 class="section-title" style="margin-bottom:1px;">Monitoring hari ini</h2>
        <div style="font-size:11.5px; color:var(--ink-muted);">${escapeHtml(datePretty)}</div>
      </div>
      <span class="badge badge-brand">${activeInterns.length} Peserta Aktif</span>
    </div>
    <div class="summary-strip" style="margin-bottom:10px;">
      <div class="summary-cell"><div class="summary-num" style="color:var(--ok-ink);">${hadir}</div><div class="summary-lbl">Hadir</div></div>
      <div class="summary-cell"><div class="summary-num" style="color:var(--ink-muted);">${belumAbsen}</div><div class="summary-lbl">Blm Absen</div></div>
      <div class="summary-cell"><div class="summary-num" style="color:var(--err-ink);">${izin}</div><div class="summary-lbl">Izin/Sakit</div></div>
      <div class="summary-cell"><div class="summary-num" style="color:var(--warn-ink);">${belumLog}</div><div class="summary-lbl">Blm Log</div></div>
    </div>
    <details class="live-board-details">
      <summary>
        <span>Rincian status ${activeInterns.length} peserta hari ini</span>
        ${CHEVRON_SVG}
      </summary>
      <div class="live-board-list">${rowsHtml || '<div class="field-hint">Belum ada peserta aktif</div>'}</div>
    </details>
    <details class="live-board-details" style="margin-top:8px;">
      <summary class="live-board-summary">
        <span>Rekap kedisiplinan bulan ini (${activeInterns.length} peserta)</span>
        ${CHEVRON_SVG}
      </summary>
      <div class="live-board-list">${buildAdminDisciplineHtml(activeInterns)}</div>
    </details>`;
}

function matchAdminDateFilter(isoDate, modeId, startId, endId) {
  const mode = $(modeId)?.value || 'today';
  if (mode === 'all') return true;
  if (mode === 'today') return isoDate === todayWIB();
  const s = $(startId)?.value || '';
  const e = $(endId)?.value || '';
  if (s && isoDate < s) return false;
  if (e && isoDate > e) return false;
  return true;
}

function renderAdminIzinList() {
  const q = ($('admin-search-izin')?.value || '').trim().toLowerCase();
  const st = $('admin-filter-izin-status')?.value || 'all';
  const list = state.allAbsensi.filter((a) => {
    if (!matchAdminDateFilter(a.tanggal, 'admin-izin-date-mode', 'admin-izin-start', 'admin-izin-end')) return false;
    const nama = (a.profiles?.nama_lengkap || '').toLowerCase();
    const unit = (a.profiles?.unit_kerja || '').toLowerCase();
    if (q && !nama.includes(q) && !unit.includes(q) && !(a.mode_absensi || '').toLowerCase().includes(q)) return false;
    if (st === 'Menunggu') return a.status_approval === 'Menunggu';
    if (st === 'Izin') return (a.status_masuk || a.mode_absensi || '').toLowerCase().includes('izin');
    if (st !== 'all') return a.status_masuk === st;
    return true;
  });

  $('admin-izin-list').innerHTML = list.length
    ? list.slice(0, 60).map((a) => makeAccCard({
        checkGroup: 'izin', checkId: a.id,
        title: `${escapeHtml(a.profiles?.nama_lengkap || '-')} · ${escapeHtml(a.mode_absensi)}`,
        sub: `<span class="mono">${escapeHtml(a.tanggal)}</span> · ${fmtTimeWIB(a.jam_masuk)} / ${fmtTimeWIB(a.jam_pulang)}`,
        badgeText: a.status_approval === 'Menunggu' ? 'Menunggu' : (a.status_masuk || '-'),
        badgeType: badgeClass(a.status_approval === 'Menunggu' ? 'Menunggu' : a.status_masuk),
        open: a.status_approval === 'Menunggu',
        bodyHtml: `
          <div class="acc-kv"><span>Status approval</span><span>${escapeHtml(a.status_approval || 'Disetujui')}</span></div>
          <div class="acc-kv"><span>Jarak GPS</span><span class="mono">${a.jarak_masuk_meter != null ? `${a.jarak_masuk_meter} m` : '-'}</span></div>
          ${a.lokasi_luar_kantor ? `<div class="acc-kv"><span>Lokasi luar</span><span>${escapeHtml(a.lokasi_luar_kantor)}</span></div>` : ''}
          ${a.catatan ? `<div class="acc-kv"><span>Catatan</span><span>${escapeHtml(a.catatan)}</span></div>` : ''}
          <div class="acc-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="approve-absen" data-id="${escapeHtml(a.id)}" data-status="Disetujui">Setujui</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="approve-absen" data-id="${escapeHtml(a.id)}" data-status="Ditolak">Tolak</button>
            ${a.foto_masuk_url ? `<button type="button" class="btn btn-ghost btn-sm" data-action="preview-media" data-path="${escapeHtml(a.foto_masuk_url)}">Selfie masuk</button>` : ''}
            ${a.foto_pulang_url ? `<button type="button" class="btn btn-ghost btn-sm" data-action="preview-media" data-path="${escapeHtml(a.foto_pulang_url)}">Selfie pulang</button>` : ''}
            ${a.bukti_izin_path ? `<button type="button" class="btn btn-ghost btn-sm" data-action="preview-media" data-path="${escapeHtml(a.bukti_izin_path)}">Surat</button>` : ''}
            ${a.lat_masuk ? `<a class="btn btn-ghost btn-sm" href="https://maps.google.com/?q=${a.lat_masuk},${a.lng_masuk}" target="_blank" rel="noopener">Peta</a>` : ''}
            <button type="button" class="btn btn-danger btn-sm" data-action="delete-absen" data-id="${escapeHtml(a.id)}">Hapus</button>
          </div>`
      })).join('')
    : '<div class="card state-box">Tidak ada data presensi yang cocok</div>';
}

function renderAdminLogbookList() {
  const q = ($('admin-search-logbook')?.value || '').trim().toLowerCase();
  const st = $('admin-filter-logbook-status')?.value || 'all';
  const list = state.allLogbook.filter((l) => {
    if (!matchAdminDateFilter(l.tanggal, 'admin-logbook-date-mode', 'admin-logbook-start', 'admin-logbook-end')) return false;
    const nama = (l.profiles?.nama_lengkap || '').toLowerCase();
    const unit = (l.unit_kerja || '').toLowerCase();
    const judul = (l.judul || '').toLowerCase();
    if (q && !nama.includes(q) && !unit.includes(q) && !judul.includes(q)) return false;
    if (st === 'edit') return l.pengajuan_edit_status === 'Menunggu';
    if (st !== 'all') return l.status_persetujuan === st;
    return true;
  });

  $('admin-logbook-list').innerHTML = list.length
    ? list.map((l) => {
        const photos = getLogbookPhotos(l);
        const hasEditReq = l.pengajuan_edit_status === 'Menunggu';
        return makeAccCard({
          checkGroup: 'logbook', checkId: l.id,
          title: `${escapeHtml(l.profiles?.nama_lengkap || '-')} · ${escapeHtml(l.judul)}`,
          sub: `<span class="mono">${escapeHtml(l.tanggal)}</span> · Unit ${escapeHtml(l.unit_kerja)}${photos.length ? ` · ${photos.length} foto` : ''}`,
          badgeText: hasEditReq ? 'Pengajuan edit' : l.status_persetujuan,
          badgeType: hasEditReq ? 'badge-warn' : badgeClass(l.status_persetujuan),
          open: l.status_persetujuan === 'Menunggu' || hasEditReq,
          bodyHtml: `
            <p style="white-space:pre-line; margin-bottom:8px;">${escapeHtml(l.deskripsi)}</p>
            ${hasEditReq ? `<div style="padding:8px 10px; background:var(--warn-bg); color:var(--warn-ink); border-radius:8px; font-size:12.5px; margin-bottom:8px;">Pengajuan edit peserta: ${escapeHtml(l.alasan_pengajuan_edit || '-')}</div>` : ''}
            <div class="acc-actions">
              ${hasEditReq
                ? `<button type="button" class="btn btn-primary btn-sm" data-action="approve-edit-req" data-id="${escapeHtml(l.id)}" data-status="Disetujui">Izinkan edit</button><button type="button" class="btn btn-secondary btn-sm" data-action="approve-edit-req" data-id="${escapeHtml(l.id)}" data-status="Ditolak">Tolak edit</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-action="review-logbook" data-id="${escapeHtml(l.id)}" data-status="Disetujui">Setujui</button><button type="button" class="btn btn-secondary btn-sm" data-action="review-logbook" data-id="${escapeHtml(l.id)}" data-status="Revisi">Revisi</button>`}
              ${photos.map((p, idx) => `<button type="button" class="btn btn-ghost btn-sm" data-action="preview-media" data-path="${escapeHtml(p)}">Foto ${idx + 1}</button>`).join('')}
              <button type="button" class="btn btn-danger btn-sm" data-action="delete-logbook" data-id="${escapeHtml(l.id)}">Hapus</button>
            </div>`
        });
      }).join('')
    : '<div class="card state-box">Tidak ada logbook yang cocok</div>';
}

$('admin-search-izin')?.addEventListener('input', renderAdminIzinList);
$('admin-filter-izin-status')?.addEventListener('change', renderAdminIzinList);
$('admin-izin-date-mode')?.addEventListener('change', (e) => {
  $('admin-izin-range-wrap')?.classList.toggle('hidden', e.target.value !== 'range');
  renderAdminIzinList();
});
$('admin-izin-start')?.addEventListener('change', renderAdminIzinList);
$('admin-izin-end')?.addEventListener('change', renderAdminIzinList);

$('admin-search-logbook')?.addEventListener('input', renderAdminLogbookList);
$('admin-filter-logbook-status')?.addEventListener('change', renderAdminLogbookList);
$('admin-logbook-date-mode')?.addEventListener('change', (e) => {
  $('admin-logbook-range-wrap')?.classList.toggle('hidden', e.target.value !== 'range');
  renderAdminLogbookList();
});
$('admin-logbook-start')?.addEventListener('change', renderAdminLogbookList);
$('admin-logbook-end')?.addEventListener('change', renderAdminLogbookList);

function renderAdminPanels() {
  renderAdminLiveBoard();
  const pendingReg = state.allProfiles.filter((p) => p.status_pendaftaran === 'Menunggu').length;
  const pendingIzin = state.allAbsensi.filter((a) => a.status_approval === 'Menunggu').length;
  const pendingLog = state.allLogbook.filter((l) => l.status_persetujuan === 'Menunggu' || l.pengajuan_edit_status === 'Menunggu').length;
  const totalPending = pendingReg + pendingIzin + pendingLog;

  $('topbar-admin-cnt').textContent = totalPending ? `(${totalPending})` : '';
  const setPill = (id, cnt) => { const el = $(id); if (!el) return; el.textContent = cnt; el.classList.toggle('hidden', !cnt); };
  setPill('badge-cnt-daftar', pendingReg);
  setPill('badge-cnt-izin', pendingIzin);
  setPill('badge-cnt-logbook', pendingLog);

  $('admin-daftar-list').innerHTML = state.allProfiles.length
    ? state.allProfiles.map((p) => makeAccCard({
        checkGroup: 'daftar', checkId: p.id,
        title: escapeHtml(p.nama_lengkap),
        sub: `${escapeHtml(p.asal_instansi || '-')} · Unit ${escapeHtml(p.unit_kerja)}`,
        badgeText: p.status_pendaftaran,
        badgeType: badgeClass(p.status_pendaftaran),
        open: p.status_pendaftaran === 'Menunggu',
        bodyHtml: `
          <div class="acc-kv"><span>Email</span><span>${escapeHtml(p.email)}</span></div>
          <div class="acc-kv"><span>NIM / HP</span><span class="mono">${escapeHtml(p.nim_nis || '-')} · ${escapeHtml(p.no_hp || '-')}</span></div>
          <div class="acc-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="approve-daftar" data-id="${escapeHtml(p.id)}" data-status="Disetujui">Setujui</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="approve-daftar" data-id="${escapeHtml(p.id)}" data-status="Ditolak">Tolak</button>
            ${p.cv_path ? `<button type="button" class="btn btn-ghost btn-sm" data-action="preview-media" data-path="${escapeHtml(p.cv_path)}">Unduh CV</button>` : ''}
          </div>`
      })).join('')
    : '<div class="card state-box">Belum ada pendaftaran peserta</div>';

  renderAdminIzinList();
  renderAdminLogbookList();
  renderAdminPesertaList();

  const profMap = new Map(state.allProfiles.map((p) => [p.id, p]));
  if ($('admin-tugas-list')) {
    $('admin-tugas-list').innerHTML = state.allTugas.length
      ? state.allTugas.map((t) => {
          const targetName = t.penerima_id ? (profMap.get(t.penerima_id)?.nama_lengkap || 'Peserta') : 'Semua Peserta Aktif';
          return makeAccCard({
            title: `${escapeHtml(t.judul)} · ${escapeHtml(targetName)}`,
            sub: `Dari ${escapeHtml(t.pengirim_nama)} · ${fmtDateTimeWIB(t.created_at)}`,
            badgeText: t.penerima_id ? (t.sudah_dibaca ? 'Dibaca' : 'Terkirim') : t.prioritas,
            badgeType: t.sudah_dibaca ? 'badge-ok' : (t.prioritas === 'Mendesak' ? 'badge-err' : 'badge-warn'),
            bodyHtml: `<p style="margin-bottom:10px; white-space:pre-line;">${escapeHtml(t.pesan)}</p><button type="button" class="btn btn-danger btn-sm" data-action="delete-tugas" data-id="${escapeHtml(t.id)}">Hapus tugas</button>`
          });
        }).join('')
      : '<div class="state-box">Belum ada tugas terkirim</div>';
  }

  $('admin-pengumuman-list').innerHTML = state.pengumuman.map((p) => makeAccCard({
    title: escapeHtml(p.judul), sub: fmtDateTimeWIB(p.created_at),
    bodyHtml: `<p style="margin-bottom:10px;">${escapeHtml(p.isi)}</p><button type="button" class="btn btn-danger btn-sm" data-action="delete-pengumuman" data-id="${escapeHtml(p.id)}">Hapus pengumuman</button>`
  })).join('') || '<div class="state-box">Belum ada pengumuman</div>';

  $('admin-panel-audit').innerHTML = state.auditLogs.length
    ? state.auditLogs.map((l) => makeAccCard({
        title: escapeHtml(l.aksi), sub: `${escapeHtml(l.actor_email || '-')} · ${fmtDateTimeWIB(l.created_at)}`,
        bodyHtml: `<div class="acc-kv"><span>Target</span><span>${escapeHtml(l.target || '-')}</span></div>`
      })).join('')
    : '<div class="card state-box">Belum ada log audit</div>';
}

function renderAdminPesertaList() {
  const q = ($('admin-search-peserta')?.value || '').trim().toLowerCase();
  const ym = todayWIB().slice(0, 7);
  const filtered = state.allProfiles.filter((p) =>
    !q || p.nama_lengkap.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || (p.unit_kerja || '').toLowerCase().includes(q)
  );
  $('admin-peserta-list').innerHTML = filtered.map((p) => {
    const isSelf = p.id === state.session.user.id;
    const mAbs = state.allAbsensi.filter((a) => a.user_id === p.id && a.tanggal.startsWith(ym));
    const hadir = mAbs.filter((a) => a.status_masuk === 'Tepat Waktu' || a.status_masuk === 'Terlambat').length;
    const izin = mAbs.filter((a) => a.status_masuk === 'Izin' || a.status_masuk === 'Sakit').length;
    const logOk = state.allLogbook.filter((l) => l.user_id === p.id && l.tanggal.startsWith(ym) && l.status_persetujuan === 'Disetujui').length;
    return makeAccCard({
      title: escapeHtml(p.nama_lengkap),
      sub: `${escapeHtml(p.role)} · Unit ${escapeHtml(p.unit_kerja)} · Bulan ini: ${hadir} hadir, ${izin} izin, ${logOk} logbook`,
      badgeText: p.status_aktif ? 'Aktif' : 'Nonaktif',
      badgeType: p.status_aktif ? 'badge-ok' : 'badge-err',
      bodyHtml: `
        <div class="acc-kv"><span>Email</span><span>${escapeHtml(p.email)}</span></div>
        <div class="acc-kv"><span>Institusi</span><span>${escapeHtml(p.asal_instansi || '-')} (${escapeHtml(p.jurusan || '-')})</span></div>
        <div class="acc-kv"><span>NIM / HP</span><span class="mono">${escapeHtml(p.nim_nis || '-')} · ${escapeHtml(p.no_hp || '-')}</span></div>
        <div class="acc-kv"><span>Periode</span><span class="mono">${escapeHtml(p.tanggal_mulai || '-')} s.d. ${escapeHtml(p.tanggal_selesai || '-')}</span></div>
        <div style="margin-top:10px; padding:10px; background:var(--surface-soft); border-radius:8px;">
          <div style="font-size:12px; font-weight:500; margin-bottom:6px;">Ploting Masa Magang</div>
          <div class="form-row-2" style="gap:8px; margin-bottom:8px;">
            <input type="date" data-plot-start="${escapeHtml(p.id)}" value="${escapeHtml(p.tanggal_mulai || todayWIB())}" style="min-height:36px; padding:6px 8px; font-size:12px;" />
            <select data-plot-months="${escapeHtml(p.id)}" style="min-height:36px; padding:6px 8px; font-size:12px;">
              <option value="1">1 Bulan</option><option value="2">2 Bulan</option><option value="3" selected>3 Bulan</option><option value="4">4 Bulan</option><option value="5">5 Bulan</option><option value="6">6 Bulan</option>
            </select>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="save-ploting" data-id="${escapeHtml(p.id)}">Simpan Ploting</button>
        </div>
        <div class="acc-actions">
          <select data-role-select="${escapeHtml(p.id)}" ${isSelf ? 'disabled' : ''} style="width:auto; min-height:36px; padding:4px 10px;">
            <option value="peserta" ${p.role === 'peserta' ? 'selected' : ''}>Peserta</option>
            <option value="mentor" ${p.role === 'mentor' ? 'selected' : ''}>Mentor</option>
            <option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Admin</option>
          </select>
          ${!isSelf ? `<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-aktif" data-id="${escapeHtml(p.id)}">${p.status_aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-action="admin-edit-peserta" data-id="${escapeHtml(p.id)}">Edit Profil</button>
          ${p.cv_path ? `<button type="button" class="btn btn-secondary btn-sm" data-action="preview-media" data-path="${escapeHtml(p.cv_path)}">Unduh CV</button>` : ''}
          ${!isSelf ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete-peserta" data-id="${escapeHtml(p.id)}">Hapus</button>` : ''}
        </div>`
    });
  }).join('') || '<div class="card state-box">Tidak ada peserta yang cocok</div>';

  document.querySelectorAll('[data-role-select]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      setBusy(true, 'Mengubah peran');
      const { error } = await sb.from('profiles').update({ role: sel.value }).eq('id', sel.dataset.roleSelect);
      setBusy(false);
      if (error) return showToast(error.message, 'error');
      await logAudit('UBAH_PERAN', sel.dataset.roleSelect, { role: sel.value });
      showToast('Peran diperbarui', 'success'); await loadAllData();
    });
  });
}

$('admin-search-peserta')?.addEventListener('input', renderAdminPesertaList);

$('btn-copy-prev-logbook')?.addEventListener('click', () => {
  if (!state.myLogbook.length) return showToast('Belum ada logbook sebelumnya untuk disalin', 'error');
  const prev = state.myLogbook[0];
  $('logbook-unit').value = prev.unit_kerja || state.profile?.unit_kerja || 'LMS';
  $('logbook-judul').value = prev.judul || '';
  $('logbook-deskripsi').value = prev.deskripsi || '';
  $('logbook-tanggal').value = todayWIB();
  showToast('Isi logbook terakhir disalin ke formulir', 'success');
});

document.addEventListener('change', (e) => {
  const sa = e.target.closest('[data-select-all]');
  if (sa) {
    document.querySelectorAll(`[data-batch-group="${sa.dataset.selectAll}"]`).forEach((cb) => { cb.checked = sa.checked; });
  }
});

document.addEventListener('click', async (e) => {
  const ba = e.target.closest('[data-batch-approve]');
  if (!ba) return;
  const grp = ba.dataset.batchApprove;
  const ids = Array.from(document.querySelectorAll(`[data-batch-group="${grp}"]:checked`)).map((cb) => cb.value);
  if (!ids.length) return showToast('Centang minimal satu item terlebih dahulu', 'error');
  setBusy(true, `Menyetujui ${ids.length} item`);
  try {
    if (grp === 'daftar') {
      const { error } = await sb.from('profiles').update({ status_pendaftaran: 'Disetujui' }).in('id', ids);
      if (error) throw error;
    } else if (grp === 'izin') {
      const { error } = await sb.from('absensi').update({ status_approval: 'Disetujui', disetujui_oleh: state.session.user.id }).in('id', ids);
      if (error) throw error;
    } else if (grp === 'logbook') {
      const { error } = await sb.from('logbook').update({ status_persetujuan: 'Disetujui', disetujui_oleh: state.session.user.id, disetujui_pada: new Date().toISOString() }).in('id', ids);
      if (error) throw error;
    }
    await logAudit('BATCH_APPROVAL', grp, { total: ids.length });
    showToast(`${ids.length} item berhasil disetujui sekaligus`, 'success');
    await loadAllData();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    setBusy(false);
  }
});

async function approvePendaftaran(uid, status) {
  let catatan = ''; if (status === 'Ditolak') catatan = prompt('Alasan penolakan:') || '';
  setBusy(true, 'Memperbarui pendaftaran');
  const { error } = await sb.from('profiles').update({ status_pendaftaran: status, catatan_pendaftaran: catatan }).eq('id', uid);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('APPROVAL_PENDAFTARAN', uid, { status });
  showToast(`Pendaftaran ${status}`, 'success'); await loadAllData();
}

async function approveAbsensi(id, status) {
  let catatan = ''; if (status === 'Ditolak') catatan = prompt('Catatan penolakan:') || '';
  setBusy(true, 'Memperbarui approval');
  const { error } = await sb.from('absensi').update({ status_approval: status, disetujui_oleh: state.session.user.id, catatan_approval: catatan }).eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('APPROVAL_ABSENSI', id, { status });
  showToast(`Absensi ${status}`, 'success'); await loadAllData();
}

async function deleteAbsensiAdmin(id) {
  if (!(await showConfirmSheet('Hapus presensi?', 'Data presensi ini akan dihapus secara permanen.', 'Ya, Hapus'))) return;
  setBusy(true, 'Menghapus presensi');
  const { error } = await sb.from('absensi').delete().eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('HAPUS_ABSENSI', id);
  showToast('Data presensi dihapus', 'success'); await loadAllData();
}

async function reviewLogbook(id, status) {
  let catatan = '';
  if (status === 'Revisi') { catatan = prompt('Catatan revisi:') || ''; if (!catatan.trim()) return; }
  setBusy(true, 'Menyimpan ulasan');
  const { error } = await sb.from('logbook').update({
    status_persetujuan: status, catatan_mentor: catatan,
    disetujui_oleh: state.session.user.id, disetujui_pada: new Date().toISOString()
  }).eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('REVIEW_LOGBOOK', id, { status });
  showToast(`Logbook ${status}`, 'success'); await loadAllData();
}

async function handleEditRequest(id, status) {
  setBusy(true, 'Memproses pengajuan edit');
  const payload = status === 'Disetujui'
    ? { status_persetujuan: 'Revisi', pengajuan_edit_status: 'Disetujui', catatan_mentor: 'Izin edit disetujui Admin. Silakan perbarui laporan Anda.' }
    : { pengajuan_edit_status: 'Ditolak' };
  const { error } = await sb.from('logbook').update(payload).eq('id', id);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('APPROVAL_EDIT_LOGBOOK', id, { status });
  showToast(status === 'Disetujui' ? 'Kunci logbook dibuka untuk diedit peserta' : 'Pengajuan edit ditolak', 'success');
  await loadAllData();
}

async function toggleUserAktif(uid) {
  const p = state.allProfiles.find((x) => x.id === uid); if (!p) return;
  setBusy(true, 'Mengubah status');
  const { error } = await sb.from('profiles').update({ status_aktif: !p.status_aktif }).eq('id', uid);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('UBAH_STATUS_AKTIF', p.email, { aktif: !p.status_aktif });
  showToast(`Akun ${p.nama_lengkap} kini ${!p.status_aktif ? 'aktif' : 'nonaktif'}`, 'success'); await loadAllData();
}

async function savePlotingMagang(uid) {
  const startInput = document.querySelector(`[data-plot-start="${uid}"]`);
  const monthsSel = document.querySelector(`[data-plot-months="${uid}"]`);
  if (!startInput?.value || !monthsSel?.value) return showToast('Pilih tanggal mulai dan durasi bulan', 'error');
  const start = new Date(startInput.value + 'T00:00:00');
  const months = Number(monthsSel.value);
  const end = new Date(start);
  end.setMonth(end.getMonth() + months);
  const endIso = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  setBusy(true, 'Menyimpan ploting magang');
  const { error } = await sb.from('profiles').update({ tanggal_mulai: startInput.value, tanggal_selesai: endIso }).eq('id', uid);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('PLOTING_MAGANG', uid, { mulai: startInput.value, selesai: endIso, bulan: months });
  showToast(`Ploting ${months} bulan tersimpan (${startInput.value} s.d. ${endIso})`, 'success');
  await loadAllData();
}

async function deletePeserta(uid) {
  const p = state.allProfiles.find((x) => x.id === uid); if (!p) return;
  if (!(await showConfirmSheet('Hapus peserta permanen?', `Hapus akun "${p.nama_lengkap}" (${p.email}) beserta seluruh data presensi dan logbooknya?`, 'Hapus Permanen'))) return;
  setBusy(true, 'Menghapus akun & data permanen');
  const { error } = await sb.rpc('admin_delete_user', { target_user_id: uid });
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('HAPUS_PESERTA_PERMANEN', p.email, { nama: p.nama_lengkap });
  showToast(`Akun ${p.nama_lengkap} dihapus permanen`, 'success'); await loadAllData();
}

$('btn-kalibrasi-gps').addEventListener('click', () => {
  navigator.geolocation?.getCurrentPosition(
    (pos) => { $('cfg-lat').value = pos.coords.latitude.toFixed(6); $('cfg-lng').value = pos.coords.longitude.toFixed(6); showToast('Koordinat GPS perangkat diisi', 'success'); },
    (err) => showToast(err.message, 'error'),
    { enableHighAccuracy: true }
  );
});

$('kantor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setBusy(true, 'Menyimpan jam dan GPS');
  const units = $('cfg-units').value.split(',').map((s) => s.trim()).filter(Boolean);
  const payload = {
    nama_kantor: $('cfg-nama').value.trim(), alamat: $('cfg-alamat').value.trim(),
    latitude: Number($('cfg-lat').value), longitude: Number($('cfg-lng').value), radius_meter: Number($('cfg-radius').value),
    jam_masuk_batas: $('cfg-jam-masuk').value + ':00', jam_pulang_minimal: $('cfg-jam-pulang').value + ':00',
    daftar_unit: units.length ? units : DEFAULT_UNITS,
    wajib_lock_gps: $('cfg-lock-gps').checked, izinkan_luar_kantor: $('cfg-luar-kantor').checked,
    wajib_approval_daftar: $('cfg-wajib-approval').checked, updated_at: new Date().toISOString()
  };
  const { error } = await sb.from('pengaturan_kantor').update(payload).eq('id', 1);
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('UBAH_JAM_GPS', `${payload.jam_masuk_batas}-${payload.jam_pulang_minimal}`);
  showToast('Pengaturan jam kerja dan GPS tersimpan', 'success'); await loadAllData();
});

$('kop-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setBusy(true, 'Menyimpan kop dan penandatangan');
  try {
    let logoPath = state.kantor.kop_logo_path || '';
    const lf = $('kop-logo-input').files[0];
    if (lf) logoPath = await uploadPrivateMedia(lf, 'kop-logo', lf.name);
    const payload = {
      kop_judul_absensi: $('kop-judul-absensi').value.trim(), kop_judul_logbook: $('kop-judul-logbook').value.trim(),
      kop_satuan_kerja: $('kop-satuan').value.trim(), kop_unit_kerja: $('kop-unit').value.trim(),
      kop_gedung: $('kop-gedung').value.trim(), nama_sistem: $('kop-sistem').value.trim(),
      ttd_label: $('ttd-label').value.trim(), ttd_jabatan: $('ttd-jabatan').value.trim(),
      ttd_nama: $('ttd-nama').value.trim(), ttd_kota: $('ttd-kota').value.trim(),
      kop_logo_path: logoPath, tampilkan_qr: $('kop-tampilkan-qr').checked, updated_at: new Date().toISOString()
    };
    const { error } = await sb.from('pengaturan_kantor').update(payload).eq('id', 1);
    if (error) throw error;
    $('kop-logo-input').value = '';
    await logAudit('UBAH_KOP_TTD', payload.ttd_nama);
    showToast('Kop surat dan penandatangan tersimpan', 'success'); await loadAllData();
  } catch (err) { showToast(err.message, 'error'); }
  finally { setBusy(false); }
});

$('tugas-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const target = $('tugas-penerima').value;
  setBusy(true, 'Mengirim notifikasi tugas');
  const { error } = await sb.from('tugas_notifikasi').insert({
    pengirim_id: state.session.user.id,
    pengirim_nama: state.profile?.nama_lengkap || 'Mentor/Admin',
    penerima_id: target === 'all' ? null : target,
    judul: $('tugas-judul').value.trim(),
    pesan: $('tugas-pesan').value.trim(),
    prioritas: $('tugas-prioritas').value || 'Normal',
    tenggat: $('tugas-tenggat').value || null
  });
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  await logAudit('KIRIM_TUGAS', target, { judul: $('tugas-judul').value.trim() });
  $('tugas-form').reset();
  showToast('Notifikasi tugas berhasil dikirim', 'success');
  await loadAllData();
});

async function markTugasRead(id) {
  const { error } = await sb.from('tugas_notifikasi').update({ sudah_dibaca: true, dibaca_pada: new Date().toISOString() }).eq('id', id);
  if (error) return showToast(error.message, 'error');
  showToast('Tugas ditandai sudah dibaca', 'success');
  await loadAllData();
}

async function deleteTugas(id) {
  if (!(await showConfirmSheet('Hapus tugas?', 'Tugas notifikasi ini akan dihapus.', 'Ya, Hapus'))) return;
  const { error } = await sb.from('tugas_notifikasi').delete().eq('id', id);
  if (error) return showToast(error.message, 'error');
  showToast('Tugas dihapus', 'success');
  await loadAllData();
}

$('pengumuman-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  setBusy(true, 'Menerbitkan pengumuman');
  const { error } = await sb.from('pengumuman').insert({ judul: $('ann-judul').value.trim(), isi: $('ann-isi').value.trim(), dibuat_oleh: state.session.user.id });
  setBusy(false);
  if (error) return showToast(error.message, 'error');
  $('pengumuman-form').reset(); showToast('Pengumuman diterbitkan', 'success'); await loadAllData();
});

async function deletePengumuman(id) {
  if (!(await showConfirmSheet('Hapus pengumuman?', 'Pengumuman ini akan dihapus.', 'Ya, Hapus'))) return;
  await sb.from('pengumuman').delete().eq('id', id);
  showToast('Pengumuman dihapus', 'success'); await loadAllData();
}

// ==================== LAPORAN & EKSPOR ====================
function getFilteredExportData() {
  const isStaff = state.profile?.role === 'admin' || state.profile?.role === 'mentor';
  const start = $('export-start').value, end = $('export-end').value;
  const targetUser = isStaff ? $('export-peserta').value : state.session.user.id;
  const dayScope = $('export-day-scope')?.value || 'workdays';
  const absSource = isStaff ? state.allAbsensi : state.myAbsensi;
  const logSource = isStaff ? state.allLogbook : state.myLogbook;
  const filterFn = (r) => {
    if (start && r.tanggal < start) return false;
    if (end && r.tanggal > end) return false;
    if (targetUser !== 'all' && r.user_id !== targetUser) return false;
    if (dayScope === 'workdays' && isWeekendDate(r.tanggal)) return false;
    if (dayScope === 'weekend' && !isWeekendDate(r.tanggal)) return false;
    return true;
  };

  const profileMap = {};
  if (state.profile) profileMap[state.profile.id] = state.profile;
  state.allProfiles.forEach((p) => { profileMap[p.id] = p; });
  const singlePeserta = targetUser !== 'all';
  const pesertaLabel = singlePeserta ? (profileMap[targetUser]?.nama_lengkap || state.profile?.nama_lengkap || 'Peserta') : 'Semua Peserta';

  return {
    absensi: absSource.filter(filterFn).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    logbook: logSource.filter(filterFn).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    profileMap,
    meta: {
      startDate: start, endDate: end, pesertaLabel, singlePeserta, dayScope,
      absensiStyle: $('export-absensi-style').value,
      fillWorkdays: $('export-fill-workdays').checked
    }
  };
}

function calcDurasiJam(jamMasuk, jamPulang) {
  if (!jamMasuk || !jamPulang) return '-';
  const diffMs = new Date(jamPulang) - new Date(jamMasuk);
  if (diffMs <= 0 || Number.isNaN(diffMs)) return '-';
  const mins = Math.floor(diffMs / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}j ${String(m).padStart(2, '0')}m`;
}

function renderLaporanPreview() {
  if (!state.session) return;
  const { absensi, logbook, profileMap, meta } = getFilteredExportData();
  const tbody = $('laporan-preview-tbody');
  const mobWrap = $('laporan-preview-mobile');
  if (!tbody) return;

  let rows = absensi;
  if (meta.fillWorkdays && meta.startDate && meta.endDate && window.OjkExport?.expandAllDates) {
    rows = window.OjkExport.expandAllDates(absensi, meta.startDate, meta.endDate, meta.pesertaLabel, meta.dayScope);
  }

  $('laporan-count').textContent = `${rows.length} baris · ${logbook.length} logbook`;
  if (!rows.length) {
    if ($('rep-kpi-hadir')) $('rep-kpi-hadir').textContent = '0';
    if ($('rep-kpi-telat')) $('rep-kpi-telat').textContent = '0';
    if ($('rep-kpi-izin')) $('rep-kpi-izin').textContent = '0';
    if ($('rep-kpi-wk')) $('rep-kpi-wk').textContent = '0';
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:18px; color:var(--ink-muted);">Tidak ada data pada rentang tanggal dan filter ini</td></tr>';
    if (mobWrap) mobWrap.innerHTML = '<div class="state-box">Tidak ada data pada rentang tanggal dan filter ini</div>';
    return;
  }

  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const parsed = rows.map((a, idx) => {
    const p = a.profiles || profileMap[a.user_id] || {};
    const d = new Date(a.tanggal + 'T00:00:00');
    const dayName = DAYS[d.getDay()] || '-';
    const isWk = d.getDay() === 0 || d.getDay() === 6;
    const modeLow = (a.mode_absensi || '').toLowerCase();
    const statLow = (a.status_masuk || '').toLowerCase();
    const isIz = modeLow.includes('izin') || modeLow.includes('sakit') || statLow.includes('izin') || statLow.includes('sakit');
    const rowCls = isWk ? 'row-weekend' : (isIz ? 'row-izin' : 'row-hadir');
    const badgeCls = isWk ? 'badge badge-weekend' : (isIz ? 'badge badge-izin' : `badge ${badgeClass(a.status_masuk)}`);
    const statusLabel = isWk && !a.jam_masuk ? 'Akhir Pekan' : (isIz ? (a.mode_absensi || 'Izin') : (a.status_masuk || '-'));
    const ket = a.catatan || (isWk ? 'Sabtu / Minggu' : '-');
    const durasi = calcDurasiJam(a.jam_masuk, a.jam_pulang);
    return { a, idx, p, dayName, isWk, isIz, rowCls, badgeCls, statusLabel, ket, durasi };
  });

  if ($('rep-kpi-hadir')) $('rep-kpi-hadir').textContent = String(parsed.filter((x) => x.a.status_masuk === 'Tepat Waktu').length);
  if ($('rep-kpi-telat')) $('rep-kpi-telat').textContent = String(parsed.filter((x) => x.a.status_masuk === 'Terlambat').length);
  if ($('rep-kpi-izin')) $('rep-kpi-izin').textContent = String(parsed.filter((x) => x.isIz).length);
  if ($('rep-kpi-wk')) $('rep-kpi-wk').textContent = String(parsed.filter((x) => x.isWk).length);

  tbody.innerHTML = parsed.map(({ a, idx, p, dayName, rowCls, badgeCls, statusLabel, ket, durasi }) => `
    <tr class="${rowCls}" data-detail-date="${escapeHtml(a.tanggal)}" data-detail-uid="${escapeHtml(a.user_id || '')}" style="cursor:pointer;">
      <td style="text-align:center;">${idx + 1}</td>
      <td class="mono">${escapeHtml(a.tanggal)}</td>
      <td>${escapeHtml(dayName)}</td>
      <td>${escapeHtml(p.nama_lengkap || meta.pesertaLabel)}</td>
      <td class="mono">${fmtTimeWIB(a.jam_masuk)}</td>
      <td class="mono">${fmtTimeWIB(a.jam_pulang)}</td>
      <td class="mono">${durasi}</td>
      <td><span class="${badgeCls}">${escapeHtml(statusLabel)}</span></td>
      <td>${escapeHtml(ket)}</td>
    </tr>`).join('');

  if (mobWrap) {
    mobWrap.innerHTML = parsed.map(({ a, p, dayName, rowCls, badgeCls, statusLabel, ket, durasi }) => `
      <button type="button" class="report-mob-card ${rowCls}" data-detail-date="${escapeHtml(a.tanggal)}" data-detail-uid="${escapeHtml(a.user_id || '')}">
        <div class="report-mob-top">
          <div class="report-mob-date">
            <span class="mono">${escapeHtml(a.tanggal)}</span>
            <span class="report-mob-day">${escapeHtml(dayName)}</span>
          </div>
          <span class="${badgeCls}">${escapeHtml(statusLabel)}</span>
        </div>
        <div class="report-mob-mid">
          <span class="report-mob-name">${escapeHtml(p.nama_lengkap || meta.pesertaLabel)}</span>
          <span class="mono report-mob-time">${fmtTimeWIB(a.jam_masuk)} – ${fmtTimeWIB(a.jam_pulang)}${durasi !== '-' ? ` · ${durasi}` : ''}</span>
        </div>
        ${ket && ket !== '-' ? `<div class="report-mob-note">${escapeHtml(ket)}</div>` : ''}
      </button>`).join('');
  }

  document.querySelectorAll('[data-detail-date]').forEach((el) => {
    el.addEventListener('click', () => openDayDetailModal(el.dataset.detailDate, el.dataset.detailUid));
  });
}

function openDayDetailModal(isoDate, userId) {
  const uid = userId || state.session?.user?.id;
  const isStaff = state.profile?.role === 'admin' || state.profile?.role === 'mentor';
  const absList = isStaff ? state.allAbsensi : state.myAbsensi;
  const logList = isStaff ? state.allLogbook : state.myLogbook;
  const abs = absList.find((a) => a.tanggal === isoDate && (!uid || a.user_id === uid));
  const logs = logList.filter((l) => l.tanggal === isoDate && (!uid || l.user_id === uid));

  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dObj = new Date(isoDate + 'T00:00:00');
  const dayName = DAYS[dObj.getDay()] || '';
  const isWk = dObj.getDay() === 0 || dObj.getDay() === 6;

  $('day-detail-title').textContent = `${dayName}, ${isoDate}`;
  $('day-detail-subtitle').textContent = isWk ? 'Akhir pekan' : 'Hari kerja';

  const durasi = abs ? calcDurasiJam(abs.jam_masuk, abs.jam_pulang) : '-';
  const absBlock = abs
    ? `<div class="detail-section">
        <div class="detail-section-label">Presensi</div>
        <div class="detail-stat-grid">
          <div class="detail-stat"><span class="detail-stat-k">Status</span><span class="detail-stat-v">${escapeHtml(abs.status_masuk || abs.mode_absensi || '-')}</span></div>
          <div class="detail-stat"><span class="detail-stat-k">Mode</span><span class="detail-stat-v">${escapeHtml(abs.mode_absensi || '-')}</span></div>
          <div class="detail-stat"><span class="detail-stat-k">Jam datang</span><span class="detail-stat-v mono">${fmtTimeWIB(abs.jam_masuk)}</span></div>
          <div class="detail-stat"><span class="detail-stat-k">Jam pulang</span><span class="detail-stat-v mono">${fmtTimeWIB(abs.jam_pulang)}</span></div>
          <div class="detail-stat"><span class="detail-stat-k">Durasi kerja</span><span class="detail-stat-v mono">${durasi}</span></div>
          <div class="detail-stat"><span class="detail-stat-k">Persetujuan</span><span class="detail-stat-v">${escapeHtml(abs.status_approval || 'Disetujui')}</span></div>
        </div>
        ${abs.catatan ? `<div class="detail-note">Catatan: ${escapeHtml(abs.catatan)}</div>` : ''}
      </div>`
    : `<div class="detail-section">
        <div class="detail-section-label">Presensi</div>
        <div class="detail-empty">${isWk ? 'Hari libur akhir pekan (Sabtu / Minggu)' : 'Belum ada catatan presensi pada tanggal ini'}</div>
      </div>`;

  const logBlock = `<div class="detail-section">
      <div class="detail-section-label">Histori pekerjaan / Logbook (${logs.length})</div>
      ${logs.length
        ? logs.map((l) => `
          <div class="detail-log-item">
            <div class="detail-log-head">
              <span class="detail-log-title">${escapeHtml(l.judul)}</span>
              <span class="badge ${badgeClass(l.status_persetujuan)}">${escapeHtml(l.status_persetujuan || 'Menunggu')}</span>
            </div>
            <div class="detail-log-desc">${escapeHtml(l.deskripsi || '')}</div>
            ${l.unit_kerja ? `<div class="detail-log-meta">Unit ${escapeHtml(l.unit_kerja)}</div>` : ''}
          </div>`).join('')
        : '<div class="detail-empty">Belum ada logbook tercatat pada tanggal ini</div>'}
    </div>`;

  $('day-detail-body').innerHTML = absBlock + logBlock;
  $('day-detail-modal').classList.remove('hidden');
}

$('btn-filter-laporan').addEventListener('click', renderLaporanPreview);
['export-start', 'export-end', 'export-peserta', 'export-absensi-style', 'export-day-scope', 'export-fill-workdays'].forEach((id) => {
  $(id)?.addEventListener('change', renderLaporanPreview);
});

async function runExport(type, format) {
  const { absensi, logbook, profileMap, meta } = getFilteredExportData();
  const records = type === 'absensi' ? absensi : logbook;
  const canExpandEmpty = type === 'absensi' && meta.fillWorkdays && meta.startDate && meta.endDate;
  if (!records.length && !canExpandEmpty) {
    return showToast('Tidak ada data untuk diekspor pada filter ini', 'error');
  }
  setBusy(true, `Menyusun ${format.toUpperCase()} resmi OJK`);
  try {
    const verifCode = window.OjkExport.generateVerificationCode(type === 'absensi' ? 'ABS' : 'LOG');
    const verifyUrl = `${window.location.origin}${window.location.pathname}?verify=${verifCode}`;
    const logoUrl = state.kantor.kop_logo_path ? await getSignedUrl(state.kantor.kop_logo_path) : './logo-ojk.png';

    await sb.from('document_verifications').insert({
      kode: verifCode,
      jenis_dokumen: type === 'absensi'
        ? (meta.absensiStyle === 'ojk' ? 'Daftar Kehadiran Resmi OJK' : 'Daftar Kehadiran Foto Selfie')
        : 'Laporan Kerja Harian (Logbook + Multi-Foto)',
      nama_peserta: meta.pesertaLabel,
      periode: `${meta.startDate || '-'} s.d. ${meta.endDate || '-'}`,
      total_baris: records.length,
      dibuat_oleh: state.session.user.id
    });

    const fullMeta = {
      ...meta, verifCode, verifyUrl, logoUrl,
      filePrefix: `${type === 'absensi' ? (meta.absensiStyle === 'ojk' ? 'Daftar Kehadiran OJK' : 'Absensi Foto OJK') : 'Laporan Kerja OJK'} ${meta.pesertaLabel} ${meta.startDate || ''}`
    };

    if (format === 'xlsx') await window.OjkExport.exportExcel(type, records, profileMap, state.kantor, fullMeta);
    else if (format === 'pdf') await window.OjkExport.exportPdf(type, records, profileMap, state.kantor, fullMeta, getSignedUrl);
    else if (format === 'docx') await window.OjkExport.exportWord(type, records, profileMap, state.kantor, fullMeta, getSignedUrl);

    await logAudit('EKSPOR_DOKUMEN', `${type}.${format}`, { kode: verifCode });
    showToast(`Dokumen ${format.toUpperCase()} terunduh (${verifCode})`, 'success');
  } catch (err) {
    showToast(err.message || 'Gagal mengekspor dokumen', 'error');
  } finally {
    setBusy(false);
  }
}

$('btn-exp-absensi-pdf').addEventListener('click', () => runExport('absensi', 'pdf'));
$('btn-exp-absensi-docx').addEventListener('click', () => runExport('absensi', 'docx'));
$('btn-exp-absensi-xlsx').addEventListener('click', () => runExport('absensi', 'xlsx'));
$('btn-exp-logbook-pdf').addEventListener('click', () => runExport('logbook', 'pdf'));
$('btn-exp-logbook-docx').addEventListener('click', () => runExport('logbook', 'docx'));
$('btn-exp-logbook-xlsx').addEventListener('click', () => runExport('logbook', 'xlsx'));

async function checkQrVerifyQuery() {
  const code = new URLSearchParams(window.location.search).get('verify');
  if (!code) return;
  const { data, error } = await sb.from('document_verifications').select('*').eq('kode', code).single();
  $('verify-doc-body').innerHTML = error || !data
    ? `<p style="color:var(--err-ink);">Kode tidak ditemukan: ${escapeHtml(code)}</p>`
    : `<p>Kode: <span class="mono">${escapeHtml(data.kode)}</span></p><p>Dokumen: ${escapeHtml(data.jenis_dokumen)}</p><p>Peserta: ${escapeHtml(data.nama_peserta)}</p><p>Periode: ${escapeHtml(data.periode)}</p><p>Dicetak: ${fmtDateTimeWIB(data.created_at)} WIB</p>`;
  $('verify-doc-modal').classList.remove('hidden');
}

const isStandalonePWA = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
if (isStandalonePWA()) {
  $('pwa-install-banner')?.classList.add('hidden');
  $('profil-install-card')?.classList.add('hidden');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); state.deferredInstallPrompt = e;
  if (!isStandalonePWA()) {
    $('pwa-install-banner')?.classList.remove('hidden');
    $('btn-install-top')?.classList.remove('hidden');
  }
});
async function handleInstallPWA() {
  if (isStandalonePWA()) return showToast('iTrack sudah terpasang di perangkat Anda', 'success');
  if (!state.deferredInstallPrompt) {
    return showToast('Ketuk ikon Menu browser (⋮) atau Bagikan lalu pilih "Tambahkan ke Layar Utama" / "Install App"', 'info');
  }
  state.deferredInstallPrompt.prompt();
  const res = await state.deferredInstallPrompt.userChoice;
  state.deferredInstallPrompt = null;
  if (res?.outcome === 'accepted') {
    $('pwa-install-banner')?.classList.add('hidden');
    $('btn-install-top')?.classList.add('hidden');
    $('profil-install-card')?.classList.add('hidden');
  }
}
$('btn-install-pwa')?.addEventListener('click', handleInstallPWA);
$('btn-install-top')?.addEventListener('click', handleInstallPWA);
$('btn-install-profil')?.addEventListener('click', handleInstallPWA);

sb.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') $('recovery-modal').classList.remove('hidden');
  else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') loadSessionAndInit();
  else if (event === 'SIGNED_OUT') {
    closeFullScreenCamera();
    $('app-view').classList.add('hidden'); $('auth-view').classList.remove('hidden'); hideSplash();
  }
});

// ==================== KUNCI ZOOM (NON-BLOCKING) & BACK-GESTURE HAPTIC GUARD ====================
function initAppScreenGuards() {
  // Hanya blokir Safari gesture zoom agar scroll touch native tetap 60fps tanpa macet
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());

  let allowExit = false;
  try { history.pushState({ iTrackGuard: true }, '', window.location.href); } catch { /* ignore */ }

  window.addEventListener('popstate', () => {
    if (allowExit) return;

    // 1. Jika kamera full-screen terbuka, tutup kamera dulu
    if (!$('camera-fullscreen-overlay')?.classList.contains('hidden')) {
      closeFullScreenCamera();
      try { history.pushState({ iTrackGuard: true }, '', window.location.href); } catch { /* ignore */ }
      return;
    }

    // 2. Jika ada modal terbuka (selain modal keluar), tutup modal dulu
    const openModal = document.querySelector('.modal-backdrop:not(.hidden):not(#exit-confirm-modal)');
    if (openModal) {
      openModal.classList.add('hidden');
      try { history.pushState({ iTrackGuard: true }, '', window.location.href); } catch { /* ignore */ }
      return;
    }

    // 3. Jika sedang di tab selain beranda saat login, kembali ke beranda
    if (state.session && $('tab-beranda')?.classList.contains('hidden')) {
      switchTab('beranda');
      try { history.pushState({ iTrackGuard: true }, '', window.location.href); } catch { /* ignore */ }
      return;
    }

    // 4. Haptic feedback + dialog konfirmasi keluar aplikasi
    try { navigator.vibrate?.([35, 30, 45]); } catch { /* ignore */ }
    try { history.pushState({ iTrackGuard: true }, '', window.location.href); } catch { /* ignore */ }
    $('exit-confirm-modal')?.classList.remove('hidden');
  });

  $('btn-exit-cancel')?.addEventListener('click', () => {
    $('exit-confirm-modal')?.classList.add('hidden');
  });

  $('btn-exit-confirm')?.addEventListener('click', () => {
    try { navigator.vibrate?.(20); } catch { /* ignore */ }
    allowExit = true;
    $('exit-confirm-modal')?.classList.add('hidden');
    window.close();
    history.go(-2);
  });
}

// ==================== v8.0: KALENDER MULTI-BULAN, SHIFT PROGRESS & SEGMENTED CONTROL ====================
function renderAttendanceCalendar() {
  const grid = $('cal-grid');
  if (!grid) return;
  const today = todayWIB();
  const now = new Date();
  const y = state.calYear != null ? state.calYear : now.getFullYear();
  const m = state.calMonth != null ? state.calMonth : now.getMonth();
  const labelDate = new Date(y, m, 1);
  if ($('cal-month-label')) {
    $('cal-month-label').textContent = labelDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
  }
  const firstDay = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const map = {};
  (state.myAbsensi || []).forEach((a) => { map[a.tanggal] = a; });
  const logDates = new Set((state.myLogbook || []).map((l) => l.tanggal));

  let calHtml = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'].map((d, idx) => `<div class="cal-head${idx === 0 || idx === 6 ? ' cal-head-wk' : ''}">${d}</div>`).join('');
  for (let i = 0; i < firstDay; i++) calHtml += '<div class="cal-day empty"></div>';
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = new Date(y, m, d).getDay();
    const isWk = dow === 0 || dow === 6;
    const rec = map[iso];
    const st = rec?.status_masuk || rec?.mode_absensi || '';
    const stLow = st.toLowerCase();
    let cls = 'cal-day' + (iso === today ? ' today' : '') + (isWk ? ' is-weekend' : '');
    if (st === 'Tepat Waktu') cls += ' st-ok';
    else if (st === 'Terlambat') cls += ' st-late';
    else if (stLow.includes('izin') || stLow.includes('sakit')) cls += ' st-izin';
    const hasLog = logDates.has(iso);
    calHtml += `<button type="button" class="${cls}" data-cal-date="${iso}" title="Lihat detail ${iso}"><span>${d}</span>${hasLog ? '<span class="cal-log-dot" aria-hidden="true"></span>' : ''}</button>`;
  }
  grid.innerHTML = calHtml;
  grid.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => openDayDetailModal(btn.dataset.calDate, state.session?.user?.id));
  });
}

function updateHeroShiftProgress() {
  const fill = $('hero-shift-fill');
  const pctEl = $('hero-shift-pct');
  if (!fill || !pctEl) return;
  const startStr = (state.kantor?.jam_masuk_batas || '08:00').slice(0, 5);
  const endStr = (state.kantor?.jam_pulang_minimal || '16:30').slice(0, 5);
  if ($('hero-shift-start')) $('hero-shift-start').textContent = startStr;
  if ($('hero-shift-end')) $('hero-shift-end').textContent = endStr;

  const [sh, sm] = startStr.split(':').map(Number);
  const [eh, em] = endStr.split(':').map(Number);
  const startM = (sh || 8) * 60 + (sm || 0);
  const endM = Math.max(startM + 30, (eh || 16) * 60 + (em || 30));

  const nowStr = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  const [hh, mm] = nowStr.split(':').map(Number);
  const mins = (hh || 0) * 60 + (mm || 0);
  const pct = Math.max(0, Math.min(100, Math.round(((mins - startM) / (endM - startM)) * 100)));
  fill.style.width = `${pct}%`;
  if (mins < startM) pctEl.textContent = `Jam kerja mulai ${startStr} WIB`;
  else if (mins >= endM) pctEl.textContent = 'Jam kerja selesai (100%)';
  else pctEl.textContent = `${pct}% jam kerja hari ini`;
}

function initV8Interactions() {
  $('btn-cal-prev')?.addEventListener('click', () => {
    const now = new Date();
    if (state.calYear == null) { state.calYear = now.getFullYear(); state.calMonth = now.getMonth(); }
    state.calMonth -= 1;
    if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
    renderAttendanceCalendar();
  });

  $('btn-cal-next')?.addEventListener('click', () => {
    const now = new Date();
    if (state.calYear == null) { state.calYear = now.getFullYear(); state.calMonth = now.getMonth(); }
    state.calMonth += 1;
    if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
    renderAttendanceCalendar();
  });

  const pad2 = (n) => String(n).padStart(2, '0');
  const toIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  document.querySelectorAll('#laporan-quick-range [data-quick-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#laporan-quick-range .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const mode = btn.dataset.quickRange;
      const now = new Date();
      let s, e;
      if (mode === 'month') {
        s = new Date(now.getFullYear(), now.getMonth(), 1);
        e = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      } else if (mode === 'prev-month') {
        s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        e = new Date(now.getFullYear(), now.getMonth(), 0);
      } else if (mode === 'week') {
        const dow = now.getDay() || 7;
        s = new Date(now); s.setDate(now.getDate() - (dow - 1));
        e = new Date(s); e.setDate(s.getDate() + 6);
      } else {
        e = new Date(now);
        s = new Date(now); s.setDate(now.getDate() - 6);
      }
      if ($('export-start')) $('export-start').value = toIso(s);
      if ($('export-end')) $('export-end').value = toIso(e);
      renderLaporanPreview();
    });
  });

  document.querySelectorAll('[data-seg-for]').forEach((group) => {
    const targetId = group.dataset.segFor;
    group.querySelectorAll('[data-seg-val]').forEach((btn) => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        const sel = $(targetId);
        if (sel) {
          sel.value = btn.dataset.segVal;
          sel.dispatchEvent(new Event('change'));
        }
      });
    });
  });

  updateHeroShiftProgress();
  setInterval(updateHeroShiftProgress, 60000);
  initV85Features();
}

// ==================== v8.5: NOTIF POPUP + COUNTER, PROFIL PERFORMA, ID CARD PNG, KOREKSI PULANG, DARK MODE, DISIPLIN ====================
function buildAdminDisciplineHtml(pesertaAktif) {
  const ym = todayWIB().slice(0, 7);
  const rows = (pesertaAktif || []).map((p) => {
    const abs = (state.allAbsensi || []).filter((a) => a.user_id === p.id && a.tanggal.startsWith(ym));
    const ok = abs.filter((a) => a.status_masuk === 'Tepat Waktu').length;
    const late = abs.filter((a) => a.status_masuk === 'Terlambat').length;
    const izin = abs.filter((a) => (a.status_masuk || a.mode_absensi || '').toLowerCase().includes('izin') || (a.status_masuk || '').toLowerCase().includes('sakit')).length;
    const totalHadir = ok + late;
    const pct = totalHadir ? Math.round((ok / totalHadir) * 100) : 0;
    return { p, ok, late, izin, totalHadir, pct };
  }).sort((a, b) => b.pct - a.pct || b.ok - a.ok);

  if (!rows.length) return '<div class="field-hint">Belum ada data kedisiplinan bulan ini</div>';
  return rows.map((r) => `
    <div class="live-board-row">
      <div class="live-board-user">
        <div class="live-board-name">${escapeHtml(r.p.nama_lengkap)}</div>
        <div class="live-board-unit">Tepat ${r.ok} · Telat ${r.late} · Izin ${r.izin}</div>
      </div>
      <div class="live-board-status">
        <span class="badge ${r.pct >= 80 ? 'badge-ok' : r.pct >= 50 ? 'badge-warn' : 'badge-neutral'}">${r.totalHadir ? `${r.pct}%` : '-'}</span>
      </div>
    </div>`).join('');
}

function renderProfilExtras() {
  const today = todayWIB();
  const ym = today.slice(0, 7);
  const monthAbs = (state.myAbsensi || []).filter((a) => a.tanggal.startsWith(ym));
  const ok = monthAbs.filter((a) => a.status_masuk === 'Tepat Waktu').length;
  const late = monthAbs.filter((a) => a.status_masuk === 'Terlambat').length;
  const totalHadir = ok + late;
  const pct = totalHadir ? Math.round((ok / totalHadir) * 100) : 0;

  let totalMins = 0;
  monthAbs.forEach((a) => {
    if (a.jam_masuk && a.jam_pulang) {
      const diff = new Date(a.jam_pulang) - new Date(a.jam_masuk);
      if (diff > 0) totalMins += Math.floor(diff / 60000);
    }
  });
  const totalHours = Math.round(totalMins / 60);
  const logAcc = (state.myLogbook || []).filter((l) => l.tanggal.startsWith(ym) && l.status_persetujuan === 'Disetujui').length;

  if ($('prof-perf-ontime')) $('prof-perf-ontime').textContent = `${pct}%`;
  if ($('prof-perf-hours')) $('prof-perf-hours').textContent = `${totalHours}j`;
  if ($('prof-perf-logs')) $('prof-perf-logs').textContent = String(logAcc);

  const sDate = state.profile?.tanggal_mulai || '';
  const eDate = state.profile?.tanggal_selesai || '';
  if ($('idcard-period')) {
    $('idcard-period').textContent = sDate && eDate ? `${sDate.slice(5)} s.d. ${eDate.slice(5)}` : 'Periode aktif';
  }

  // v8.7: Sinkronkan Header Profil Mobile-Native & ID Card Vertikal Resmi OJK DIY
  const p = state.profile || {};
  const roleLabel = p.role === 'admin' ? 'ADMIN' : p.role === 'mentor' ? 'MENTOR' : 'INTERN';
  const emailVal = p.email || state.session?.user?.email || '-';
  if ($('profil-role-pill')) $('profil-role-pill').textContent = `${roleLabel} · ${p.status_pendaftaran === 'Disetujui' || p.role === 'admin' ? 'Aktif' : 'Menunggu'}`;
  if ($('profil-hero-name')) $('profil-hero-name').textContent = p.nama_lengkap || 'Peserta Magang';
  if ($('profil-hero-sub')) $('profil-hero-sub').textContent = [p.instansi, p.unit_kerja ? `Unit ${p.unit_kerja}` : ''].filter(Boolean).join(' · ') || 'Kantor OJK DIY';
  if ($('profil-hero-email')) $('profil-hero-email').textContent = emailVal;
  if ($('profil-hero-avatar') && $('idcard-avatar')) {
    $('profil-hero-avatar').innerHTML = $('idcard-avatar').innerHTML;
  }

  if ($('idcard-status')) $('idcard-status').textContent = roleLabel;
  if ($('idcard-ribbon-top')) $('idcard-ribbon-top').textContent = p.unit_kerja ? `Internship · ${p.unit_kerja}` : 'Internship';
  if ($('idcard-id-no')) $('idcard-id-no').textContent = p.nim || p.id?.slice(0, 8).toUpperCase() || '-';
  if ($('idcard-email')) $('idcard-email').textContent = emailVal;
  if ($('idcard-phone')) $('idcard-phone').textContent = p.no_hp || '-';
  renderIdCardBarcode(p.nim || p.id || 'OJK-DIY-INTERN');
  if ($('koreksi-jam-pulang') && state.kantor?.jam_pulang_minimal) {
    $('koreksi-jam-pulang').value = state.kantor.jam_pulang_minimal.slice(0, 5);
  }
}

function buildBarcodePattern(seedText) {
  const str = String(seedText || 'OJKDIY').trim();
  const bars = [2, 1, 2, 1, 1, 2]; // start guard
  for (let i = 0; i < Math.max(str.length, 12); i++) {
    const code = str.charCodeAt(i % str.length) + i * 7;
    bars.push((code % 3) + 1);
    bars.push(((code >> 2) % 2) + 1);
    bars.push(((code >> 3) % 3) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 1, 2, 2); // end guard
  return bars;
}

function renderIdCardBarcode(seedText) {
  const el = $('idcard-barcode');
  if (!el) return;
  const bars = buildBarcodePattern(seedText);
  let x = 0;
  const rects = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${w}" height="44" fill="#1E293B"/>`);
    x += w;
  });
  el.innerHTML = `<svg viewBox="0 0 ${x} 44" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${rects.join('')}</svg>`;
}

function updateNotifCounterAndPopup() {
  const unreadTugas = (state.myTugas || []).filter((t) => !t.sudah_dibaca && t.penerima_id === state.session?.user?.id);
  const recentAnn = (state.pengumuman || []).slice(0, 5);
  const count = unreadTugas.length + recentAnn.length;

  const badge = $('notif-badge-count');
  const dot = $('notif-dot');
  if (dot) dot.classList.add('hidden');
  if (badge) {
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count === 0);
  }

  // Kirim browser notification otomatis untuk tugas baru yang belum pernah di-notify di perangkat ini
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && unreadTugas.length) {
    const notifiedKey = 'itrack_notified_tugas';
    let notifiedIds = [];
    try { notifiedIds = JSON.parse(localStorage.getItem(notifiedKey) || '[]'); } catch { notifiedIds = []; }
    const fresh = unreadTugas.filter((t) => !notifiedIds.includes(t.id));
    if (fresh.length) {
      const top = fresh[0];
      sendDeviceNotification(`Tugas Baru: ${top.judul}`, `${top.pesan || 'Buka iTrack untuk detail tugas.'}`);
      localStorage.setItem(notifiedKey, JSON.stringify([...notifiedIds, ...fresh.map((t) => t.id)].slice(-50)));
    }
  }
}

async function sendDeviceNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.showNotification) {
      await reg.showNotification(title, { body, icon: './logo-app.png', badge: './logo-app.png', tag: 'itrack-notif' });
    } else {
      new Notification(title, { body, icon: './logo-app.png' });
    }
  } catch { /* ignore */ }
}

async function requestBrowserNotifPermission() {
  if (typeof Notification === 'undefined') {
    return showToast('Perangkat atau browser ini belum mendukung notifikasi sistem', 'error');
  }
  const res = await Notification.requestPermission();
  updateNotifPermissionUI();
  if (res === 'granted') {
    showToast('Notifikasi perangkat aktif', 'success');
    sendDeviceNotification('Notifikasi iTrack Aktif', 'Anda akan menerima pengingat tugas dan presensi Kantor OJK DIY.');
  } else {
    showToast('Izin notifikasi ditolak. Anda bisa mengaktifkannya lewat pengaturan browser', 'error');
  }
}

function updateNotifPermissionUI() {
  const granted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
  const pushBar = $('notif-push-bar');
  if (pushBar) pushBar.classList.toggle('hidden', granted);
  const permTxt = $('notif-perm-status');
  const permBtn = $('btn-enable-notif-profil');
  if (permTxt) permTxt.textContent = granted ? 'Notifikasi perangkat sudah aktif' : 'Terima peringatan tugas dan pengingat di HP';
  if (permBtn) {
    permBtn.textContent = granted ? 'Aktif' : 'Aktifkan';
    permBtn.disabled = granted;
  }
}

function openNotifCenterModal() {
  const listEl = $('notif-modal-list');
  if (!listEl) return;
  updateNotifPermissionUI();

  const tugasItems = (state.myTugas || []).slice(0, 10).map((t) => {
    const unread = !t.sudah_dibaca && t.penerima_id === state.session?.user?.id;
    return `<div class="notif-item ${unread ? 'is-unread' : ''}">
      <div class="notif-item-head">
        <span class="notif-item-title">${escapeHtml(t.judul)}</span>
        <span class="badge ${unread ? 'badge-brand' : 'badge-ok'}">${unread ? 'Baru' : 'Dibaca'}</span>
      </div>
      <div class="notif-item-body">${escapeHtml(t.pesan)}</div>
      <div class="notif-item-foot">
        <span class="mono">${escapeHtml(t.pengirim_nama || 'Mentor')}${t.tenggat ? ` · Tenggat ${escapeHtml(t.tenggat)}` : ''}</span>
        ${unread ? `<button type="button" class="btn btn-primary btn-sm" style="min-height:28px; padding:2px 10px; font-size:11px;" data-action="mark-tugas-read" data-id="${escapeHtml(t.id)}">Tandai dibaca</button>` : ''}
      </div>
    </div>`;
  });

  const annItems = (state.pengumuman || []).slice(0, 8).map((p) => `
    <div class="notif-item">
      <div class="notif-item-head">
        <span class="notif-item-title">${escapeHtml(p.judul)}</span>
        <span class="badge badge-neutral">Pengumuman</span>
      </div>
      <div class="notif-item-body">${escapeHtml(p.isi)}</div>
      <div class="notif-item-foot"><span class="mono">${fmtDateTimeWIB(p.created_at)}</span></div>
    </div>`);

  const all = [...tugasItems, ...annItems];
  listEl.innerHTML = all.length ? all.join('') : '<div class="detail-empty">Belum ada notifikasi baru</div>';
  $('notif-modal-sub').textContent = `${tugasItems.length} tugas · ${annItems.length} pengumuman`;
  $('notif-modal').classList.remove('hidden');
}

async function downloadVirtualIdCard() {
  const p = state.profile || {};
  const W = 756, H = 1288;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const roundRectPath = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // Latar putih kartu berbingkai tipis
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(4, 4, W - 8, H - 8, 42);
  ctx.fill();
  ctx.save();
  roundRectPath(4, 4, W - 8, H - 8, 42);
  ctx.clip();

  // Header blok merah marun OJK (#7F1616)
  ctx.fillStyle = '#7F1616';
  ctx.fillRect(0, 0, W, 214);

  // Logo OJK putih (kiri)
  const loadImg = (src) => new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

  const logoImg = await loadImg('./logo-ojk.png');
  if (logoImg) {
    const tmp = document.createElement('canvas');
    tmp.width = logoImg.naturalWidth || 300;
    tmp.height = logoImg.naturalHeight || 100;
    const tctx = tmp.getContext('2d');
    tctx.filter = 'brightness(0) invert(1)';
    tctx.drawImage(logoImg, 0, 0);
    const lh = 94;
    const lw = Math.round((tmp.width / tmp.height) * lh);
    ctx.drawImage(tmp, 52, 60, lw, lh);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('OJK', 56, 126);
  }

  // Role teks (kanan)
  const roleLabel = p.role === 'admin' ? 'ADMIN' : p.role === 'mentor' ? 'MENTOR' : 'INTERN';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 52px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(roleLabel, W - 54, 128);
  ctx.textAlign = 'left';

  // Foto profil portrait 3:4 berbingkai merah marun
  const px = (W - 336) / 2, py = 276, pw = 336, ph = 420;
  ctx.fillStyle = '#E2E8F0';
  roundRectPath(px, py, pw, ph, 32);
  ctx.fill();

  const avatarImgEl = $('idcard-avatar')?.querySelector('img');
  const avatarImg = avatarImgEl?.src ? await loadImg(avatarImgEl.src) : null;
  if (avatarImg) {
    ctx.save();
    roundRectPath(px, py, pw, ph, 32);
    ctx.clip();
    const scale = Math.max(pw / avatarImg.naturalWidth, ph / avatarImg.naturalHeight);
    const dw = avatarImg.naturalWidth * scale;
    const dh = avatarImg.naturalHeight * scale;
    ctx.drawImage(avatarImg, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    const initials = (p.nama_lengkap || 'OJ').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    ctx.fillStyle = '#475569';
    ctx.font = '800 96px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(initials, W / 2, py + ph / 2 + 34);
  }
  ctx.strokeStyle = '#7F1616';
  ctx.lineWidth = 9;
  roundRectPath(px, py, pw, ph, 32);
  ctx.stroke();

  // Nama peserta besar navy
  ctx.fillStyle = '#0F1F38';
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((p.nama_lengkap || 'Nama Peserta').slice(0, 26), W / 2, 774);

  // 2 Pita kuning khas OJK DIY
  const topRibbon = p.unit_kerja ? `Internship · ${p.unit_kerja}` : 'Internship';
  const botRibbon = 'OJK Daerah Istimewa Yogyakarta';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  const tw1 = ctx.measureText(topRibbon).width + 44;
  const tw2 = ctx.measureText(botRibbon).width + 48;
  ctx.fillStyle = '#F4D03F';
  ctx.fillRect((W - tw1) / 2, 796, tw1, 42);
  ctx.fillRect((W - tw2) / 2, 838, tw2, 44);
  ctx.fillStyle = '#0F1F38';
  ctx.fillText(topRibbon, W / 2, 826);
  ctx.fillText(botRibbon, W / 2, 868);

  // Blok info ID No / Email / Phone
  ctx.textAlign = 'left';
  const infoRows = [
    ['ID No', p.nim || p.id?.slice(0, 8).toUpperCase() || '-'],
    ['Email', p.email || state.session?.user?.email || '-'],
    ['Phone', p.no_hp || '-']
  ];
  let iy = 946;
  infoRows.forEach(([k, v]) => {
    ctx.fillStyle = '#0F1F38';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, 64, iy);
    ctx.fillText(':', 200, iy);
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(v).slice(0, 30), 228, iy);
    iy += 48;
  });

  // Barcode vertikal
  const bars = buildBarcodePattern(p.nim || p.id || 'OJK-DIY-INTERN');
  const totalUnits = bars.reduce((s, n) => s + n, 0);
  const bcW = 420, bcH = 96;
  const bcX = (W - bcW) / 2, bcY = 1094;
  const unitW = bcW / totalUnits;
  let cx = bcX;
  ctx.fillStyle = '#1E293B';
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) ctx.fillRect(cx, bcY, w * unitW, bcH);
    cx += w * unitW;
  });

  // Alamat footer
  ctx.fillStyle = '#0F1F38';
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Jl. Jendral Sudirman No. 22', W / 2, 1246);

  ctx.restore();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 6;
  roundRectPath(4, 4, W - 8, H - 8, 42);
  ctx.stroke();

  const a = document.createElement('a');
  a.download = `ID Card Magang OJK - ${p.nama_lengkap || 'Peserta'}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  showToast('ID Card Magang OJK DIY berhasil disimpan', 'success');
}

function initV85Features() {
  // 1. Dark mode restore & toggle
  const savedTheme = localStorage.getItem('itrack_theme') || 'light';
  document.documentElement.dataset.theme = savedTheme;
  const darkToggle = $('toggle-dark-mode');
  if (darkToggle) {
    darkToggle.checked = savedTheme === 'dark';
    darkToggle.addEventListener('change', () => {
      const next = darkToggle.checked ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('itrack_theme', next);
    });
  }

  // 2. Notification permission buttons
  updateNotifPermissionUI();
  $('btn-enable-notif-modal')?.addEventListener('click', requestBrowserNotifPermission);
  $('btn-enable-notif-profil')?.addEventListener('click', requestBrowserNotifPermission);

  // 3. Download Virtual ID Card PNG
  $('btn-download-idcard')?.addEventListener('click', downloadVirtualIdCard);

  // 4. Auto-preview foto profil saat dipilih lewat avatar ID card / header profil
  $('prof-avatar-input')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const imgHtml = `<img src="${url}" alt="Avatar" />`;
    if ($('profil-hero-avatar')) $('profil-hero-avatar').innerHTML = imgHtml;
    if ($('idcard-avatar')) $('idcard-avatar').innerHTML = imgHtml;
    showToast('Foto profil siap. Ketuk "Simpan perubahan profil" untuk menyimpan', 'success');
  });

  // 4b. Tombol Keluar dari tab Profil (Mobile-Native)
  $('btn-logout-profil')?.addEventListener('click', () => {
    $('btn-logout')?.click();
  });

  // 5. Delegation tombol Ajukan Koreksi Lupa Pulang
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="koreksi-pulang"]');
    if (!btn) return;
    $('koreksi-absen-id').value = btn.dataset.id;
    $('koreksi-absen-date').value = btn.dataset.date;
    $('koreksi-tanggal-label').textContent = `Tanggal ${btn.dataset.date}`;
    $('koreksi-alasan').value = '';
    $('koreksi-pulang-modal').classList.remove('hidden');
  });

  // 6. Submit koreksi lupa absen pulang
  $('koreksi-pulang-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('koreksi-absen-id').value;
    const tgl = $('koreksi-absen-date').value;
    const jam = $('koreksi-jam-pulang').value;
    const alasan = $('koreksi-alasan').value.trim();
    if (!jam || !alasan) return showToast('Isi jam pulang dan alasan terlebih dahulu', 'error');
    setBusy(true, 'Mengirim pengajuan koreksi pulang');
    try {
      const existing = state.myAbsensi.find((a) => a.id === id);
      const mergedNote = [existing?.catatan, `[Koreksi Pulang] ${alasan}`].filter(Boolean).join(' · ');
      const { error } = await sb.from('absensi').update({
        jam_pulang: `${tgl}T${jam}:00+07:00`,
        catatan: mergedNote,
        status_approval: 'Menunggu'
      }).eq('id', id);
      if (error) throw error;
      await logAudit('KOREKSI_ABSEN_PULANG', tgl, { jam, alasan });
      $('koreksi-pulang-modal').classList.add('hidden');
      showToast('Pengajuan koreksi jam pulang terkirim ke Admin', 'success');
      await loadAllData();
    } catch (err) {
      showToast(err.message || 'Gagal mengirim koreksi pulang', 'error');
    } finally {
      setBusy(false);
    }
  });

  // 7. v9.0: Default tanggal izin = hari ini
  if ($('absensi-izin-mulai') && !$('absensi-izin-mulai').value) $('absensi-izin-mulai').value = todayWIB();
  if ($('absensi-izin-selesai') && !$('absensi-izin-selesai').value) $('absensi-izin-selesai').value = todayWIB();

  // 8. v9.0: Admin Edit Profil Peserta
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="admin-edit-peserta"]');
    if (!btn) return;
    const p = state.allProfiles.find((x) => x.id === btn.dataset.id);
    if (!p) return;
    $('admin-edit-id').value = p.id;
    $('admin-edit-peserta-email').textContent = p.email || '-';
    $('admin-edit-nama').value = p.nama_lengkap || '';
    $('admin-edit-nim').value = p.nim_nis || p.nim || '';
    $('admin-edit-hp').value = p.no_hp || '';
    $('admin-edit-instansi').value = p.asal_instansi || p.instansi || '';
    $('admin-edit-jurusan').value = p.jurusan || '';
    $('admin-edit-pembimbing').value = p.pembimbing_kampus || '';
    $('admin-edit-mulai').value = p.tanggal_mulai || '';
    $('admin-edit-selesai').value = p.tanggal_selesai || '';
    const unitSel = $('admin-edit-unit');
    if (unitSel && $('prof-unit')) {
      unitSel.innerHTML = $('prof-unit').innerHTML;
      unitSel.value = p.unit_kerja || '';
    }
    $('admin-edit-peserta-modal').classList.remove('hidden');
  });

  $('admin-edit-peserta-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('admin-edit-id').value;
    if (!id) return;
    setBusy(true, 'Menyimpan profil peserta');
    try {
      const payload = {
        nama_lengkap: $('admin-edit-nama').value.trim(),
        nim_nis: $('admin-edit-nim').value.trim(),
        no_hp: $('admin-edit-hp').value.trim(),
        asal_instansi: $('admin-edit-instansi').value.trim(),
        jurusan: $('admin-edit-jurusan').value.trim(),
        unit_kerja: $('admin-edit-unit').value,
        pembimbing_kampus: $('admin-edit-pembimbing').value.trim(),
        tanggal_mulai: $('admin-edit-mulai').value || null,
        tanggal_selesai: $('admin-edit-selesai').value || null
      };
      const { error } = await sb.from('profiles').update(payload).eq('id', id);
      if (error) throw error;
      await logAudit('ADMIN_EDIT_PROFIL', id, { nama: payload.nama_lengkap, unit: payload.unit_kerja });
      $('admin-edit-peserta-modal').classList.add('hidden');
      showToast('Profil peserta berhasil diperbarui', 'success');
      await loadAllData();
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui profil peserta', 'error');
    } finally {
      setBusy(false);
    }
  });
}

function showConfirmSheet(title, msg, okLabel = 'Ya, Lanjutkan') {
  return new Promise((resolve) => {
    const modal = $('confirm-sheet-modal');
    if (!modal) return resolve(window.confirm(msg));
    $('confirm-sheet-title').textContent = title || 'Konfirmasi';
    $('confirm-sheet-msg').textContent = msg || '';
    const okBtn = $('btn-confirm-sheet-ok');
    const cancelBtn = $('btn-confirm-sheet-cancel');
    okBtn.textContent = okLabel;
    modal.classList.remove('hidden');

    const cleanup = (val) => {
      modal.classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      resolve(val);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
  });
}

initV8Interactions();
// ==================== v10.0: LOGBOOK 5x/HARI, KOMPRESI HD, DRAFT, HAPTIC, IZIN WORKDAYS & AUTO-UPDATE ====================
function compressImageHD(file, maxSide = 1600, quality = 0.86) {
  return new Promise((resolve) => {
    if (!file || !file.type?.startsWith('image/')) return resolve(file);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { naturalWidth: w, naturalHeight: h } = img;
      if (w <= maxSide && h <= maxSide && file.size <= 450 * 1024) return resolve(file);
      const ratio = Math.min(1, maxSide / Math.max(w, h));
      const cw = Math.round(w * ratio);
      const ch = Math.round(h * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cw, ch);
      canvas.toBlob((blob) => {
        if (!blob) return resolve(file);
        resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
      }, 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

function updateLogbookDailyQuota() {
  const el = $('logbook-daily-quota');
  if (!el) return;
  const tgl = $('logbook-tanggal')?.value || todayWIB();
  const count = (state.myLogbook || []).filter((l) => l.tanggal === tgl).length;
  el.textContent = `${count}/5`;
  el.className = `badge mono ${count >= 5 ? 'badge-err' : count >= 3 ? 'badge-warn' : 'badge-neutral'}`;
}

function updateIzinWorkdaysInfo() {
  const info = $('izin-workdays-info');
  if (!info) return;
  const s = $('absensi-izin-mulai')?.value || todayWIB();
  const e = $('absensi-izin-selesai')?.value || s;
  if (e < s) {
    info.textContent = 'Tanggal selesai harus setelah tanggal mulai';
    return;
  }
  let total = 0, workdays = 0;
  const cur = new Date(s + 'T00:00:00');
  const end = new Date(e + 'T00:00:00');
  while (cur <= end && total < 31) {
    total++;
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) workdays++;
    cur.setDate(cur.getDate() + 1);
  }
  const wk = total - workdays;
  info.textContent = `${workdays} hari kerja efektif${wk > 0 ? ` (${wk} hari akhir pekan)` : ''}`;
}

function initV10Features() {
  // 1. Haptic tap feedback ringan pada tombol navigasi & kontrol segmen
  document.addEventListener('click', (e) => {
    if (e.target.closest('.bottom-nav-btn, .bottom-nav-fab, .seg-btn, .quick-chip, .quick-tile')) {
      try { navigator.vibrate?.(8); } catch { /* ignore */ }
    }
  });

  // 2. Mascot SVG interaktif di Beranda
  $('home-wave-mascot')?.addEventListener('click', () => {
    try { navigator.vibrate?.(10); } catch { /* ignore */ }
    const today = todayWIB();
    const abs = (state.myAbsensi || []).find((a) => a.tanggal === today);
    const logs = (state.myLogbook || []).filter((l) => l.tanggal === today).length;
    const msg = abs?.jam_masuk
      ? `Halo ${state.profile?.nama_lengkap || 'Peserta'}! Presensi hari ini tercatat (${fmtTimeWIB(abs.jam_masuk)}) · Logbook: ${logs}/5.`
      : `Halo ${state.profile?.nama_lengkap || 'Peserta'}! Jangan lupa absen masuk dan isi logbook hari ini ya.`;
    showToast(msg, 'success');
  });

  // 3. Quick Chips Template Logbook
  document.querySelectorAll('#logbook-quick-chips .quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if ($('logbook-judul') && !$('logbook-judul').value.trim()) $('logbook-judul').value = chip.dataset.chipTitle || '';
      if ($('logbook-deskripsi') && !$('logbook-deskripsi').value.trim()) $('logbook-deskripsi').value = chip.dataset.chipDesc || '';
      localStorage.setItem('itrack_logbook_draft', JSON.stringify({
        judul: $('logbook-judul')?.value || '',
        deskripsi: $('logbook-deskripsi')?.value || ''
      }));
    });
  });

  // 4. Auto-Save Draft Logbook di localStorage
  const draftKey = 'itrack_logbook_draft';
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (saved && !$('logbook-edit-id')?.value) {
      if ($('logbook-judul') && !saved.judul === false) $('logbook-judul').value = saved.judul;
      if ($('logbook-deskripsi') && saved.deskripsi) $('logbook-deskripsi').value = saved.deskripsi;
    }
  } catch { /* ignore */ }

  ['logbook-judul', 'logbook-deskripsi'].forEach((id) => {
    $(id)?.addEventListener('input', () => {
      if ($('logbook-edit-id')?.value) return;
      localStorage.setItem(draftKey, JSON.stringify({
        judul: $('logbook-judul')?.value || '',
        deskripsi: $('logbook-deskripsi')?.value || ''
      }));
    });
  });
  $('logbook-form')?.addEventListener('submit', () => {
    localStorage.removeItem(draftKey);
  });
  $('logbook-tanggal')?.addEventListener('change', updateLogbookDailyQuota);

  // 5. Kalkulasi hari kerja efektif pada form Izin
  $('absensi-izin-mulai')?.addEventListener('change', updateIzinWorkdaysInfo);
  $('absensi-izin-selesai')?.addEventListener('change', updateIzinWorkdaysInfo);
  updateIzinWorkdaysInfo();
  updateLogbookDailyQuota();

  // 6. Auto-Update Banner saat Service Worker baru terpasang
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (document.getElementById('sw-update-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'sw-update-bar';
      bar.className = 'sw-update-bar';
      bar.innerHTML = '<span>Pembaruan iTrack tersedia</span><button type="button" class="btn btn-primary btn-sm" onclick="location.reload()">Muat ulang</button>';
      document.body.appendChild(bar);
    });
  }
}

initV10Features();
initAppScreenGuards();
initSwipeToAbsen();
startClock();
checkQrVerifyQuery();
loadSessionAndInit();
