'use strict';
/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const DAY = 864e5;
const dk = (t = Date.now()) => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); };
const prevDay = t => { const d = new Date(t); d.setDate(d.getDate() - 1); d.setHours(0,0,0,0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); d.setHours(0,0,0,0); return d.getTime(); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const norm = s => String(s).toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let p = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j-1] + 1, p[j-1] + (a[i-1] === b[j-1] ? 0 : 1)); p = c; }
  return p[n];
}

/* ================= course ================= */
const UNITS = [], NODES = [];
const NODE_TYPES = [
  { t: 'vocab',   icon: '📚', name: 'Từ vựng',        desc: 'Học 6 từ mới: thẻ từ, nghe, chọn nghĩa, ghép cặp và viết.', xp: 15 },
  { t: 'grammar', icon: '✏️', name: 'Ngữ pháp & câu', desc: 'Học một điểm ngữ pháp, điền từ và tự xếp câu hoàn chỉnh.', xp: 15 },
  { t: 'skills',  icon: '🎧', name: 'Nghe & nói',     desc: 'Nghe chọn từ, nghe chép, nghe xếp câu và luyện phát âm.', xp: 15 },
  { t: 'test',    icon: '🏆', name: 'Kiểm tra',       desc: 'Bài tổng hợp cả bài học. Đạt 3 sao để chứng tỏ bạn đã nắm vững!', xp: 20 },
];
COURSE.forEach((lv, li) => lv.units.forEach(u => {
  u.level = lv; u.li = li; u.n = UNITS.length + 1;
  u.W = u.words.map(w => ({ en: w[0], vi: w[1], ipa: w[2], ex: w[3], exVi: w[4], unit: u.id }));
  UNITS.push(u);
  NODE_TYPES.forEach(nt => NODES.push({ ...nt, id: u.id + '-' + nt.t, u, idx: NODES.length }));
}));
const ALLW = UNITS.flatMap(u => u.W);

/* ================= state ================= */
const KEY = 'myenglish2';
function freshDB() {
  return { v: 2, onboarded: false,
    profile: { name: '', goal: 'talk', start: 0, dailyXP: 30, created: Date.now() },
    progress: {}, xp: {}, totalXP: 0, cards: {}, badges: {}, quests: null,
    stats: { lessons: 0, perfect: 0, speakN: 0, speakSum: 0, reviews: 0, bestStreak: 0, challengeBest: 0, timeMs: 0 },
    settings: { voice: '', rate: 0.9, sound: true, theme: 'auto' } };
}
function loadDB() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 2) { const f = freshDB(); return { ...f, ...d, stats: { ...f.stats, ...d.stats }, settings: { ...f.settings, ...d.settings }, profile: { ...f.profile, ...d.profile } }; } } catch (e) {}
  const d = freshDB();
  try { // chuyển dữ liệu từ bản cũ
    const o = JSON.parse(localStorage.getItem('myenglish'));
    if (o && o.words) o.words.forEach(w => { if (w.tag !== 'basic' || !w.isNew) d.cards[norm(w.en)] = { en: w.en, vi: w.vi, ipa: w.ipa || '', ex: w.ex || '', exVi: '', unit: 'my', own: true, ease: w.ease || 2.5, interval: w.interval || 0, reps: w.reps || 0, due: w.due || 0, isNew: !!w.isNew, wrong: 0 }; });
    if (o && o.settings) { d.settings.voice = o.settings.voice || ''; d.settings.rate = o.settings.rate || 0.9; }
  } catch (e) {}
  return d;
}
let db = loadDB();
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }

/* ================= theme ================= */
function applyTheme() { const t = db.settings.theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }
applyTheme();

/* ================= sound & speech ================= */
let AC = null;
function tone(freqs, dur = .11, type = 'sine', vol = .16) {
  if (!db.settings.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    freqs.forEach((f, i) => {
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * dur;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur * 1.8);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur * 2);
    });
  } catch (e) {}
}
const SFX = { ok: () => tone([660, 990], .09), bad: () => tone([300, 200], .14, 'triangle', .2), tap: () => tone([1200], .03, 'sine', .05), win: () => tone([523, 659, 784, 1046, 1318], .1), match: () => tone([880], .06) };

let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en')); } catch (e) {} }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function say(text, rate) {
  if (!('speechSynthesis' in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = rate || db.settings.rate;
  const v = voices.find(v => v.name === db.settings.voice); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-say]'); if (a) { e.stopPropagation(); say(a.dataset.say); }
  const b = e.target.closest('[data-slow]'); if (b) { e.stopPropagation(); say(b.dataset.slow, .55); }
});

/* speech recognition */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function wordScore(target, said) {
  const t = norm(target).split(' '), s = norm(said).split(' ');
  const dp = Array(t.length + 1).fill(0).map(() => Array(s.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--) for (let j = s.length - 1; j >= 0; j--)
    dp[i][j] = t[i] === s[j] ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
  const ok = new Set(); let i = 0, j = 0;
  while (i < t.length && j < s.length) { if (t[i] === s[j]) { ok.add(i); i++; j++; } else if (dp[i+1][j] >= dp[i][j+1]) i++; else j++; }
  return { score: Math.round(ok.size / t.length * 100), ok, words: t };
}
const markedHtml = r => r.words.map((w, i) => `<span class="${r.ok.has(i) ? 'g' : 'r'}">${esc(w)}</span>`).join(' ');
function listenMic(target, btn, hint, onDone) {
  if (!SR) { hint.textContent = 'Trình duyệt chưa hỗ trợ nhận giọng nói — hãy dùng Chrome hoặc Safari.'; return; }
  if (rec) { rec.stop(); return; }
  speechSynthesis.cancel();
  rec = new SR(); rec.lang = 'en-US'; rec.maxAlternatives = 5; rec.interimResults = false;
  let got = false;
  btn.classList.add('on'); hint.textContent = 'Đang nghe… hãy đọc to và rõ';
  rec.onresult = e => {
    got = true;
    let best = null;
    for (const a of e.results[0]) { const r = wordScore(target, a.transcript); if (!best || r.score > best.score) best = { ...r, said: a.transcript }; }
    onDone(best);
  };
  rec.onerror = e => { hint.textContent = ({ 'not-allowed': 'Bạn chưa cho phép micro. Hãy bật quyền micro cho trang này.', 'no-speech': 'Không nghe thấy gì, thử lại nhé.', network: 'Cần kết nối mạng để nhận giọng nói.' })[e.error] || 'Lỗi micro: ' + e.error; };
  rec.onend = () => { rec = null; btn.classList.remove('on'); if (!got && hint.textContent.startsWith('Đang')) hint.textContent = 'Không nghe thấy gì, nhấn micro để thử lại.'; };
  try { rec.start(); } catch (e) { rec = null; btn.classList.remove('on'); }
}
function stopMic() { if (rec) { try { rec.abort(); } catch (e) {} rec = null; } }

/* ================= XP, streak, levels ================= */
const todayXP = () => db.xp[dk()] || 0;
function streak() { let n = 0, d = dk(); if (!db.xp[d]) d = prevDay(d); while (db.xp[d]) { n++; d = prevDay(d); } return n; }
function addXP(n) {
  const before = todayXP();
  db.xp[dk()] = before + n; db.totalXP += n;
  db.stats.bestStreak = Math.max(db.stats.bestStreak, streak());
  bump('xp', n);
  if (before < db.profile.dailyXP && todayXP() >= db.profile.dailyXP) { setTimeout(() => toast('🎉 Bạn đã đạt mục tiêu hôm nay!', true), 400); }
  save();
}
const LV_TITLES = ['Tân binh', 'Người học chăm', 'Nhà thám hiểm', 'Chiến binh từ vựng', 'Người giao tiếp', 'Thông thạo', 'Bậc thầy'];
function lvInfo(x = db.totalXP) { let L = 1, need = 60, acc = 0; while (x >= acc + need) { acc += need; L++; need += 30; } return { L, into: x - acc, need, title: LV_TITLES[Math.min(LV_TITLES.length - 1, (L - 1) / 3 | 0)] }; }

/* ================= quests ================= */
function quests() {
  const d = dk();
  if (!db.quests || db.quests.day !== d) {
    const pool = [
      { id: 'review', title: 'Ôn 10 thẻ từ vựng', target: 10, icon: '🃏' },
      { id: 'perfect', title: 'Đạt 100% trong 1 bài', target: 1, icon: '🎯' },
      { id: 'speak', title: 'Luyện nói 5 câu', target: 5, icon: '🎤' },
      { id: 'combo', title: 'Đạt chuỗi 8 câu đúng', target: 8, icon: '⚡' },
    ];
    const extra = pool[Math.round(d / DAY) % pool.length];
    db.quests = { day: d, list: [
      { id: 'xp', title: `Kiếm ${db.profile.dailyXP} XP`, target: db.profile.dailyXP, icon: '⭐', p: 0 },
      { id: 'lesson', title: 'Hoàn thành 2 bài học', target: 2, icon: '📘', p: 0 },
      { ...extra, p: 0 } ] };
  }
  return db.quests.list;
}
function bump(id, n = 1, max = false) {
  const q = quests().find(q => q.id === id); if (!q) return;
  const was = q.p >= q.target;
  q.p = max ? Math.max(q.p, n) : q.p + n;
  if (!was && q.p >= q.target) setTimeout(() => toast(`${q.icon} Hoàn thành nhiệm vụ: ${q.title}`), 700);
}

/* ================= badges ================= */
const levelDone = lv => lv.units.every(u => NODE_TYPES.every(nt => db.progress[u.id + '-' + nt.t]));
const BADGES = [
  { id: 'first', icon: '🌱', name: 'Bước đầu tiên', desc: 'Hoàn thành bài học đầu tiên', ok: () => db.stats.lessons >= 1 },
  { id: 's3', icon: '🔥', name: 'Khởi động nóng', desc: 'Chuỗi 3 ngày học', ok: () => db.stats.bestStreak >= 3 },
  { id: 's7', icon: '☄️', name: 'Một tuần bền bỉ', desc: 'Chuỗi 7 ngày học', ok: () => db.stats.bestStreak >= 7 },
  { id: 's30', icon: '🏅', name: 'Kỷ luật thép', desc: 'Chuỗi 30 ngày học', ok: () => db.stats.bestStreak >= 30 },
  { id: 'xp500', icon: '⭐', name: 'Ngôi sao', desc: 'Kiếm 500 XP', ok: () => db.totalXP >= 500 },
  { id: 'xp2000', icon: '🌟', name: 'Siêu sao', desc: 'Kiếm 2000 XP', ok: () => db.totalXP >= 2000 },
  { id: 'w30', icon: '📚', name: 'Kho từ nhỏ', desc: '30 từ trong sổ tay', ok: () => Object.keys(db.cards).length >= 30 },
  { id: 'w70', icon: '🧠', name: 'Bộ não từ vựng', desc: '70 từ trong sổ tay', ok: () => Object.keys(db.cards).length >= 70 },
  { id: 'perfect', icon: '🎯', name: 'Hoàn hảo', desc: '5 bài đạt 100%', ok: () => db.stats.perfect >= 5 },
  { id: 'speak', icon: '🎤', name: 'Dám nói', desc: 'Luyện nói 20 lần', ok: () => db.stats.speakN >= 20 },
  { id: 'fast', icon: '⏱️', name: 'Tay nhanh', desc: 'Đạt 15 điểm Thử thách 60 giây', ok: () => db.stats.challengeBest >= 15 },
  { id: 'rev100', icon: '🃏', name: 'Chăm ôn bài', desc: 'Ôn 100 thẻ', ok: () => db.stats.reviews >= 100 },
  ...COURSE.map(lv => ({ id: 'lv' + lv.code, icon: lv.badge, name: 'Xong ' + lv.code, desc: 'Hoàn thành trình độ ' + lv.code + ' · ' + lv.title, ok: () => levelDone(lv) })),
];
function checkBadges() {
  BADGES.forEach(b => { if (!db.badges[b.id] && b.ok()) { db.badges[b.id] = Date.now(); setTimeout(() => toast(`${b.icon} Huy hiệu mới: ${b.name}`, true), 1200); } });
}

/* ================= toast, modal, confetti ================= */
function toast(msg, gold) {
  const t = document.createElement('div'); t.className = 'toast' + (gold ? ' gold' : ''); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3200);
}
function modal(html) { $('#modal-root').innerHTML = `<div class="modal-bg" onclick="if(event.target===this)closeModal()"><div class="modal">${html}</div></div>`; }
function closeModal() { $('#modal-root').innerHTML = ''; }
function confetti() {
  const c = $('#confetti'), x = c.getContext('2d'); c.classList.remove('hidden');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#5b5bd6', '#f2a516', '#1f9d61', '#e2474c', '#8b5cf6', '#0ea5e9'];
  const P = Array.from({ length: 140 }, () => ({ x: c.width / 2 + (Math.random() - .5) * 200, y: c.height * .35, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4, r: Math.random() * 6 + 4, c: pick(cols), a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, c.width, c.height);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .45; p.vx *= .99; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
    if (++f < 150) requestAnimationFrame(loop); else c.classList.add('hidden');
  })();
}

/* ================= cards (SRS) ================= */
function addCards(ws, learned) {
  ws.forEach(w => {
    const k = norm(w.en);
    if (!db.cards[k]) db.cards[k] = { en: w.en, vi: w.vi, ipa: w.ipa || '', ex: w.ex || '', exVi: w.exVi || '', unit: w.unit || 'my', own: !!w.own, ease: 2.5, interval: learned ? 1 : 0, reps: learned ? 1 : 0, due: learned ? addDays(dk(), 1) : 0, isNew: !learned, wrong: 0, added: Date.now() };
  });
}
const cards = () => Object.values(db.cards);
const learnedCards = () => cards().filter(c => !c.isNew || c.own);
function dueCards() {
  const end = dk() + DAY - 1;
  return [...cards().filter(c => !c.isNew && c.due <= end), ...cards().filter(c => c.isNew).slice(0, 15)];
}
function schedule(c, q) {
  let { ease, interval, reps } = c;
  if (q === 0) { reps = 0; interval = 0; ease = Math.max(1.3, ease - .2); }
  else {
    if (q === 1) { interval = Math.max(1, Math.round((interval || 1) * 1.2)); ease = Math.max(1.3, ease - .15); }
    else if (q === 2) interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
    else { interval = reps === 0 ? 3 : Math.round((interval || 1) * ease * 1.3); ease += .15; }
    reps++;
  }
  return { ease, interval, reps };
}
const strength = c => c.isNew ? 0 : c.interval >= 21 ? 5 : c.interval >= 7 ? 4 : c.interval >= 3 ? 3 : c.interval >= 1 ? 2 : 1;

/* ================= unlock ================= */
function frontier() { let f = db.profile.start || 0; NODES.forEach((n, i) => { if (db.progress[n.id]) f = Math.max(f, i + 1); }); return Math.min(f, NODES.length - 1); }
const isUnlocked = i => i <= frontier();

/* ================= navigation ================= */
const TABS = [
  { id: 'learn', icon: '🏠', name: 'Học' },
  { id: 'review', icon: '🃏', name: 'Ôn tập' },
  { id: 'practice', icon: '🎯', name: 'Luyện tập' },
  { id: 'notebook', icon: '📒', name: 'Sổ tay' },
  { id: 'profile', icon: '👤', name: 'Hồ sơ' },
];
let tab = 'learn';
function renderNav() {
  const due = dueCards().length;
  const dot = id => id === 'review' && due ? `<i class="dot">${due}</i>` : '';
  $('#nav-side').innerHTML = TABS.map(t => `<button class="nav-btn ${t.id === tab ? 'on' : ''}" onclick="go('${t.id}')"><span>${t.icon}</span>${t.name}${dot(t.id)}</button>`).join('');
  $('#nav-bottom').innerHTML = TABS.map(t => `<button class="${t.id === tab ? 'on' : ''}" onclick="go('${t.id}')">${t.icon}<small>${t.name}</small>${dot(t.id)}</button>`).join('');
}
function go(t) {
  tab = t; stopMic();
  TABS.forEach(x => $('#page-' + x.id).classList.toggle('hidden', x.id !== t));
  renderAll(); window.scrollTo(0, 0);
  if (t === 'learn') scrollToCurrent();
}
function renderAll() {
  renderNav(); renderRail();
  ({ learn: renderPath, review: renderReview, practice: renderPractice, notebook: renderNotebook, profile: renderProfile })[tab]();
}

/* ================= rail ================= */
function pillsHtml() {
  const s = streak(), due = dueCards().length;
  return `<span class="pill fire ${todayXP() ? '' : 'off'}" title="Chuỗi ngày học">🔥 ${s}</span>
    <span class="pill gold" title="Tổng XP">⭐ ${db.totalXP}</span>
    <span class="pill blue" title="Thẻ cần ôn" onclick="go('review')">🃏 ${due}</span>`;
}
function goalHtml() {
  const g = db.profile.dailyXP, x = todayXP(), p = Math.min(1, x / g), C = 2 * Math.PI * 32;
  return `<div class="card"><div class="goal">
    <div class="ring"><svg width="76" height="76"><circle cx="38" cy="38" r="32" fill="none" stroke="var(--surface-2)" stroke-width="9"/>
      <circle cx="38" cy="38" r="32" fill="none" stroke="${p >= 1 ? 'var(--ok)' : 'var(--gold)'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}" style="transition:stroke-dashoffset .6s"/></svg>
      <b>${p >= 1 ? '✓' : Math.round(p * 100) + '%'}</b></div>
    <div><h3 style="margin:0 0 2px">Mục tiêu hôm nay</h3><div class="muted"><b style="color:var(--text)">${x}</b> / ${g} XP</div>
      <div class="muted" style="font-size:13px">${p >= 1 ? 'Tuyệt vời! Hẹn bạn ngày mai 🔥' : streak() ? `Giữ chuỗi ${streak()} ngày nào!` : 'Học 1 bài để bắt đầu chuỗi!'}</div></div>
  </div></div>`;
}
function questsHtml() {
  return `<div class="card"><h3>Nhiệm vụ hằng ngày</h3>${quests().map(q => {
    const p = Math.min(1, q.p / q.target), done = p >= 1;
    return `<div class="quest ${done ? 'done' : ''}"><div class="qi">${done ? '✅' : q.icon}</div><div style="flex:1"><div class="qt">${esc(q.title)}</div>
      <div style="display:flex;align-items:center"><div class="bar" style="flex:1"><i style="width:${p * 100}%"></i></div><span class="qn">${Math.min(q.p, q.target)}/${q.target}</span></div></div></div>`;
  }).join('')}</div>`;
}
function levelCardHtml() {
  const l = lvInfo();
  return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0">Cấp ${l.L} · ${l.title}</h3><span class="muted" style="font-size:13px">${l.into}/${l.need} XP</span></div><div class="bar"><i style="width:${l.into / l.need * 100}%;background:var(--gold)"></i></div></div>`;
}
function renderRail() {
  $('#rail').innerHTML = `<div class="pills" style="justify-content:space-between">${pillsHtml()}</div>${goalHtml()}${questsHtml()}${levelCardHtml()}`;
  $('#pills-m').innerHTML = pillsHtml();
  $('#rail-m').innerHTML = `<div style="display:grid;gap:12px;margin-bottom:12px">${goalHtml()}<details class="gcard" style="margin:0"><summary>🎯 Nhiệm vụ hằng ngày <span class="chip" style="margin-left:auto">${quests().filter(q => q.p >= q.target).length}/3</span></summary>${questsHtml().replace('<div class="card"><h3>Nhiệm vụ hằng ngày</h3>', '<div>')}</details></div>`;
}

/* ================= learning path ================= */
const OFFS = [0, -64, -96, -64, 0, 64, 96, 64];
function starsHtml(n, total = 3) { let s = ''; for (let i = 0; i < total; i++) s += `<span class="${i < n ? '' : 'off'}">⭐</span>`; return s; }
function renderPath() {
  const fr = frontier();
  let h = '';
  COURSE.forEach((lv, li) => {
    const lvNodes = NODES.filter(n => n.u.li === li), done = lvNodes.filter(n => db.progress[n.id]).length;
    h += `<div class="level-banner" data-badge="${lv.badge}" style="background:linear-gradient(135deg,${lv.color},color-mix(in srgb,${lv.color} 60%,#1e1b4b))">
      <small>TRÌNH ĐỘ ${lv.code}</small><h2>${esc(lv.title)}</h2><p>${esc(lv.desc)}</p>
      <div class="bar"><i style="width:${done / lvNodes.length * 100}%"></i></div></div>`;
    lv.units.forEach(u => {
      const uNodes = NODES.filter(n => n.u === u), uStars = uNodes.reduce((a, n) => a + (db.progress[n.id]?.stars || 0), 0);
      h += `<div class="unit-head" style="border-left:6px solid ${lv.color}"><div class="em">${u.emoji}</div>
        <div><small style="color:${lv.color}">BÀI ${u.n} · ${lv.code}</small><h3>${esc(u.title)}</h3><div class="g">✏️ ${esc(u.grammar.title)} · ⭐ ${uStars}/12</div></div>
        <button class="b3 ghost sm" onclick="showGrammar('${u.id}')" title="Xem ngữ pháp">📖</button></div><div class="nodes">`;
      uNodes.forEach(n => {
        const i = n.idx, p = db.progress[n.id], lock = i > fr, cur = i === fr && !p;
        h += `<div class="node-wrap" style="transform:translateX(${OFFS[i % OFFS.length]}px)" ${cur ? 'id="cur-node"' : ''}>
          ${cur ? `<div class="bubble">${db.stats.lessons ? 'TIẾP TỤC' : 'BẮT ĐẦU'}</div>` : ''}
          <button class="node ${n.t === 'test' ? 'test' : ''} ${lock ? 'locked' : ''} ${cur ? 'cur' : ''}" style="--c:${lv.color}" onclick="openNode(${i})" aria-label="${esc(n.name)}">${lock ? '🔒' : p && n.t !== 'test' ? '✓' : n.icon}</button>
          <div class="stars">${p ? starsHtml(p.stars) : ''}</div><div class="node-label">${esc(n.name)}</div></div>`;
      });
      h += `</div>`;
    });
  });
  h += `<div class="card center" style="margin-top:40px"><div style="font-size:48px">🏁</div><h3>Đích đến: hoàn thành B2</h3><p class="muted" style="margin:0">Hoàn thành mọi bài để mở huy hiệu cuối cùng. Bạn có thể tự thêm từ của mình trong Sổ tay.</p></div>`;
  $('#path').innerHTML = h;
}
function scrollToCurrent() { setTimeout(() => { const c = $('#cur-node'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); }
function openNode(i) {
  const n = NODES[i], p = db.progress[n.id], lock = !isUnlocked(i), lv = n.u.level;
  modal(`<div class="sheet-ic" style="background:${lv.color};box-shadow:0 5px 0 color-mix(in srgb,${lv.color} 65%,#000)">${n.icon}</div>
    <small style="color:${lv.color};font-weight:800;letter-spacing:.06em">BÀI ${n.u.n} · ${esc(n.u.title.toUpperCase())}</small>
    <h2 style="margin:2px 0 8px">${esc(n.name)}</h2><p class="muted" style="margin:0 0 14px">${esc(n.desc)}</p>
    ${p ? `<p style="font-size:22px;margin:0 0 14px">${starsHtml(p.stars)} <span class="muted" style="font-size:14px">· tốt nhất ${p.best}%</span></p>` : ''}
    ${lock ? `<button class="b3 full" disabled>🔒 Hoàn thành bài trước để mở khoá</button>`
      : `<button class="b3 full" onclick="closeModal();startNode(${i})">${p ? 'Học lại · +5 XP' : `Bắt đầu · +${n.xp} XP`}</button>`}
    ${n.t === 'grammar' || n.t === 'test' ? `<button class="b3 ghost full" style="margin-top:12px" onclick="showGrammar('${n.u.id}')">📖 Xem ngữ pháp</button>` : ''}`);
}
function grammarHtml(u) {
  const g = u.grammar;
  return `<div class="gram"><small style="color:var(--brand);font-weight:800;letter-spacing:.06em">📖 NGỮ PHÁP · BÀI ${u.n}</small><h2>${esc(g.title)}</h2>
    <div class="note">${g.note}</div>
    <div class="exs">${g.examples.map(e => `<div class="ex"><button class="spk sm" data-say="${esc(e[0])}">🔊</button><div><b>${esc(e[0])}</b><br><span class="muted">${esc(e[1])}</span></div></div>`).join('')}</div></div>`;
}
function showGrammar(uid) { const u = UNITS.find(u => u.id === uid); modal(grammarHtml(u).replace('class="gram"', 'class="gram" style="border:none;padding:0"') + `<button class="b3 full" style="margin-top:20px" onclick="closeModal()">Đã hiểu</button>`); }

/* ================= exercise generators ================= */
function optsFor(w, field, pool) {
  const vals = [w[field]], seen = new Set([norm(w[field])]);
  for (const x of [...shuffle(pool), ...shuffle(ALLW)]) { if (vals.length >= 4) break; const k = norm(x[field] || ''); if (k && !seen.has(k)) { seen.add(k); vals.push(x[field]); } }
  return shuffle(vals);
}
const toks = s => s.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
function tilesFor(sentence, pool) {
  const t = toks(sentence), have = new Set(t.map(norm));
  const extra = [...new Set(shuffle([...pool, ...ALLW]).flatMap(x => toks(x.ex || '')))].filter(x => !have.has(norm(x))).slice(0, 3);
  return shuffle([...t, ...extra]);
}
const S = {
  intro: w => ({ t: 'intro', w }),
  meaning: (w, p) => ({ t: 'choice', w, q: w.en, ipa: w.ipa, sub: 'Từ này nghĩa là gì?', say: w.en, opts: optsFor(w, 'vi', p), ans: w.vi }),
  word: (w, p) => ({ t: 'choice', w, q: w.vi, sub: 'Chọn từ tiếng Anh đúng', opts: optsFor(w, 'en', p), ans: w.en, after: w.en }),
  listen: (w, p) => ({ t: 'choice', w, listen: true, sub: 'Nghe và chọn từ bạn nghe được', say: w.en, opts: optsFor(w, 'en', p), ans: w.en }),
  type: w => ({ t: 'type', w, q: w.vi, sub: 'Viết từ này bằng tiếng Anh', ans: w.en }),
  build: (w, p) => ({ t: 'build', w, q: w.exVi, sub: 'Dịch câu này sang tiếng Anh', ans: w.ex, tiles: tilesFor(w.ex, p) }),
  lbuild: (w, p) => ({ t: 'build', w, listen: true, sub: 'Nghe và sắp xếp lại câu', ans: w.ex, tiles: tilesFor(w.ex, p) }),
  dict: w => ({ t: 'dict', w, sub: 'Nghe và gõ lại câu', ans: w.ex }),
  speak: w => ({ t: 'speak', w, ans: w.ex || w.en }),
  match: ws => ({ t: 'match', ws: ws.slice(0, 5) }),
  fill: f => ({ t: 'choice', fill: true, q: f[0], sub: 'Chọn từ đúng để điền vào chỗ trống', opts: shuffle(f[2]), ans: f[1], after: f[0].replace(/\s*\(.*?\)/, '').replace('___', f[1]) }),
  grammar: u => ({ t: 'grammar', u }),
};
function lessonFor(n) {
  const u = n.u, W = u.W, P = W, s = [], g = shuffle(u.grammar.fills);
  if (n.t === 'vocab') {
    W.forEach((w, i) => { s.push(S.intro(w)); s.push(i % 2 ? S.listen(w, P) : S.meaning(w, P)); });
    s.push(S.match(shuffle(W)));
    shuffle(W).slice(0, 2).forEach(w => s.push(S.word(w, P)));
    shuffle(W).slice(0, 2).forEach(w => s.push(S.type(w)));
  } else if (n.t === 'grammar') {
    const ws = shuffle(W);
    s.push(S.grammar(u), S.fill(g[0]), S.fill(g[1]), S.build(ws[0], P), S.fill(g[2]), S.meaning(ws[1], P), S.build(ws[2], P), S.fill(g[3]), S.build(ws[3], P));
  } else if (n.t === 'skills') {
    const ws = shuffle(W);
    s.push(S.listen(ws[0], P), S.lbuild(ws[1], P), S.dict(ws[2]), S.speak(ws[3]), S.listen(ws[4], P), S.dict(ws[5]), S.speak(ws[0]), S.match(shuffle(W)));
  } else {
    const ws = shuffle(W), old = shuffle(learnedCards().filter(c => c.unit !== u.id)).slice(0, 2);
    s.push(S.meaning(ws[0], P), S.listen(ws[1], P), S.fill(g[0]), S.build(ws[2], P), S.type(ws[3]), S.dict(ws[4]), S.word(ws[5], P), S.fill(g[1]), S.lbuild(ws[0], P), S.type(ws[1]));
    old.forEach(c => s.push(S.meaning(c, ALLW)));
    s.push(S.match(shuffle(W)));
  }
  return s;
}
function startNode(i) {
  const n = NODES[i];
  startLesson(lessonFor(n), { node: n, xp: db.progress[n.id] ? 5 : n.xp, title: n.name });
}

/* ================= lesson engine ================= */
let L = null;
const NOGRADE = new Set(['intro', 'grammar']);
const btn = () => $('#ls-btn'), foot = () => $('#ls-foot'), body = () => $('#ls-body');
function startLesson(steps, meta) {
  L = { steps, i: 0, graded: steps.filter(s => !NOGRADE.has(s.t)).length, done: 0, right: 0, wrong: 0, combo: 0, maxCombo: 0, miss: new Set(), meta, t0: Date.now() };
  $('#lesson').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  const bar = $('#ls-bar'); bar.style.transition = 'none'; bar.style.width = '0'; bar.style.background = '';
  void bar.offsetWidth; bar.style.transition = ''; foot().classList.remove('hidden');
  renderStep();
}
function ready(on, label) { btn().disabled = !on; if (label) btn().textContent = label; }
function renderStep() {
  stopMic();
  const s = L.steps[L.i];
  if (!s) return finishLesson();
  L.state = 'answer'; L.sel = null; L.check = null; L.speakScore = null;
  foot().className = 'ls-foot'; $('#ls-msg').innerHTML = ''; $('#ls-skip').classList.add('hidden');
  btn().className = 'b3'; ready(false, 'Kiểm tra');
  body().innerHTML = '';
  R[s.t](s);
  updateBar();
  $('.ls-body').scrollTop = 0;
}
function updateBar() {
  $('#ls-bar').style.width = (L.graded ? L.done / L.graded * 100 : 0) + '%';
  $('#ls-combo').textContent = L.combo >= 3 ? `🔥 ${L.combo}` : '';
}
const PRAISE = ['Tuyệt vời!', 'Chính xác!', 'Giỏi quá!', 'Chuẩn luôn!', 'Xuất sắc!', 'Quá đỉnh!'];
function grade(r) {
  const s = L.steps[L.i];
  L.state = 'feedback';
  const firstTry = !s.retry;
  if (firstTry) { (r.ok && !r.firstWrong) ? L.right++ : L.wrong++; }
  if (r.ok) { L.done++; L.combo++; L.maxCombo = Math.max(L.maxCombo, L.combo); SFX.ok(); }
  else {
    L.combo = 0; SFX.bad();
    if (s.w) L.miss.add(norm(s.w.en));
    if (r.noRetry) L.done++; else L.steps.push({ ...s, retry: true, opts: s.opts ? shuffle(s.opts) : s.opts, tiles: s.tiles ? shuffle(s.tiles) : s.tiles });
  }
  updateBar();
  foot().className = 'ls-foot ' + (r.ok ? 'ok' : 'bad');
  $('#ls-msg').innerHTML = `<b>${r.ok ? '✅ ' + pick(PRAISE) : '❌ Chưa đúng rồi'}</b>
    ${!r.ok && r.ans ? `<p>Đáp án đúng: <b>${esc(r.ans)}</b></p>` : ''}
    ${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.extra ? `<p style="opacity:.85">${esc(r.extra)}</p>` : ''}`;
  btn().className = 'b3 ' + (r.ok ? 'ok' : 'bad'); ready(true, 'Tiếp tục');
  $('#ls-skip').classList.add('hidden');
  if (r.sayText) say(r.sayText);
}
function next() { L.i++; renderStep(); }
function onMainBtn() {
  if (!L || btn().disabled) return;
  if (L.challenge) return;
  const s = L.steps[L.i];
  if (L.state === 'result') return closeLesson();
  if (L.state === 'feedback' || NOGRADE.has(s.t)) return next();
  if (L.check) grade(L.check());
}
$('#ls-btn').onclick = onMainBtn;
$('#ls-skip').onclick = () => { if (!L || L.state !== 'answer') return; stopMic(); L.graded = Math.max(0, L.graded - 1); next(); };
function quitLesson() {
  if (L && L.state !== 'result' && L.state !== 'over' && (L.done > 0 || L.challenge) && !confirm('Thoát bây giờ? Tiến độ bài này sẽ không được lưu.')) return;
  closeLesson();
}
function closeLesson() {
  stopMic(); speechSynthesis.cancel(); clearInterval(CH.timer);
  L = null; $('#lesson').classList.add('hidden'); document.body.style.overflow = '';
  renderAll(); if (tab === 'learn') scrollToCurrent();
}
document.addEventListener('keydown', e => {
  if ($('#lesson').classList.contains('hidden') || !L) return;
  if (e.key === 'Escape') return quitLesson();
  if (e.key === 'Enter') { e.preventDefault(); return onMainBtn(); }
  if (/^[1-6]$/.test(e.key) && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
    const o = $$('#ls-body .opt')[+e.key - 1]; if (o) o.click();
  }
});

/* ---------- step renderers ---------- */
const sub = (t, tag) => `<div class="ls-sub">${tag ? `<small>${tag}</small>` : ''}${esc(t)}</div>`;
const speakerRow = text => `<div class="listenrow"><button class="spk huge" data-say="${esc(text)}">🔊</button><button class="spk" data-slow="${esc(text)}" title="Đọc chậm">🐢</button></div>`;
const R = {
  intro(s) {
    const w = s.w;
    body().innerHTML = sub('Từ mới', '✨ Học từ') + `<div class="intro"><button class="spk huge" data-say="${esc(w.en)}" style="width:84px;height:84px;font-size:36px">🔊</button>
      <h1>${esc(w.en)}</h1><div class="ipa">${esc(w.ipa)}</div><div class="vi">${esc(w.vi)}</div>
      ${w.ex ? `<div class="exbox"><button class="spk sm" data-say="${esc(w.ex)}">🔊</button><div><b>${esc(w.ex)}</b><br><span class="muted">${esc(w.exVi)}</span></div></div>` : ''}</div>`;
    say(w.en); ready(true, 'Tiếp tục');
  },
  grammar(s) { body().innerHTML = grammarHtml(s.u); ready(true, 'Đã hiểu, làm bài'); },
  choice(s) {
    let q;
    if (s.listen) q = speakerRow(s.say);
    else if (s.fill) q = `<div class="q">${esc(s.q).replace('___', '<span class="blank" id="blank">&nbsp;</span>')}</div>`;
    else q = `<div class="q">${s.say ? `<button class="spk" data-say="${esc(s.say)}">🔊</button>` : ''}<span>${esc(s.q)}</span>${s.ipa ? `<span class="muted" style="font-size:16px;font-weight:500">${esc(s.ipa)}</span>` : ''}</div>`;
    body().innerHTML = sub(s.sub, s.retry ? '🔁 Làm lại câu sai' : '') + q + `<div class="opts ${s.opts.every(o => o.length < 18) ? 'two' : ''}">${s.opts.map((o, i) => `<button class="opt" data-v="${esc(o)}"><kbd>${i + 1}</kbd>${esc(o)}</button>`).join('')}</div>`;
    if (s.say) setTimeout(() => say(s.say), 150);
    $$('#ls-body .opt').forEach(b => b.onclick = () => {
      if (L.state !== 'answer') return;
      $$('#ls-body .opt').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); L.sel = b.dataset.v;
      if (s.fill) $('#blank').textContent = L.sel;
      if (s.listen || (!s.fill && !s.say && /^[\x00-\x7F]+$/.test(L.sel))) say(L.sel);
      SFX.tap(); ready(true);
    });
    L.check = () => {
      const ok = L.sel === s.ans;
      $$('#ls-body .opt').forEach(x => { if (x.dataset.v === s.ans) x.classList.add('right'); else if (x.classList.contains('sel')) x.classList.add('wrong'); x.classList.remove('sel'); });
      return { ok, ans: s.fill ? s.after : s.ans, extra: s.w && !s.fill ? `${s.w.en} ${s.w.ipa || ''} = ${s.w.vi}` : '', sayText: s.after || (s.listen ? s.ans : null) };
    };
  },
  type(s) {
    body().innerHTML = sub(s.sub, s.retry ? '🔁 Làm lại câu sai' : '') + `<div class="q">${esc(s.q)}</div><input id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ tiếng Anh…">`;
    const i = $('#ans'); i.oninput = () => ready(i.value.trim().length > 0); setTimeout(() => i.focus(), 80);
    L.check = () => {
      const a = norm(i.value), b = norm(s.ans), ok = a === b, close = !ok && b.length > 3 && lev(a, b) <= 1;
      i.disabled = true;
      return { ok: ok || close, ans: s.ans, note: close ? `Gần đúng! Viết đúng là: ${s.ans}` : '', extra: `${s.w.en} ${s.w.ipa} = ${s.w.vi}`, sayText: s.ans };
    };
  },
  build(s) {
    body().innerHTML = sub(s.sub, s.retry ? '🔁 Làm lại câu sai' : '') + (s.listen ? speakerRow(s.ans) : `<div class="q">${esc(s.q)}</div>`) +
      `<div class="line" id="line"></div><div class="tiles" id="tiles">${s.tiles.map((t, i) => `<button class="tile" data-i="${i}">${esc(t)}</button>`).join('')}</div>`;
    if (s.listen) setTimeout(() => say(s.ans), 150);
    const line = $('#line'), tiles = $('#tiles');
    tiles.onclick = e => {
      const b = e.target.closest('.tile'); if (!b || b.classList.contains('used') || L.state !== 'answer') return;
      b.classList.add('used'); const c = document.createElement('button'); c.className = 'tile'; c.textContent = b.textContent; c.dataset.i = b.dataset.i;
      line.append(c); SFX.tap(); ready(true);
    };
    line.onclick = e => {
      const c = e.target.closest('.tile'); if (!c || L.state !== 'answer') return;
      tiles.querySelector(`[data-i="${c.dataset.i}"]`).classList.remove('used'); c.remove(); ready(line.children.length > 0);
    };
    L.check = () => ({ ok: norm([...line.children].map(c => c.textContent).join(' ')) === norm(s.ans), ans: s.ans, extra: s.listen ? s.w.exVi : '', sayText: s.ans });
  },
  dict(s) {
    body().innerHTML = sub(s.sub, s.retry ? '🔁 Làm lại câu sai' : '') + speakerRow(s.ans) + `<textarea id="ans" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ những gì bạn nghe…"></textarea>`;
    setTimeout(() => say(s.ans), 150);
    const i = $('#ans'); i.oninput = () => ready(i.value.trim().length > 0);
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); onMainBtn(); } };
    L.check = () => {
      const a = norm(i.value), b = norm(s.ans), d = lev(a, b), ok = d <= Math.max(1, b.length / 25 | 0);
      i.disabled = true;
      return { ok, ans: s.ans, note: ok && d ? 'Có lỗi chính tả nhỏ, chú ý nhé!' : '', extra: s.w.exVi };
    };
  },
  match(s) {
    const ws = s.ws, Lc = shuffle(ws), Rc = shuffle(ws);
    body().innerHTML = sub('Ghép từ với nghĩa đúng', s.retry ? '🔁 Làm lại' : '🧩 Ghép cặp') + `<div class="match"><div>${Lc.map(w => `<button class="mt" data-k="${esc(norm(w.en))}" data-s="en" data-en="${esc(w.en)}">${esc(w.en)}</button>`).join('')}</div><div>${Rc.map(w => `<button class="mt" data-k="${esc(norm(w.en))}" data-s="vi">${esc(w.vi)}</button>`).join('')}</div></div>`;
    let sel = null, left = ws.length, errs = 0;
    btn().textContent = 'Ghép hết để tiếp tục';
    $('.match').onclick = e => {
      const b = e.target.closest('.mt'); if (!b || b.classList.contains('done') || L.state !== 'answer') return;
      if (b.dataset.en) say(b.dataset.en);
      if (!sel || sel.dataset.s === b.dataset.s) { if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); SFX.tap(); return; }
      if (sel.dataset.k === b.dataset.k) {
        [sel, b].forEach(x => { x.classList.remove('sel'); x.classList.add('done'); }); SFX.match();
        if (--left === 0) setTimeout(() => grade({ ok: true, firstWrong: errs > 0, note: errs ? `Ghép sai ${errs} lần` : 'Ghép đúng hết ngay lần đầu!' }), 250);
      } else {
        errs++; SFX.bad(); const a = sel;
        [a, b].forEach(x => { x.classList.remove('sel'); x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 450); });
      }
      sel = null;
    };
  },
  speak(s) {
    body().innerHTML = sub('Đọc to câu này', '🎤 Luyện nói') + `<div class="q" style="justify-content:center;text-align:center"><button class="spk" data-say="${esc(s.ans)}">🔊</button><button class="spk" data-slow="${esc(s.ans)}">🐢</button><span>${esc(s.ans)}</span></div>
      <p class="muted center" style="margin-top:-12px">${esc(s.w.exVi || s.w.vi)}</p>
      <button class="mic" id="mic">🎤</button><p class="muted center" id="mic-hint">${SR ? 'Nhấn micro rồi đọc to' : 'Trình duyệt chưa hỗ trợ nhận giọng nói — dùng Chrome hoặc Safari.'}</p><div id="sp-res"></div>`;
    $('#ls-skip').textContent = 'Không nói được lúc này'; $('#ls-skip').classList.remove('hidden');
    $('#mic').onclick = () => listenMic(s.ans, $('#mic'), $('#mic-hint'), r => {
      L.speakScore = r.score; db.stats.speakN++; db.stats.speakSum += r.score; bump('speak');
      $('#sp-res').innerHTML = `<div class="score-big" style="color:${r.score >= 70 ? 'var(--ok)' : 'var(--bad)'}">${r.score}%</div><div class="said">${markedHtml(r)}</div><p class="muted center">Máy nghe được: “${esc(r.said)}”</p>`;
      $('#mic-hint').textContent = r.score >= 70 ? 'Tốt lắm! Bấm Kiểm tra, hoặc nói lại để lấy điểm cao hơn.' : 'Từ gạch đỏ chưa rõ — nghe mẫu rồi nhấn micro nói lại.';
      ready(true);
    });
    L.check = () => ({ ok: L.speakScore >= 70, noRetry: true, ans: s.ans, note: `Điểm phát âm: ${L.speakScore}%` });
  },
};

/* ---------- finish ---------- */
function finishLesson() {
  stopMic();
  const total = L.right + L.wrong, acc = total ? Math.round(L.right / total * 100) : 100;
  const stars = acc >= 95 ? 3 : acc >= 80 ? 2 : 1, m = L.meta;
  let xp = m.xp || 10, bonus = [];
  if (acc === 100 && total) { xp += 5; bonus.push('+5 hoàn hảo'); }
  if (L.maxCombo >= 8) { xp += 3; bonus.push('+3 chuỗi đúng'); }
  if (m.node) {
    const p = db.progress[m.node.id];
    db.progress[m.node.id] = { stars: Math.max(p?.stars || 0, stars), best: Math.max(p?.best || 0, acc), at: Date.now() };
    addCards(m.node.u.W, true);
    m.node.u.W.forEach(w => { const c = db.cards[norm(w.en)]; if (c && c.isNew) { c.isNew = false; c.interval = 1; c.reps = 1; c.due = addDays(dk(), 1); } });
  }
  L.miss.forEach(k => { const c = db.cards[k]; if (c) { c.wrong = (c.wrong || 0) + 1; if (!c.isNew) c.due = Math.min(c.due, dk()); } });
  db.stats.lessons++; db.stats.timeMs += Date.now() - L.t0;
  if (acc === 100 && total) { db.stats.perfect++; bump('perfect'); }
  bump('combo', L.maxCombo, true); bump('lesson');
  addXP(xp); checkBadges(); save();
  L.state = 'result';
  const secs = Math.round((Date.now() - L.t0) / 1000);
  $('#ls-bar').style.width = '100%'; $('#ls-combo').textContent = '';
  body().innerHTML = `<div class="result"><div class="big">${stars === 3 ? '🏆' : stars === 2 ? '🎉' : '💪'}</div>
    <h1>${stars === 3 ? 'Hoàn hảo!' : stars === 2 ? 'Làm tốt lắm!' : 'Hoàn thành bài học!'}</h1>
    <div class="res-stars">${[0, 1, 2].map(i => `<span class="${i < stars ? '' : 'off'}" style="animation-delay:${.3 + i * .2}s">⭐</span>`).join('')}</div>
    <p class="muted">${esc(m.title || '')}${bonus.length ? ' · ' + bonus.join(' · ') : ''}</p>
    <div class="tiles3">
      <div class="stat" style="--c:var(--gold)"><small>Tổng XP</small><b>⚡ ${xp}</b></div>
      <div class="stat" style="--c:var(--ok)"><small>Chính xác</small><b>🎯 ${acc}%</b></div>
      <div class="stat" style="--c:var(--brand)"><small>Thời gian</small><b>⏱️ ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b></div>
      <div class="stat" style="--c:var(--fire)"><small>Chuỗi đúng</small><b>🔥 ${L.maxCombo}</b></div>
    </div>
    ${L.miss.size ? `<p class="muted">Từ cần chú ý: <b>${[...L.miss].map(esc).join(', ')}</b> — đã đưa vào Ôn tập.</p>` : ''}</div>`;
  foot().className = 'ls-foot'; $('#ls-msg').innerHTML = ''; $('#ls-skip').classList.add('hidden');
  btn().className = 'b3'; ready(true, 'Tiếp tục');
  SFX.win(); confetti();
}

/* ================= review (SRS) ================= */
let RV = null;
function renderReview() {
  const due = dueCards(), all = cards();
  const tom = all.filter(c => !c.isNew && c.due > dk() + DAY - 1 && c.due <= addDays(dk(), 1) + DAY - 1).length;
  const week = all.filter(c => !c.isNew && c.due > dk() + DAY - 1 && c.due <= addDays(dk(), 7)).length;
  const strong = all.filter(c => strength(c) >= 4).length;
  if (RV && RV.q.length) return renderFlash();
  $('#page-review').innerHTML = `<div class="section-title">Ôn tập thông minh</div>
    <div class="hero"><div class="deco">🃏</div><small style="font-weight:800;letter-spacing:.06em;opacity:.85">LẶP LẠI NGẮT QUÃNG</small>
      <h2>${due.length ? `${due.length} thẻ cần ôn hôm nay` : 'Bạn đã ôn xong hôm nay! 🎉'}</h2>
      <p>${due.length ? 'Ôn đúng lúc sắp quên giúp nhớ lâu gấp nhiều lần. Mỗi thẻ +1 XP.' : all.length ? 'Quay lại vào ngày mai để ôn tiếp nhé.' : 'Hoàn thành bài học đầu tiên để có thẻ ôn tập.'}</p>
      ${due.length ? `<button class="b3" onclick="startReview()">Bắt đầu ôn ▶</button>` : `<button class="b3" onclick="go('learn')">Học bài mới</button>`}</div>
    <div class="tiles3" style="margin:0 0 18px">
      <div class="stat plain"><small>Ngày mai</small><b>${tom}</b></div>
      <div class="stat plain"><small>7 ngày tới</small><b>${week}</b></div>
      <div class="stat plain"><small>Nhớ chắc</small><b>${strong}/${all.length}</b></div>
    </div>
    <div class="card"><h3>💡 Cách chấm thẻ</h3><p class="muted" style="margin:0">Lật thẻ, tự nhớ nghĩa rồi chấm thật lòng: <b>Quên</b> → ôn lại ngay · <b>Khó</b> → ôn sớm · <b>Nhớ</b> → giãn ra vài ngày · <b>Dễ</b> → giãn rất xa. Phím tắt: Space để lật, 1–4 để chấm.</p></div>`;
}
function startReview() { RV = { q: shuffle(dueCards()), flipped: false, n: 0 }; renderFlash(); }
function renderFlash() {
  const c = RV.q[0];
  if (!c) { const n = RV.n; RV = null; renderReview(); toast(`🎉 Đã ôn xong ${n} thẻ!`); SFX.win(); return; }
  const fmt = d => d === 0 ? '<1 phút' : d === 1 ? '1 ngày' : d < 30 ? d + ' ngày' : Math.round(d / 30) + ' tháng';
  $('#page-review').innerHTML = `<div style="display:flex;align-items:center;gap:14px;margin-bottom:18px"><button class="x" onclick="RV=null;renderReview()">✕</button><div class="bar" style="flex:1"><i style="width:${RV.n / (RV.n + RV.q.length) * 100}%;background:var(--ok)"></i></div><b class="muted">${RV.q.length}</b></div>
    <div class="flash" onclick="flipCard()">
      ${c.isNew ? '<span class="chip" style="margin-bottom:10px">TỪ MỚI</span>' : ''}
      <h1>${esc(c.en)}</h1><div class="muted" style="font-size:17px">${esc(c.ipa)}</div>
      <button class="spk" style="margin-top:14px" data-say="${esc(c.en)}">🔊</button>
      ${RV.flipped ? `<div style="font-size:26px;font-weight:700;color:var(--brand);margin-top:16px">${esc(c.vi)}</div>
        ${c.ex ? `<div class="exbox" style="margin-top:16px"><button class="spk sm" data-say="${esc(c.ex)}">🔊</button><div><b>${esc(c.ex)}</b>${c.exVi ? `<br><span class="muted">${esc(c.exVi)}</span>` : ''}</div></div>` : ''}`
        : '<p class="muted" style="margin-top:18px">Nhấn để xem nghĩa</p>'}
    </div>
    ${RV.flipped ? `<div class="rate4">${['Quên', 'Khó', 'Nhớ', 'Dễ'].map((t, q) => `<button class="b3 ${['bad', 'ghost', 'ok', ''][q]}" onclick="rateCard(${q})">${t}<small>${fmt(schedule(c, q).interval)}</small></button>`).join('')}</div>` : `<button class="b3 full" style="margin-top:16px" onclick="flipCard()">Lật thẻ</button>`}`;
  if (!RV.flipped) say(c.en);
}
function flipCard() { if (!RV || RV.flipped) return; RV.flipped = true; renderFlash(); }
function rateCard(q) {
  const c = RV.q.shift(); if (!c) return;
  Object.assign(c, schedule(c, q)); c.isNew = false; c.due = addDays(dk(), c.interval);
  if (q === 0) { c.wrong = (c.wrong || 0) + 1; RV.q.splice(Math.min(RV.q.length, 3), 0, c); SFX.bad(); } else { RV.n++; SFX.ok(); }
  db.stats.reviews++; bump('review'); addXP(1); checkBadges();
  RV.flipped = false; renderNav(); renderRail(); renderFlash();
}
document.addEventListener('keydown', e => {
  if (!RV || tab !== 'review' || !$('#lesson').classList.contains('hidden') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); flipCard(); }
  if (RV.flipped && /^[1-4]$/.test(e.key)) rateCard(+e.key - 1);
});

/* ================= practice ================= */
function renderPractice() {
  const lc = learnedCards(), n = lc.length, ok = n >= 4;
  const weak = lc.filter(c => c.wrong > 0).length;
  const P = [
    { id: 'weak', ic: '🩹', name: 'Sửa từ hay sai', desc: weak ? `${weak} từ bạn từng làm sai` : 'Luyện các từ yếu nhất của bạn' },
    { id: 'listen', ic: '🎧', name: 'Nghe chép chính tả', desc: 'Nghe câu và gõ lại chính xác' },
    { id: 'speak', ic: '🎤', name: 'Luyện phát âm', desc: db.stats.speakN ? `Điểm TB ${Math.round(db.stats.speakSum / db.stats.speakN)}% · ${db.stats.speakN} lần` : 'Đọc to, máy chấm từng từ' },
    { id: 'match', ic: '🧩', name: 'Ghép cặp liên hoàn', desc: '3 vòng ghép từ – nghĩa' },
    { id: 'build', ic: '🧱', name: 'Xếp câu', desc: 'Dịch câu Việt → Anh bằng thẻ từ' },
    { id: 'challenge', ic: '⏱️', name: 'Thử thách 60 giây', desc: `Kỷ lục: ${db.stats.challengeBest} điểm` },
  ];
  $('#page-practice').innerHTML = `<div class="section-title">Luyện tập tự do</div>
    <p class="muted" style="margin:-8px 0 18px">Luyện với <b>${n}</b> từ bạn đã học. Mỗi bài luyện +10 XP.</p>
    ${ok ? '' : `<div class="card" style="margin-bottom:16px">🔒 Hoàn thành bài <b>Từ vựng</b> đầu tiên trong lộ trình để mở khoá luyện tập.</div>`}
    <div class="grid2">${P.map(p => `<button class="pcard ${ok ? '' : 'dis'}" ${ok ? `onclick="startPractice('${p.id}')"` : ''}><span class="ic">${p.ic}</span><b>${p.name}</b><span class="muted" style="font-size:13px">${p.desc}</span></button>`).join('')}</div>`;
}
function startPractice(id) {
  const lc = learnedCards(); if (lc.length < 4) return;
  const P = lc.length >= 6 ? lc : [...lc, ...ALLW.slice(0, 6)];
  let s = [];
  if (id === 'weak') {
    const ws = [...lc].sort((a, b) => (b.wrong || 0) - (a.wrong || 0) || a.interval - b.interval).slice(0, 8);
    ws.forEach((w, i) => s.push([S.meaning, S.type, S.listen, S.word][i % 4](w, P)));
  } else if (id === 'listen') shuffle(lc.filter(c => c.ex)).slice(0, 6).forEach(w => s.push(S.dict(w)));
  else if (id === 'speak') shuffle(lc).slice(0, 6).forEach(w => s.push(S.speak(w)));
  else if (id === 'match') { for (let i = 0; i < 3; i++) s.push(S.match(shuffle(P))); }
  else if (id === 'build') shuffle(lc.filter(c => c.ex && c.exVi)).slice(0, 6).forEach((w, i) => s.push(i % 2 ? S.lbuild(w, P) : S.build(w, P)));
  else if (id === 'challenge') return startChallenge();
  if (!s.length) { toast('Chưa đủ dữ liệu cho bài luyện này.'); return; }
  startLesson(s, { xp: 10, title: 'Luyện tập' });
}

/* ---------- challenge 60s ---------- */
const CH = { timer: null };
function startChallenge() {
  const pool = learnedCards().length >= 4 ? learnedCards() : ALLW;
  L = { challenge: true, state: 'play', steps: [] };
  Object.assign(CH, { score: 0, end: Date.now() + 60000, pool, streak: 0 });
  $('#lesson').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  foot().classList.add('hidden'); $('#ls-combo').textContent = '';
  chQuestion();
  clearInterval(CH.timer);
  CH.timer = setInterval(() => {
    const left = Math.max(0, CH.end - Date.now());
    $('#ls-bar').style.width = left / 600 + '%'; $('#ls-bar').style.background = left < 10000 ? 'var(--bad)' : 'var(--gold)';
    const t = $('#ch-time'); if (t) t.textContent = Math.ceil(left / 1000) + 's';
    if (!left) chEnd();
  }, 100);
}
function chQuestion() {
  const w = pick(CH.pool), en2vi = Math.random() < .6;
  const opts = optsFor(w, en2vi ? 'vi' : 'en', CH.pool), ans = en2vi ? w.vi : w.en;
  body().innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0 24px"><span class="chip" style="font-size:16px">⏱️ <span id="ch-time">60s</span></span><b style="font-size:22px;color:var(--gold)">⚡ ${CH.score}</b></div>
    <div class="ls-sub"><small>${en2vi ? 'Chọn nghĩa' : 'Chọn từ tiếng Anh'}</small></div><div class="q" style="font-size:34px">${esc(en2vi ? w.en : w.vi)}</div>
    <div class="opts two">${opts.map((o, i) => `<button class="opt" data-v="${esc(o)}"><kbd>${i + 1}</kbd>${esc(o)}</button>`).join('')}</div>`;
  $$('#ls-body .opt').forEach(b => b.onclick = () => {
    if (b.parentElement.dataset.done) return; b.parentElement.dataset.done = 1;
    const ok = b.dataset.v === ans;
    b.classList.add(ok ? 'right' : 'wrong');
    if (ok) { CH.score++; SFX.ok(); } else { SFX.bad(); CH.end -= 3000; $$('#ls-body .opt').forEach(x => { if (x.dataset.v === ans) x.classList.add('right'); }); }
    setTimeout(() => { if (L && L.challenge && L.state === 'play') chQuestion(); }, ok ? 250 : 700);
  });
}
function chEnd() {
  clearInterval(CH.timer); if (!L || L.state !== 'play') return;
  L.state = 'over';
  const best = CH.score > db.stats.challengeBest; if (best) db.stats.challengeBest = CH.score;
  const xp = Math.min(20, CH.score);
  if (xp) addXP(xp); checkBadges(); save();
  body().innerHTML = `<div class="result"><div class="big">${best ? '🥇' : '⏱️'}</div><h1>${best ? 'Kỷ lục mới!' : 'Hết giờ!'}</h1>
    <div class="tiles3"><div class="stat" style="--c:var(--gold)"><small>Điểm</small><b>⚡ ${CH.score}</b></div><div class="stat" style="--c:var(--brand)"><small>Kỷ lục</small><b>🏆 ${db.stats.challengeBest}</b></div><div class="stat" style="--c:var(--ok)"><small>XP nhận</small><b>+${xp}</b></div></div>
    <p class="muted">Trả lời sai bị trừ 3 giây. Cố gắng phá kỷ lục nhé!</p>
    <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><button class="b3 ghost" onclick="closeLesson()">Xong</button><button class="b3" onclick="startChallenge()">Chơi lại</button></div></div>`;
  if (best && CH.score) { SFX.win(); confetti(); }
}

/* ================= notebook ================= */
let NB = { seg: 'words', filter: 'all', q: '' };
function renderNotebook() {
  const seg = `<div class="seg"><button class="${NB.seg === 'words' ? 'on' : ''}" onclick="NB.seg='words';renderNotebook()">📒 Từ vựng</button><button class="${NB.seg === 'grammar' ? 'on' : ''}" onclick="NB.seg='grammar';renderNotebook()">✏️ Ngữ pháp</button></div>`;
  if (NB.seg === 'grammar') {
    const fr = frontier();
    $('#page-notebook').innerHTML = `<div class="section-title">Sổ tay</div>${seg}` + UNITS.map(u => {
      const open = NODES.find(n => n.u === u).idx <= fr;
      return open ? `<details class="gcard"><summary><span style="font-size:22px">${u.emoji}</span><span>Bài ${u.n}: ${esc(u.grammar.title)}</span><span class="chip" style="margin-left:auto">${u.level.code}</span></summary>${grammarHtml(u).replace('class="gram"', 'class="gram" style="border:none;padding:0"')}</details>`
        : `<div class="gcard" style="opacity:.5">🔒 Bài ${u.n}: ${esc(u.grammar.title)}</div>`;
    }).join('');
    return;
  }
  const all = cards().sort((a, b) => (b.added || 0) - (a.added || 0));
  const units = [...new Set(all.map(c => c.unit))];
  let list = all.filter(c => NB.filter === 'all' || c.unit === NB.filter);
  if (NB.q) { const q = NB.q.toLowerCase(); list = list.filter(c => c.en.toLowerCase().includes(q) || c.vi.toLowerCase().includes(q)); }
  const uName = id => id === 'my' ? '⭐ Từ của tôi' : (UNITS.find(u => u.id === id) || {}).title || id;
  $('#page-notebook').innerHTML = `<div class="section-title">Sổ tay</div>${seg}
    <details class="gcard" ${all.length ? '' : 'open'}><summary>➕ Thêm từ của riêng bạn</summary>
      <div class="grid2"><input id="nw-en" placeholder="Từ tiếng Anh *"><input id="nw-vi" placeholder="Nghĩa tiếng Việt *"></div>
      <input id="nw-ex" placeholder="Câu ví dụ (không bắt buộc)" style="margin-top:10px">
      <button class="b3" style="margin-top:12px" onclick="addOwn()">Thêm vào sổ tay</button>
      <p class="muted" style="font-size:13px;margin:8px 0 0">Từ bạn thêm sẽ xuất hiện trong Ôn tập và các bài Luyện tập.</p></details>
    <div class="card">
      <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><h3 style="margin:0">${all.length} từ</h3><input id="nb-q" placeholder="🔍 Tìm từ…" style="max-width:220px" value="${esc(NB.q)}"></div>
      <div class="chips"><button class="${NB.filter === 'all' ? 'on' : ''}" onclick="NB.filter='all';renderNotebook()">Tất cả</button>${units.map(u => `<button class="${NB.filter === u ? 'on' : ''}" onclick="NB.filter='${u}';renderNotebook()">${esc(uName(u))}</button>`).join('')}</div>
      <ul class="wlist">${list.map(c => `<li><button class="spk sm" data-say="${esc(c.en)}">🔊</button>
        <div class="wm"><b>${esc(c.en)}</b> <span class="muted" style="font-size:13px">${esc(c.ipa)}</span><br><span>${esc(c.vi)}</span>${c.wrong ? ` <span class="chip" style="color:var(--bad)">sai ${c.wrong}</span>` : ''}</div>
        <div class="strength" title="Độ nhớ">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= strength(c) ? 'on' : ''}"></i>`).join('')}</div>
        ${c.own ? `<button class="x" style="font-size:16px" onclick="delOwn('${esc(norm(c.en))}')" title="Xoá">🗑</button>` : ''}</li>`).join('') || '<li class="muted">Chưa có từ nào. Hãy học bài đầu tiên hoặc tự thêm từ!</li>'}</ul></div>`;
  const q = $('#nb-q'); q.oninput = () => { NB.q = q.value; renderNotebook(); const n = $('#nb-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
}
function addOwn() {
  const en = $('#nw-en').value.trim(), vi = $('#nw-vi').value.trim(), ex = $('#nw-ex').value.trim();
  if (!en || !vi) { toast('Hãy nhập cả từ và nghĩa nhé.'); return; }
  if (db.cards[norm(en)]) { toast('Từ này đã có trong sổ tay.'); return; }
  addCards([{ en, vi, ex, unit: 'my', own: true }], false); save(); toast(`Đã thêm “${en}” ✓`); renderNotebook(); renderNav();
  setTimeout(() => { const i = $('#nw-en'); if (i) { i.closest('details').open = true; i.focus(); } }, 0);
}
function delOwn(k) { if (confirm('Xoá từ này khỏi sổ tay?')) { delete db.cards[k]; save(); renderNotebook(); renderNav(); } }

/* ================= profile ================= */
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
function renderProfile() {
  const l = lvInfo(), name = db.profile.name || 'Bạn';
  const days = Array.from({ length: 7 }, (_, i) => addDays(dk(), i - 6));
  const mx = Math.max(db.profile.dailyXP, ...days.map(d => db.xp[d] || 0));
  const weeks = 16;
  const heatStart = addDays(dk(), -((weeks - 1) * 7 + new Date().getDay()));
  let heat = ''; for (let i = 0; i < weeks * 7; i++) { const d = addDays(heatStart, i); if (d > dk()) { heat += '<i style="visibility:hidden"></i>'; continue; } const x = db.xp[d] || 0, g = db.profile.dailyXP; heat += `<i class="${x ? x >= g ? 'l3' : x >= g / 2 ? 'l2' : 'l1' : ''}" title="${new Date(d).toLocaleDateString('vi-VN')}: ${x} XP"></i>`; }
  const learnedN = cards().length, mins = Math.round(db.stats.timeMs / 60000);
  const unlockedBadges = BADGES.filter(b => db.badges[b.id]).length;
  $('#page-profile').innerHTML = `
    <div class="prof"><div class="avatar">${esc(name[0].toUpperCase())}</div><div style="flex:1">
      <h2 style="font-size:26px">${esc(name)}</h2><div class="muted">Cấp ${l.L} · ${l.title} · học từ ${new Date(db.profile.created).toLocaleDateString('vi-VN')}</div>
      <div class="bar" style="margin-top:8px"><i style="width:${l.into / l.need * 100}%;background:var(--gold)"></i></div><div class="muted" style="font-size:12px;margin-top:4px">${l.need - l.into} XP nữa để lên cấp ${l.L + 1}</div></div></div>
    <div class="tiles3" style="margin-top:0">
      <div class="stat plain"><small>🔥 Chuỗi ngày</small><b>${streak()}</b></div>
      <div class="stat plain"><small>🏅 Chuỗi dài nhất</small><b>${db.stats.bestStreak}</b></div>
      <div class="stat plain"><small>⭐ Tổng XP</small><b>${db.totalXP}</b></div>
      <div class="stat plain"><small>📚 Số từ</small><b>${learnedN}</b></div>
      <div class="stat plain"><small>📘 Bài đã học</small><b>${db.stats.lessons}</b></div>
      <div class="stat plain"><small>⏱️ Phút học</small><b>${mins}</b></div>
    </div>
    <div class="card" style="margin-bottom:16px"><h3>XP 7 ngày qua</h3><div class="week">${days.map(d => `<div class="${d === dk() ? 'today' : ''}"><span>${db.xp[d] || ''}</span><i style="height:${(db.xp[d] || 0) / mx * 100}%"></i>${DOW[new Date(d).getDay()]}</div>`).join('')}</div></div>
    <div class="card" style="margin-bottom:16px"><h3>Lịch học ${weeks} tuần</h3><div class="heat">${heat}</div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">Ô càng đậm = càng gần/đạt mục tiêu ngày.</p></div>
    <div class="card" style="margin-bottom:16px"><h3>Huy hiệu · ${unlockedBadges}/${BADGES.length}</h3><div class="badges">${BADGES.map(b => `<div class="badge ${db.badges[b.id] ? '' : 'lock'}"><div class="bi">${b.icon}</div><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div></div>
    <div class="card" style="margin-bottom:16px"><h3>⚙️ Cài đặt</h3>
      <div class="srow"><span>Tên của bạn</span><input id="st-name" value="${esc(db.profile.name)}" style="max-width:180px;padding:8px 12px"></div>
      <div class="srow"><span>Mục tiêu mỗi ngày</span><select id="st-goal">${[[20, 'Nhẹ nhàng · 20 XP'], [30, 'Vừa phải · 30 XP'], [50, 'Nghiêm túc · 50 XP'], [80, 'Chiến binh · 80 XP']].map(([v, t]) => `<option value="${v}" ${db.profile.dailyXP === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="srow"><span>Giao diện</span><select id="st-theme">${[['auto', 'Theo hệ thống'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, t]) => `<option value="${v}" ${db.settings.theme === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="srow"><span>Hiệu ứng âm thanh</span><label class="switch"><input type="checkbox" id="st-sound" ${db.settings.sound ? 'checked' : ''}><span></span></label></div>
      <div class="srow"><span>Giọng đọc</span><select id="st-voice"><option value="">Mặc định</option>${voices.map(v => `<option ${v.name === db.settings.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
      <div class="srow"><span>Tốc độ đọc · <b id="st-rate-v">${db.settings.rate}x</b></span><input type="range" id="st-rate" min="0.5" max="1.3" step="0.1" value="${db.settings.rate}" style="max-width:180px;padding:0;border:none"></div>
      <div class="srow"><span></span><button class="b3 ghost sm" onclick="say('Hello! Let us learn English together.')">🔊 Nghe thử giọng</button></div>
    </div>
    <div class="card"><h3>💾 Dữ liệu</h3><p class="muted" style="margin-top:0">Dữ liệu lưu trong trình duyệt này. Hãy xuất file định kỳ để không bị mất, hoặc để chuyển sang máy khác.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="b3 ghost sm" onclick="exportData()">⬇️ Xuất file</button>
      <label class="b3 ghost sm">⬆️ Nhập file<input type="file" accept=".json" class="hidden" onchange="importData(this.files[0])"></label>
      <button class="b3 bad sm" onclick="resetAll()">Xoá toàn bộ</button></div></div>`;
  $('#st-name').onchange = e => { db.profile.name = e.target.value.trim(); save(); renderProfile(); };
  $('#st-goal').onchange = e => { db.profile.dailyXP = +e.target.value; const q = quests()[0]; q.target = db.profile.dailyXP; q.title = `Kiếm ${q.target} XP`; save(); renderRail(); };
  $('#st-theme').onchange = e => { db.settings.theme = e.target.value; applyTheme(); save(); };
  $('#st-sound').onchange = e => { db.settings.sound = e.target.checked; save(); SFX.ok(); };
  $('#st-voice').onchange = e => { db.settings.voice = e.target.value; save(); };
  $('#st-rate').oninput = e => { db.settings.rate = +e.target.value; $('#st-rate-v').textContent = db.settings.rate + 'x'; save(); };
}
function exportData() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
  a.download = 'my-english-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
}
function importData(f) {
  if (!f) return; const r = new FileReader();
  r.onload = () => { try { const d = JSON.parse(r.result); if (d.v !== 2) throw 0; localStorage.setItem(KEY, JSON.stringify(d)); db = loadDB(); applyTheme(); toast('Đã nhập dữ liệu ✓'); go('learn'); } catch (e) { toast('File không hợp lệ.'); } };
  r.readAsText(f);
}
function resetAll() { if (confirm('Xoá toàn bộ tiến độ và bắt đầu lại từ đầu? Không thể hoàn tác.')) { localStorage.removeItem(KEY); db = loadDB(); db.cards = {}; save(); location.reload(); } }

/* ================= onboarding ================= */
let OB = { step: 0, name: '', goal: 'talk', level: 0, daily: 30 };
function renderOnb() {
  const choice = (key, val, e, t, d) => `<button class="choice ${OB[key] === val ? 'on' : ''}" onclick="OB.${key}=${JSON.stringify(val).replace(/"/g, "'")};renderOnb()"><span class="ce">${e}</span><span><b>${t}</b><small>${d}</small></span></button>`;
  const steps = [
    () => `<div class="mascot">🐧</div><h1 class="center">Chào mừng đến My English!</h1><p class="muted center">Lộ trình học tiếng Anh dành riêng cho bạn — mỗi ngày chỉ 5–15 phút.</p>
      <label class="muted" style="display:block;margin:24px 0 6px;font-weight:700">Bạn tên là gì?</label><input id="ob-name" placeholder="Tên của bạn" value="${esc(OB.name)}" oninput="OB.name=this.value">`,
    () => `<h1>Bạn học tiếng Anh để làm gì?</h1><p class="muted">Giúp mình hiểu bạn hơn.</p>
      ${choice('goal', 'talk', '💬', 'Giao tiếp hằng ngày', 'Nói chuyện tự tin với người nước ngoài')}
      ${choice('goal', 'work', '💼', 'Công việc', 'Email, họp hành, phỏng vấn')}
      ${choice('goal', 'travel', '✈️', 'Du lịch', 'Tự tin đi khắp thế giới')}
      ${choice('goal', 'exam', '🎓', 'Thi cử', 'IELTS, TOEIC, thi ở trường')}`,
    () => `<h1>Trình độ hiện tại của bạn?</h1><p class="muted">Bạn sẽ bắt đầu ở trình độ phù hợp — các bài trước vẫn mở để ôn.</p>
      ${COURSE.map((lv, i) => choice('level', i, lv.badge, `${lv.code} · ${['Mới bắt đầu', 'Biết cơ bản', 'Trung cấp', 'Khá'][i]}`, lv.desc)).join('')}`,
    () => `<h1>Mục tiêu mỗi ngày</h1><p class="muted">Mỗi bài học khoảng 15 XP. Có thể đổi sau trong Hồ sơ.</p>
      ${choice('daily', 20, '🌿', 'Nhẹ nhàng · 20 XP', '~5 phút mỗi ngày')}
      ${choice('daily', 30, '🌤️', 'Vừa phải · 30 XP', '~10 phút mỗi ngày')}
      ${choice('daily', 50, '🔥', 'Nghiêm túc · 50 XP', '~15 phút mỗi ngày')}
      ${choice('daily', 80, '⚡', 'Chiến binh · 80 XP', '~25 phút mỗi ngày')}`,
  ];
  $('#onb-body').innerHTML = `<div class="bar" style="margin-bottom:28px"><i style="width:${(OB.step + 1) / steps.length * 100}%"></i></div>${steps[OB.step]()}
    <div style="display:flex;gap:12px;margin-top:24px">${OB.step ? `<button class="b3 ghost" onclick="OB.step--;renderOnb()">Quay lại</button>` : ''}
    <button class="b3" style="flex:1" onclick="onbNext()">${OB.step === steps.length - 1 ? 'Bắt đầu học 🚀' : 'Tiếp tục'}</button></div>`;
  const n = $('#ob-name'); if (n) { n.focus(); n.onkeydown = e => { if (e.key === 'Enter') onbNext(); }; }
}
function onbNext() {
  if (OB.step < 3) { OB.step++; return renderOnb(); }
  db.profile.name = OB.name.trim() || 'Bạn'; db.profile.goal = OB.goal; db.profile.dailyXP = OB.daily;
  db.profile.start = NODES.findIndex(n => n.u.li === OB.level); db.onboarded = true; db.quests = null;
  save(); $('#onb').classList.add('hidden'); go('learn'); toast(`Chào ${db.profile.name}! Bắt đầu thôi 🚀`);
}

/* ================= offline / cài đặt ================= */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* ================= boot ================= */
quests(); save();
if (!db.onboarded) { $('#onb').classList.remove('hidden'); renderOnb(); }
go('learn');
