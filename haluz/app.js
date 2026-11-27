// הלו״ז — calendar in the iPhone dark style. Data stays on this phone (localStorage).
const CATS = [
  { id: 'tribe', name: 'שבט' }, { id: 'school', name: 'לימודים' }, { id: 'friends', name: 'חברים' },
  { id: 'family', name: 'משפחה' }, { id: 'other', name: 'אישי' },
];
const KEY = 'shalifnei.events.v1', NKEY = 'shalifnei.notified.v1';
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const DOW = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const DOWL = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const toMin = hm => { const [h, m] = (hm || '0:0').split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const cc = id => `var(--${id || 'other'})`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const todayStr = () => ymd(new Date());

let events = load();
if (location.hash === '#demo' && !events.length) {   // a sample week to preview the design (not saved)
  const n = new Date(), td = ymd(n), d = k => ymd(addDays(n, k));
  events = [
    { id: 'd1', title: 'בית ספר', cat: 'school', date: d(-n.getDay()), start: '08:00', end: '13:30', place: '', weekly: true, remind: 60, notes: '' },
    { id: 'd1b', title: 'בית ספר', cat: 'school', date: d(1 - n.getDay()), start: '08:00', end: '14:15', place: '', weekly: true, remind: 60, notes: '' },
    { id: 'd2', title: 'פעולה בשבט', cat: 'tribe', date: td, start: '16:30', end: '18:30', place: 'השבט', weekly: false, remind: 60, notes: 'להביא חבל וכובע' },
    { id: 'd3', title: 'אימון כדורסל', cat: 'friends', date: td, start: '19:00', end: '20:30', place: 'מגרש', weekly: false, remind: 60, notes: '' },
    { id: 'd4', title: 'ארוחת ערב אצל סבתא', cat: 'family', date: d(1), start: '19:30', end: '21:30', place: '', weekly: false, remind: 60, notes: '' },
    { id: 'd5', title: 'ישיבת הדרכה', cat: 'tribe', date: d(2), start: '20:00', end: '21:30', place: 'חדר מדריכים', weekly: true, remind: 60, notes: '' },
    { id: 'd6', title: 'מבחן במתמטיקה', cat: 'school', date: d(3), start: '10:00', end: '11:30', place: '', weekly: false, remind: 1440, notes: '' },
    { id: 'd7', title: 'סרט עם החבר׳ה', cat: 'friends', date: d(4), start: '21:00', end: '23:00', place: 'סינמה סיטי', weekly: false, remind: 60, notes: '' },
    { id: 'd8', title: 'רופא שיניים', cat: 'other', date: d(2), start: '15:00', end: '15:45', place: '', weekly: false, remind: 60, notes: '' },
  ];
}
let view = localStorage.getItem('shalifnei.view') || 'day';
let cur = new Date(); cur.setHours(0, 0, 0, 0);
let editing = null;

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
function save() { localStorage.setItem(KEY, JSON.stringify(events)); }
function occursOn(ev, ds) {
  if (ev.date === ds) return true;
  if (!ev.weekly || ds < ev.date) return false;
  return parseYmd(ev.date).getDay() === parseYmd(ds).getDay();
}
const dayEvents = ds => events.filter(e => occursOn(e, ds)).sort((a, b) => toMin(a.start) - toMin(b.start));
const endMin = ev => ev.end && toMin(ev.end) > toMin(ev.start) ? toMin(ev.end) : toMin(ev.start) + 60;
const hourPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hour')) || 52;
const weekStart = d => addDays(d, -d.getDay());

/* ---------- header ---------- */
function renderHeader() {
  $('#title').textContent = view === 'list' ? 'הלו״ז' : `${MONTHS[cur.getMonth()]}${cur.getFullYear() !== new Date().getFullYear() ? ' ' + cur.getFullYear() : ''}`;
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  const st = $('#strip'); st.className = 'strip' + (view === 'week' ? ' week' : '');
  if (view === 'day' || view === 'week') {
    const ws = weekStart(cur), t = todayStr(); let h = '<span class="sp"></span>';
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i), ds = ymd(d);
      h += `<button class="dcell${ds === t ? ' today' : ''}${view === 'day' && ds === ymd(cur) ? ' sel' : ''}" data-ds="${ds}">${DOW[i]}<b>${d.getDate()}</b></button>`;
    }
    st.innerHTML = h;
  } else st.innerHTML = '';
}

/* ---------- day / week time grid ---------- */
function layout(evs) {   // side-by-side columns for overlapping events
  const out = []; let cluster = [], cEnd = -1;
  const flush = () => { const cols = []; for (const e of cluster) { let c = 0; while (cols[c] > toMin(e.start)) c++; cols[c] = endMin(e); e._c = c; } cluster.forEach(e => e._n = cols.length); out.push(...cluster); cluster = []; };
  for (const e of evs) { if (toMin(e.start) >= cEnd && cluster.length) flush(); cluster.push(e); cEnd = Math.max(cEnd, endMin(e)); }
  if (cluster.length) flush();
  return out.map(e => ({ ev: e, c: e._c, n: e._n }));
}
function renderGrid(days) {
  const H = hourPx(), now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), t = todayStr();
  let h = `<div class="tg${days.length > 1 ? ' week' : ''}" style="--cols:${days.length}">`;
  for (let i = 0; i < 24; i++) h += `<div class="hl" style="top:${8 + i * H}px"><span>${i ? pad(i) + ':00' : ''}</span></div>`;
  h += '<div></div>';
  for (const ds of days) {
    h += `<div class="col" data-ds="${ds}">`;
    for (const { ev, c, n } of layout(dayEvents(ds))) {
      const top = toMin(ev.start) / 60 * H, ht = Math.max(20, (endMin(ev) - toMin(ev.start)) / 60 * H - 2);
      const w = 100 / n, short = ht < 34;
      h += `<button class="ev${short ? ' short' : ''}" data-id="${ev.id}" data-ds="${ds}" style="--c:${cc(ev.cat)};top:${top}px;height:${ht}px;inset-inline-start:calc(${c * w}% + 1px);width:calc(${w}% - 3px)">
        <b>${esc(ev.title)}</b><span>${ev.start}${ev.place && !short && days.length === 1 ? ' · ' + esc(ev.place) : ''}</span></button>`;
    }
    if (ds === t) h += `<div class="now" style="top:${nowMin / 60 * H}px"></div>`;
    h += '</div>';
  }
  if (days.includes(t)) h += `<div class="nowlbl" style="top:${8 + nowMin / 60 * H}px">${fromMin(nowMin)}</div>`;
  h += '</div>';
  $('#main').innerHTML = h;
}

/* ---------- month ---------- */
function renderMonth() {
  const first = new Date(cur.getFullYear(), cur.getMonth(), 1), start = weekStart(first), t = todayStr();
  let h = `<div class="mhead">${DOW.map(d => `<span>${d}</span>`).join('')}</div><div class="mgrid">`;
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), ds = ymd(d), evs = dayEvents(ds);
    if (i === 35 && d.getMonth() !== cur.getMonth()) break;
    h += `<div class="mc${d.getMonth() !== cur.getMonth() ? ' out' : ''}${ds === t ? ' today' : ''}" data-day="${ds}"><span class="n">${d.getDate()}</span>`;
    evs.slice(0, 3).forEach(e => h += `<span class="chip" style="--c:${cc(e.cat)}">${esc(e.title)}</span>`);
    if (evs.length > 3) h += `<span class="more">עוד ${evs.length - 3}</span>`;
    h += '</div>';
  }
  $('#main').innerHTML = h + '</div>';
}

/* ---------- list (schedule) ---------- */
function renderList() {
  const start = new Date(); start.setHours(0, 0, 0, 0); const t = todayStr();
  let h = '<div class="ag">', lastMonth = -1, any = false;
  for (let i = 0; i < 90; i++) {
    const d = addDays(start, i), ds = ymd(d), evs = dayEvents(ds);
    if (!evs.length) continue;
    any = true;
    if (d.getMonth() !== lastMonth) { lastMonth = d.getMonth(); h += `<div class="agmonth">${MONTHS[lastMonth]}</div>`; }
    h += `<div class="agd${ds === t ? ' today' : ''}"><div class="dl">${DOWL[d.getDay()]}<b>${d.getDate()}</b></div><div>`;
    for (const e of evs) h += `<button class="agi" data-id="${e.id}" data-ds="${ds}" style="--c:${cc(e.cat)}"><div><b>${esc(e.title)}</b><small>${e.start}${e.end ? '–' + e.end : ''}${e.place ? ', ' + esc(e.place) : ''}</small></div></button>`;
    h += '</div></div>';
  }
  $('#main').innerHTML = any ? h + '</div>' : `<div class="empty">אין אירועים ב-3 החודשים הקרובים.<br><button data-new>הוספת אירוע</button></div>`;
}

function render(scroll) {
  renderHeader();
  if (view === 'day') renderGrid([ymd(cur)]);
  else if (view === 'week') { const ws = weekStart(cur); renderGrid([...Array(7)].map((_, i) => ymd(addDays(ws, i)))); }
  else if (view === 'month') renderMonth();
  else renderList();
  if (scroll && (view === 'day' || view === 'week')) {
    const evs = view === 'day' ? dayEvents(ymd(cur)) : [];
    const first = ymd(cur) === todayStr() ? new Date().getHours() * 60 - 90 : (evs[0] ? toMin(evs[0].start) - 60 : 7 * 60);
    $('#main').scrollTop = Math.max(0, first / 60 * hourPx());
  }
}
function setView(v) { view = v; localStorage.setItem('shalifnei.view', v); render(true); }
function step(dir) {
  if (view === 'day') cur = addDays(cur, dir);
  else if (view === 'week') cur = addDays(cur, 7 * dir);
  else if (view === 'month') cur = new Date(cur.getFullYear(), cur.getMonth() + dir, 1);
  render(true);
}

/* ---------- editor ---------- */
$('#f-cat').innerHTML = CATS.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
function openSheet(ev, ds, startMin) {
  editing = ev || null;
  $('#sh-title').textContent = ev ? 'עריכת אירוע' : 'אירוע חדש';
  $('#sheet button[type=submit]').textContent = ev ? 'שמירה' : 'הוספה';
  $('#f-title').value = ev?.title || ''; $('#f-place').value = ev?.place || '';
  $('#f-date').value = ev?.date || ds || ymd(cur);
  let sm = startMin ?? (new Date().getHours() + 1) * 60;
  $('#f-start').value = ev?.start || fromMin(sm); $('#f-end').value = ev?.end || fromMin(Math.min(sm + 60, 1439));
  $('#f-weekly').checked = !!ev?.weekly; $('#f-cat').value = ev?.cat || 'tribe'; $('#f-remind').value = String(ev?.remind || 60);
  $('#f-notes').value = ev?.notes || ''; $('#sh-delete').hidden = !ev;
  show('#sheet'); setTimeout(() => $('#f-title').focus(), 200);
}
function show(s) { $('#scrim').hidden = false; $(s).hidden = false; }
function hideAll() { ['#sheet', '#detail', '#settings'].forEach(s => $(s).hidden = true); $('#scrim').hidden = true; }
$('#sheet').addEventListener('submit', e => {
  e.preventDefault();
  const data = { title: $('#f-title').value.trim(), place: $('#f-place').value.trim(), date: $('#f-date').value, start: $('#f-start').value, end: $('#f-end').value,
    weekly: $('#f-weekly').checked, cat: $('#f-cat').value, remind: +$('#f-remind').value, notes: $('#f-notes').value.trim() };
  if (!data.title) return;
  let ev; if (editing) { Object.assign(editing, data); ev = editing; } else { ev = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data }; events.push(ev); }
  save(); hideAll(); cur = parseYmd(data.date); render(); openDetail(ev.id, data.date, true);
});
$('#sh-cancel').onclick = hideAll;
$('#sh-delete').onclick = () => { if (!editing) return; events = events.filter(x => x !== editing); save(); hideAll(); render(); toast('האירוע נמחק'); };

/* ---------- details ---------- */
const REM = { 15: '15 דקות', 30: '30 דקות', 60: 'שעה', 120: 'שעתיים', 1440: 'יום' };
function openDetail(id, ds, fresh) {
  const ev = events.find(e => e.id === id); if (!ev) return;
  const d = parseYmd(ds || ev.date);
  $('#detail').innerHTML = `<div class="sheet-head"><button class="tx" data-close>סגירה</button><span></span><button class="tx strong" data-edit>עריכה</button></div>
    <p class="d-title">${esc(ev.title)}</p>
    <p class="d-when">יום ${DOWL[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]}<br>${ev.start}${ev.end ? ' עד ' + ev.end : ''}${ev.weekly ? ', כל שבוע' : ''}</p>
    ${ev.place ? `<p class="d-where">${esc(ev.place)}</p>` : ''}
    <div class="d-cat" style="--c:${cc(ev.cat)}"><i></i>${CATS.find(c => c.id === ev.cat)?.name || ''} · התראה ${REM[ev.remind || 60]} לפני</div>
    ${ev.notes ? `<div class="card"><textarea readonly rows="3">${esc(ev.notes)}</textarea></div>` : ''}
    <button class="btn" data-cal>הוספה ליומן של האייפון</button>
    <p class="foot" style="margin-top:0">${fresh ? 'כדי לקבל את ההתראה גם כשהאפליקציה סגורה, לוחצים כאן ומאשרים ביומן.' : 'היומן של האייפון ישלח התראה ' + REM[ev.remind || 60] + ' לפני.'}</p>`;
  $('#detail [data-close]').onclick = hideAll;
  $('#detail [data-edit]').onclick = () => { hideAll(); openSheet(ev); };
  $('#detail [data-cal]').onclick = () => downloadICS([ev], ev.title);
  show('#detail');
}

/* ---------- iPhone calendar (.ics with alarm) ---------- */
const icsDate = (ds, hm) => ds.replace(/-/g, '') + 'T' + hm.replace(':', '') + '00';
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
function buildICS(list) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//haluz//HE', 'CALSCALE:GREGORIAN'];
  for (const ev of list) {
    L.push('BEGIN:VEVENT', `UID:${ev.id}@haluz`, `DTSTAMP:${stamp}`, `DTSTART:${icsDate(ev.date, ev.start)}`, `DTEND:${icsDate(ev.date, fromMin(Math.min(endMin(ev), 1439)))}`, `SUMMARY:${icsEsc(ev.title)}`);
    if (ev.place) L.push(`LOCATION:${icsEsc(ev.place)}`);
    if (ev.notes) L.push(`DESCRIPTION:${icsEsc(ev.notes)}`);
    if (ev.weekly) L.push('RRULE:FREQ=WEEKLY');
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, `TRIGGER:-PT${ev.remind || 60}M`, 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR'); return L.join('\r\n');
}
function downloadICS(list, name) {
  if (!list.length) { toast('אין אירועים להעביר'); return; }
  const url = URL.createObjectURL(new Blob([buildICS(list)], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = (name || 'לוז').slice(0, 30) + '.ics'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- reminders while open ---------- */
function tick() {
  if (view === 'day' || view === 'week') { const st = $('#main').scrollTop; render(); $('#main').scrollTop = st; }
  const now = new Date(); let done = {}; try { done = JSON.parse(localStorage.getItem(NKEY)) || {}; } catch {}
  for (let i = 0; i < 2; i++) {
    const ds = ymd(addDays(now, i));
    for (const ev of dayEvents(ds)) {
      const st = parseYmd(ds); st.setMinutes(toMin(ev.start)); const key = ev.id + '@' + ds, lead = (ev.remind || 60) * 60000;
      if (st > now && st - now <= lead && !done[key]) {
        done[key] = 1; localStorage.setItem(NKEY, JSON.stringify(done));
        const body = `מתחיל ב-${ev.start}${ev.place ? ', ' + ev.place : ''}`;
        if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker?.controller)
          navigator.serviceWorker.ready.then(r => r.showNotification(ev.title, { body, icon: 'icons/icon-192.png', tag: key }));
        toast(`${ev.title}: ${body}`);
      }
    }
  }
}

/* ---------- settings ---------- */
const notifState = () => $('#st-notif-state').textContent = !('Notification' in window) ? 'לא נתמך' : Notification.permission === 'granted' ? 'פועל' : 'כבוי';
$('#btn-settings').onclick = () => { notifState(); show('#settings'); };
$('#st-close').onclick = hideAll;
$('#st-cal-all').onclick = () => { const t = todayStr(); downloadICS(events.filter(e => e.weekly || e.date >= t), 'הלוז שלי'); };
$('#st-notif').onclick = async () => { if ('Notification' in window) { await Notification.requestPermission(); notifState(); } };
$('#st-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(events, null, 1)], { type: 'application/json' })); a.download = `גיבוי-לוז-${todayStr()}.json`; a.click(); };
$('#st-import').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const data = JSON.parse(await f.text()); if (!Array.isArray(data)) throw 0; events = data; save(); hideAll(); render(true); toast('הלו״ז שוחזר'); }
  catch { toast('הקובץ לא נקרא. בוחרים קובץ גיבוי של הלו״ז'); }
};

/* ---------- interaction ---------- */
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => setView(b.dataset.view));
$('#title-btn').onclick = () => setView('month');
$('#btn-today').onclick = () => { cur = new Date(); cur.setHours(0, 0, 0, 0); render(true); };
$('#btn-add').onclick = () => openSheet(null, ymd(cur));
$('#scrim').onclick = hideAll;
$('#strip').addEventListener('click', e => { const c = e.target.closest('.dcell'); if (!c) return; cur = parseYmd(c.dataset.ds); if (view === 'week') view = 'day'; setView(view); });
$('#main').addEventListener('click', e => {
  const ev = e.target.closest('[data-id]'); if (ev) { openDetail(ev.dataset.id, ev.dataset.ds); return; }
  if (e.target.closest('[data-new]')) { openSheet(null, todayStr()); return; }
  const mc = e.target.closest('.mc'); if (mc) { cur = parseYmd(mc.dataset.day); setView('day'); return; }
  const col = e.target.closest('.col');
  if (col) { const r = col.getBoundingClientRect(), m = Math.floor(((e.clientY - r.top) / hourPx() * 60) / 30) * 30; openSheet(null, col.dataset.ds, Math.min(m, 23 * 60)); }
});
let sx = null, sy = 0;   // swipe between days / weeks / months
$('#main').addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
$('#main').addEventListener('touchend', e => {
  if (sx === null || view === 'list') return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx > 0 ? 1 : -1);   // RTL: swipe right = forward
}, { passive: true });
addEventListener('keydown', e => { if (!$('#scrim').hidden) { if (e.key === 'Escape') hideAll(); return; } if (e.key === 'ArrowLeft') step(1); if (e.key === 'ArrowRight') step(-1); });

let tt; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3200); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
render(true); tick(); setInterval(tick, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
