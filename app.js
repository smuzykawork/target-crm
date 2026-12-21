'use strict';
(() => {
// ───────── helpers ─────────
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [a, b, c] = String(s).split('-').map(Number); return new Date(a, (b || 1) - 1, c || 1); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (s, n) => { const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ymd(d); };
const curMonth = () => today().slice(0, 7);
const dueFor = (m, day) => { const [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate(); return m + '-' + pad(Math.min(Math.max(+day || 31, 1), last)); };
const payMonth = (p, m) => p?.payLag ? addMonths(m + '-01', 1).slice(0, 7) : m; // місяць, у якому приходять гроші за роботу місяця m
const weekStart = s => { const d = pd(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ymd(d); };
const dayLabel = d => +d >= 28 ? 'останній день місяця' : d + ' число';
const MS = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
const MF = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const WD = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WDF = ['', 'понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота', 'неділя'];
const fdate = s => { if (!s) return ''; const d = pd(s); return d.getDate() + ' ' + MS[d.getMonth()]; };
const mname = m => MF[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const rel = s => { const n = Math.round((pd(s) - pd(today())) / 864e5); if (n === 0) return 'сьогодні'; if (n === 1) return 'завтра'; if (n === -1) return 'вчора'; if (n < 0) return fdate(s) + ' (−' + (-n) + ' дн)'; if (n < 7) return WD[pd(s).getDay()] + ', ' + fdate(s); return fdate(s); };
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');

// ───────── constants ─────────
const TYPES = { company: 'Компанія', agency: 'Агенція', own: 'Свій клієнт' };
const STATUS = { lead: 'Лід / перемовини', onboarding: 'Запуск', active: 'В роботі', paused: 'На паузі', done: 'Завершено' };
const PAYM = { month: 'Фікс за місяць', week: 'Фікс за тиждень', percent: '% від рекламного бюджету', hour: 'Погодинно', once: 'Разова оплата', salary: 'У складі ЗП (без суми)' };
const PRIO = { high: 'Високий', mid: 'Звичайний', low: 'Низький' };
const REPEAT = { none: 'Не повторювати', daily: 'Щодня', weekly: 'Щотижня', monthly: 'Щомісяця' };
const PLATF = ['Meta', 'TikTok', 'Google', 'YouTube', 'LinkedIn', 'Telegram Ads', 'X', 'Pinterest'];
const CURS = ['UAH', 'USD', 'EUR'];
const EXPC = ['Сервіси та софт', 'Податки / ЄСВ', 'Креативи / дизайнер', 'Навчання', 'Реклама себе', 'Інше'];
const ONBOARD = ['Бриф: продукт, ЦА, оффер, KPI', 'Отримати доступи: BM, рекламний кабінет, сторінки', 'Перевірити піксель і Conversions API', 'Аналіз конкурентів у бібліотеці реклами', 'ТЗ на креативи / отримати креативи', 'Структура кампаній і запуск тестів', 'Перший звіт клієнту'];
const PRESETS = [
  { title: 'Звіт за місяць', freq: 'month', day: 31, scope: 'all', prio: 'high' },
  { title: 'Перевірити всі кабінети, бюджети й оплату реклами', freq: 'week', day: 1, scope: 'one', prio: 'mid' },
  { title: 'Нові креативи на наступний місяць', freq: 'month', day: 25, scope: 'all', prio: 'mid' },
];
const DEF = { base: 'UAH', rates: { UAH: 1, USD: 42, EUR: 49 }, tax: 0 };
const COLS = ['sources', 'projects', 'tasks', 'fin', 'routines', 'settings'];

// ───────── state & storage ─────────
const S = { sources: [], projects: [], tasks: [], fin: [], routines: [], settings: { ...DEF } };
const CFG = window.CRM_CONFIG || {};
const sb = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null;
let user = null, ready = false, route = 'today', finMonth = curMonth(), pdId = null, syncState = '';
const pf = { type: 'all', status: 'work', q: '' }, tf = { p: '', showDone: false };
const LS_LOCAL = 'crm-local-v2', lsKey = k => k + (user ? '-' + user.id : '');
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
let queue = [];

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400); };
const setSync = s => { syncState = s; for (const e of [$('#sync'), $('#msync')]) { if (!e) continue; e.className = 'sync' + (s === 'error' ? ' err' : ''); e.textContent = !sb ? 'лише цей браузер' : s === 'ok' ? 'збережено' : s === 'pending' ? 'зберігаю…' : s === 'offline' ? 'офлайн, збережу пізніше' : s === 'error' ? 'помилка збереження' : ''; } };

function applyLocal(col, obj, remove) {
  if (col === 'settings') { if (!remove) S.settings = { ...DEF, ...obj, rates: { ...DEF.rates, ...(obj.rates || {}) } }; return; }
  if (!S[col]) return;
  const a = S[col], i = a.findIndex(x => x.id === obj.id);
  if (remove) { if (i >= 0) a.splice(i, 1); } else if (i >= 0) a[i] = obj; else a.push(obj);
}
const persistLocal = () => { if (sb) ls.set(lsKey('crm-cache'), S); else ls.set(LS_LOCAL, S); };
const saveQ = () => ls.set(lsKey('crm-queue'), queue);

let flushing = false;
async function flush() {
  if (!sb || !user || flushing) return;
  if (!navigator.onLine) { setSync(queue.length ? 'offline' : 'ok'); return; }
  flushing = true;
  while (queue.length) {
    const op = queue[0]; let r;
    try {
      if (op.t === 'put') r = await sb.from('items').upsert({ user_id: user.id, col: op.col, id: op.id, data: op.data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,col,id', ignoreDuplicates: !!op.soft });
      else r = await sb.from('items').delete().match({ user_id: user.id, col: op.col, id: op.id });
    } catch (e) { r = { error: e }; }
    if (r.error) { setSync(navigator.onLine ? 'error' : 'offline'); flushing = false; setTimeout(flush, 15000); return; }
    queue.shift(); saveQ();
  }
  flushing = false; setSync('ok');
}
async function put(col, obj, opt = {}) {
  if (!ready) { toast('Дані ще завантажуються'); return; }
  applyLocal(col, obj); persistLocal();
  if (!opt.quiet) render();
  if (sb) { queue.push({ t: 'put', col, id: col === 'settings' ? 'main' : obj.id, data: obj, soft: !!opt.soft }); saveQ(); setSync('pending'); await flush(); }
}
async function del(col, id) {
  if (!ready) return;
  applyLocal(col, { id }, true); persistLocal(); render();
  if (sb) { queue.push({ t: 'del', col, id }); saveQ(); setSync('pending'); await flush(); }
}
async function loadCloud() {
  const n = { sources: [], projects: [], tasks: [], fin: [], routines: [], settings: { ...DEF } };
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('items').select('col,id,data').range(from, from + 999);
    if (error) throw error;
    data.forEach(r => { if (r.col === 'settings') n.settings = { ...DEF, ...r.data, rates: { ...DEF.rates, ...(r.data.rates || {}) } }; else if (n[r.col]) n[r.col].push(r.data); });
    if (data.length < 1000) break;
  }
  Object.assign(S, n);
  queue.forEach(op => applyLocal(op.col, op.t === 'put' ? op.data : { id: op.id }, op.t === 'del'));
  persistLocal();
}

// ───────── domain ─────────
const proj = id => S.projects.find(p => p.id === id);
const src = id => S.sources.find(s => s.id === id);
const conv = (a, c) => { const r = S.settings.rates || DEF.rates; return (+a || 0) * (r[c] || 1) / (r[S.settings.base] || 1); };
const money = (a, c = S.settings.base) => { try { return new Intl.NumberFormat('uk-UA', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(a || 0); } catch (e) { return Math.round(a || 0) + ' ' + c; } };
const sumB = arr => arr.reduce((s, f) => s + conv(f.amount, f.currency), 0);
const isAct = p => p.status === 'active' || p.status === 'onboarding';
const rateFor = (p, m = curMonth()) => { const h = (p.rateHist || []).filter(x => x.from <= m).sort((a, b) => a.from.localeCompare(b.from)); return h.length ? +h[h.length - 1].rate || 0 : +p.rate || 0; };
const monthly = (p, m = curMonth()) => { const r = rateFor(p, m); return p.payModel === 'month' ? r : p.payModel === 'week' ? r * 52 / 12 : p.payModel === 'percent' ? (+p.budget || 0) * r / 100 : 0; };
// сума за місяць з урахуванням старту/завершення і пропорції
const amountFor = (p, m) => {
  let a = monthly(p, m); const ms = m + '-01', me = dueFor(m, 31);
  if (p.start && p.start > me) return 0; if (p.end && p.end < ms) return 0;
  if (p.prorate) { const s = p.start && p.start > ms ? p.start : ms, e = p.end && p.end < me ? p.end : me; const days = Math.round((pd(e) - pd(s)) / 864e5) + 1; a = a * Math.max(0, days) / +me.slice(8); }
  return Math.round(a);
};
const billable = (p, m) => p.payModel !== 'week' && p.payTiming !== 'pre' && p.payTiming !== 'invoice' && (isAct(p) || (p.end && p.end >= m + '-01')) && amountFor(p, m) > 0;
const payLabel = p => { const c = p.currency || 'UAH', r = rateFor(p); switch (p.payModel) { case 'month': return money(r, c) + ' / міс'; case 'week': return money(r, c) + ' / тиждень'; case 'percent': return r + '% ≈ ' + money(monthly(p), c) + ' / міс'; case 'hour': return money(r, c) + ' / год'; case 'once': return money(r, c) + ' разово'; case 'salary': return 'у складі ЗП'; default: return ''; } };
const activeSum = list => sumB(list.filter(isAct).map(p => ({ amount: monthly(p), currency: p.currency })));
const finStatus = f => f.paid ? 'paid' : (f.due && f.due < today() ? 'overdue' : 'wait');
const FST = { paid: 'Отримано', overdue: 'Прострочено', wait: 'Очікується' };
const openTasks = pid => S.tasks.filter(t => t.projectId === pid && !t.done);
const activeP = () => S.projects.filter(isAct);
const typeOf = f => proj(f.projectId)?.type || src(f.sourceId)?.type || 'own';
const barRows = (rows, fmt) => { const mx = Math.max(1, ...rows.map(r => r[1])); return `<div class="bars">${rows.map(([l, v]) => `<div class="br"><span>${esc(l)}</span><i style="width:${Math.max(v > 0 ? 2 : 0, v / mx * 100)}%"></i><b>${esc(fmt(v))}</b></div>`).join('')}</div>`; };

// ───────── «оплачено до» ─────────
const TIMING = { post: 'По закінченню періоду', pre: 'Наперед', invoice: 'По рахунку в кінці місяця (агенція)' };
const monthEnd = s => dueFor(s.slice(0, 7), 31);
const periodEnd = (p, from) => p.payModel === 'week' ? addDays(from, 6) : addDays(addMonths(from, 1), -1);
// наперед: «оплачено до» = кінець оплаченого періоду, далі має бути нова оплата.
// по закінченню: «оплачено до» = до якого числа робота вже оплачена, гроші за наступний період чекаємо в його кінці.
const puState = p => {
  if (!p.paidUntil) return { k: 'none', l: 'не вказано, до якого числа оплачено' };
  const t = today(), d = x => Math.round((pd(x) - pd(t)) / 864e5);
  if (p.payTiming === 'invoice') { const from = addDays(p.paidUntil, 1), due = monthEnd(from), n = d(due);
    if (d(from) > 0) return { k: 'ok', l: 'оплачено до ' + fdate(p.paidUntil) };
    if (n < 0) return { k: 'late', l: `оплачено до ${fdate(p.paidUntil)}, рахунок не оплачено (${-n} дн)` };
    return { k: n <= 3 ? 'soon' : 'wait', l: `оплачено до ${fdate(p.paidUntil)} · далі у рахунку до ${fdate(due)}` }; }
  if (p.payTiming === 'pre') { const n = d(p.paidUntil);
    if (n < 0) return { k: 'late', l: `не оплачено з ${fdate(addDays(p.paidUntil, 1))} — оплатити або стоп` };
    if (n === 0) return { k: 'soon', l: 'оплачено до сьогодні, завтра — нова оплата наперед' };
    if (n <= 3) return { k: 'soon', l: `оплачено до ${n === 1 ? 'завтра' : fdate(p.paidUntil)}, далі — оплата наперед` };
    return { k: 'ok', l: 'оплачено наперед до ' + fdate(p.paidUntil) }; }
  const due = periodEnd(p, addDays(p.paidUntil, 1)), n = d(due);
  if (n < 0) return { k: 'late', l: `оплата за роботу до ${fdate(due)} прострочена (${-n} дн)` };
  if (n <= 3) return { k: 'soon', l: `оплата за роботу ${n === 0 ? 'сьогодні' : n === 1 ? 'завтра' : fdate(due)}` };
  return { k: 'ok', l: `оплачено по ${fdate(p.paidUntil)}, наступна ~${fdate(due)}` };
};
const puSort = p => p.paidUntil ? (p.payTiming === 'invoice' ? monthEnd(addDays(p.paidUntil, 1)) : p.payTiming === 'pre' ? p.paidUntil : periodEnd(p, addDays(p.paidUntil, 1))) : '9999';
const puTracked = p => isAct(p) && p.payModel !== 'salary';
const puRow = p => { const u = puState(p), s = src(p.sourceId); return `<div class="purow"><div><button class="link" data-op="${esc(p.id)}">${esc(p.name)}</button><small class="mut" style="display:block">${esc(s ? s.name : TYPES[p.type])} · ${esc(payLabel(p))} · ${p.payTiming === 'pre' ? 'наперед' : p.payTiming === 'invoice' ? 'рахунок у кінці місяця' : 'по закінченню'}</small><span class="pu ${u.k}">${esc(u.l)}</span></div><div class="btns"><button class="yel" data-puext="${esc(p.id)}" title="Записати оплату і продовжити">Оплатили</button><button data-puset="${esc(p.id)}">Дата</button>${u.k === 'late' || u.k === 'soon' ? `<button class="danger" data-pustop="${esc(p.id)}">Стоп</button>` : ''}</div></div>`; };
function extendPaid(p) {
  const base = p.paidUntil && p.paidUntil >= addDays(today(), -45) ? addDays(p.paidUntil, 1) : (p.start && p.start <= today() && p.start >= addDays(today(), -45) ? p.start : today());
  const ends = { week: addDays(base, 6), '2weeks': addDays(base, 13), month: addDays(addMonths(base, 1), -1) };
  const amt = c => c === 'week' ? (p.payModel === 'week' ? rateFor(p) : '') : c === '2weeks' ? (p.payModel === 'week' ? rateFor(p) * 2 : '') : (p.payModel === 'week' ? '' : amountFor(p, base.slice(0, 7)) || monthly(p, base.slice(0, 7)));
  const def = p.payModel === 'week' ? 'week' : 'month';
  form('Оплатили: ' + p.name, [
    { k: 'cover', l: `За який період (від ${fdate(base)})`, t: 'select', w: 1, o: [['week', `1 тиждень — до ${fdate(ends.week)}`], ['2weeks', `2 тижні — до ${fdate(ends['2weeks'])}`], ['month', `1 місяць — до ${fdate(ends.month)}`], ['date', 'До своєї дати (вкажи нижче)']] },
    { k: 'until', l: 'Своя дата: оплачено до', t: 'date' }, { k: 'amount', l: 'Сума', t: 'number', hint: 'Пусто — тільки продовжити дату, без запису оплати' }, { k: 'currency', l: 'Валюта', t: 'select', o: curO }],
    { cover: def, until: '', amount: amt(def), currency: p.currency || 'UAH' },
    async o => {
      const until = o.cover === 'date' ? o.until : ends[o.cover]; if (!until) { toast('Вкажи дату'); return; }
      const m = base.slice(0, 7), a = +o.amount || 0;
      if (a) { const open = S.fin.filter(f => f.kind === 'in' && f.projectId === p.id && f.period === m && !f.paid);
        const match = o.cover === 'month' && open.length && Math.abs(sumB(open) - conv(a, o.currency)) < 1;
        if (match) for (const f of open) await put('fin', { ...f, paid: true, paidDate: today() }, { quiet: true });
        else await put('fin', { id: uid(), kind: 'in', projectId: p.id, sourceId: p.sourceId || '', title: `Оплата ${fdate(base)} – ${fdate(until)}`, amount: a, currency: o.currency, period: m, due: today(), paid: true, paidDate: today(), created: Date.now() }, { quiet: true }); }
      await put('projects', { ...proj(p.id), paidUntil: until, log: [...(proj(p.id).log || []), { d: today(), t: `Оплачено до ${fdate(until)} ${until.slice(0, 4)}${a ? ' · ' + money(a, o.currency) : ''}` }] });
      toast(`${p.name}: оплачено до ${fdate(until)}`);
    });
}
function setPaid(p) { form('Оплачено до', [{ k: 'paidUntil', l: `${p.name}: до якого числа включно оплачено`, t: 'date', w: 1, hint: 'Напр. проєкт стартував 15-го і оплачений наперед — став 14 або 15 наступного місяця' }], { paidUntil: p.paidUntil || '' },
  o => { put('projects', { ...proj(p.id), paidUntil: o.paidUntil, log: [...(p.log || []), { d: today(), t: o.paidUntil ? 'Оплачено до ' + fdate(o.paidUntil) + ' ' + o.paidUntil.slice(0, 4) : 'Дату оплати прибрано' }] }); toast('Збережено'); }); }
async function stopProject(p) { await put('projects', { ...proj(p.id), status: 'paused', log: [...(p.log || []), { d: today(), t: 'Зупинено: оплата не надійшла' }] }); toast(p.name + ' на паузі'); }

// ───────── регламент (повторювані задачі за проєктами) ─────────
const routineMatches = (r, p) => r.scope === 'all' || r.scope === 'type:' + p.type || r.scope === 'src:' + p.sourceId || r.scope === 'proj:' + p.id;
const scopeLabel = sc => { if (sc === 'one') return 'одна загальна задача'; if (sc === 'all') return 'усі активні проєкти'; const [k, v] = sc.split(':'); if (k === 'type') return 'усі: ' + (v === 'own' ? 'свої клієнти' : v === 'agency' ? 'агенції' : 'компанія'); if (k === 'src') return 'проєкти ' + (src(v)?.name || '—'); if (k === 'proj') return 'проєкт ' + (proj(v)?.name || '—'); return sc; };
const freqLabel = r => r.freq === 'week' ? 'щотижня, ' + WDF[r.day || 1] : 'щомісяця, ' + dayLabel(r.day || 1);
let ensuring = false;
async function ensureRoutines() {
  if (!ready || ensuring || !S.routines.length) return; ensuring = true;
  const t = today(), m = curMonth(), have = new Set(S.tasks.map(x => x.id)), todo = [];
  for (const r of S.routines) {
    if (r.off) continue;
    const occ = [];
    if (r.freq === 'week') { const ws = weekStart(t); occ.push([ws, addDays(ws, (+r.day || 1) - 1)]); const nws = addDays(ws, 7); occ.push([nws, addDays(nws, (+r.day || 1) - 1)]); }
    else { occ.push([m, dueFor(m, r.day)]); const nm = addMonths(m + '-01', 1).slice(0, 7); occ.push([nm, dueFor(nm, r.day)]); }
    const targets = r.scope === 'one' ? [{ id: 'one' }] : S.projects.filter(p => isAct(p) && routineMatches(r, p));
    for (const p of targets) for (const [key, due] of occ) {
      if (due > addDays(t, r.freq === 'week' ? 6 : 10)) continue;           // наступний період показуємо заздалегідь, не раніше
      if (p.start && due < p.start) continue;
      const id = 'rt-' + r.id + '-' + p.id + '-' + key;
      if (!have.has(id)) todo.push({ id, rt: r.id, projectId: p.id === 'one' ? '' : p.id, title: r.title, due, prio: r.prio || 'mid', repeat: 'none', done: false, created: Date.now() });
    }
  }
  for (const x of todo) await put('tasks', x, { soft: true, quiet: true });
  if (todo.length) render();
  ensuring = false;
}

// ───────── rendering ─────────
const tRow = x => { const p = proj(x.projectId), t = today(), cl = x.done ? '' : x.due && x.due < t ? 'over' : x.due === t ? 'tod' : '';
  return `<li class="task ${x.done ? 'done' : ''}"><input type="checkbox" aria-label="Виконано: ${esc(x.title)}" data-done="${esc(x.id)}" ${x.done ? 'checked' : ''}><div><button class="link" data-et="${esc(x.id)}">${esc(x.title)}</button><small>${p ? `<a href="#" data-op="${esc(p.id)}">${esc(p.name)}</a> · ` : ''}<span class="${cl}">${x.due ? esc(rel(x.due)) : 'без дати'}</span>${x.rt ? ' · регламент' : ''}${x.repeat && x.repeat !== 'none' ? ' · ' + esc(REPEAT[x.repeat].toLowerCase()) : ''}</small></div><i class="pr ${esc(x.prio || 'mid')}" title="Пріоритет: ${esc(PRIO[x.prio || 'mid'])}"></i></li>`; };
const payRow = f => { const p = proj(f.projectId), st = finStatus(f); return `<div class="pay"><div><button class="link" data-ef="${esc(f.id)}">${esc(p ? p.name : f.title)}</button><small>${esc(f.title && p ? f.title + ' · ' : '')}${f.due ? 'до ' + esc(fdate(f.due)) : ''}</small></div><div class="btns"><b>${esc(money(f.amount, f.currency))}</b><button class="st ${st}" data-pay="${esc(f.id)}" title="Перемкнути статус оплати">${esc(FST[st])}</button></div></div>`; };

function emptyView() { return `<div class="empty"><h1>Зберімо всі твої проєкти в одному місці</h1><p class="mut">Тут видно, що в роботі, що горить по дедлайнах і скільки тобі мають заплатити.</p><ol><li><b>Перенеси дані</b> зі старої версії: Налаштування → Відновити з копії.</li><li>Або <b>додай джерела</b> (компанію, агенції) і <b>проєкти</b> з умовами оплати.</li><li><b>Налаштуй регламент</b>: звіти, перевірки кабінетів, креативи. Задачі створюватимуться самі.</li></ol><div class="btns"><button class="pri" data-act="settings">Відновити з копії</button><button data-act="add-src">+ Агенція або компанія</button><button data-act="add-proj">+ Проєкт</button></div></div>`; }

function vToday() {
  if (!S.projects.length && !S.tasks.length && !S.sources.length) return emptyView();
  const t = today(), m = curMonth(), open = S.tasks.filter(x => !x.done);
  const over = open.filter(x => x.due && x.due < t).sort(byDue), tod = open.filter(x => x.due === t), soon = open.filter(x => x.due > t && x.due <= addDays(t, 3)).sort(byDue);
  const inM = [...S.fin.filter(f => f.kind === 'in' && f.period === m), ...planRows(m)], got = sumB(inM.filter(f => f.paid)), plan = sumB(inM);
  const debts = S.fin.filter(f => f.kind === 'in' && finStatus(f) === 'overdue').sort(byDue);
  const upc = S.fin.filter(f => f.kind === 'in' && !f.paid && f.due && f.due >= t && f.due <= addDays(t, 7)).sort(byDue);
  const act = activeP(), noAcc = S.projects.filter(p => billable(p, m) && !S.fin.some(f => f.kind === 'in' && f.projectId === p.id && f.period === m)), orphan = act.filter(p => !openTasks(p.id).length);
  const puList = S.projects.filter(p => puTracked(p) && p.paidUntil && ['soon', 'late'].includes(puState(p).k)).sort((a, b) => puSort(a).localeCompare(puSort(b)));
  const head = over.length ? `${over.length} ${plural(over.length, 'прострочена задача', 'прострочені задачі', 'прострочених задач')}. Почни з ${over.length > 1 ? 'них' : 'неї'}` : tod.length ? `${tod.length} ${plural(tod.length, 'задача', 'задачі', 'задач')} на сьогодні` : 'На сьогодні все чисто';
  const d = new Date();
  const byT = [['company', 'Компанія'], ['agency', 'Агенції'], ['own', 'Свої клієнти']].map(([k, l]) => [l, sumB(inM.filter(f => typeOf(f) === k))]);
  const hist = [5, 4, 3, 2, 1, 0].map(i => { const mm = addMonths(m + '-01', -i).slice(0, 7); return [MF[+mm.slice(5) - 1], sumB(S.fin.filter(f => f.kind === 'in' && f.paid && f.period === mm))]; });
  return `<div class="head"><div><p class="mut">${esc(WD[d.getDay()])}, ${esc(fdate(t))}</p><h1>${esc(head)}</h1></div><div class="btns"><button data-act="add-task">+ Задача</button><button data-act="add-proj">+ Проєкт</button><button data-act="add-in">+ Оплата</button></div></div>
  <div class="kpis"><div><b>${act.length}</b><span>проєктів у роботі</span></div><div><b>${esc(money(activeSum(S.projects)))}</b><span>на місяць з активних</span></div><div><b class="${debts.length ? 'over' : ''}">${esc(money(sumB(debts)))}</b><span>прострочені оплати</span></div><div><b>${esc(money(sumB(upc)))}</b><span>мають заплатити за 7 днів</span></div></div>
  <div class="g2"><div>
   ${noAcc.length ? `<div class="alert"><span><b>Не нараховано оплату за ${esc(MF[d.getMonth()].toLowerCase())}:</b> ${esc(noAcc.map(p => p.name).join(', '))}</span><button class="pri" data-act="accrue">Нарахувати місяць</button></div>` : ''}
   ${orphan.length ? `<div class="alert"><span><b>Проєкти без жодної задачі</b>: ${orphan.map(p => `<a href="#" data-op="${esc(p.id)}">${esc(p.name)}</a>`).join(', ')}</span>${S.routines.length ? '' : '<button data-act="routines">Налаштувати регламент</button>'}</div>` : ''}
   ${puList.length ? `<section class="box"><h2>Оплата проєктів <a href="#finance" class="mut" style="font-size:14px;font-weight:600">усі</a></h2>${puList.map(puRow).join('')}</section>` : ''}
   <section class="box"><h2>Задачі <button data-act="add-task">+ Додати</button></h2>
   ${over.length ? `<p class="grp over">Прострочені</p><ul class="tl">${over.map(tRow).join('')}</ul>` : ''}
   <p class="grp">Сьогодні</p>${tod.length ? `<ul class="tl">${tod.map(tRow).join('')}</ul>` : '<p class="mut">На сьогодні задач немає.</p>'}
   ${soon.length ? `<p class="grp">Найближчі 3 дні</p><ul class="tl">${soon.map(tRow).join('')}</ul>` : ''}
   </section></div>
  <div><section class="slab"><small>Отримано за ${esc(MF[d.getMonth()].toLowerCase())}</small><div class="big">${esc(money(got))}</div><small>з ${esc(money(plan))} нарахованого · ще чекаєш ${esc(money(plan - got))}</small><div style="margin-top:16px">${barRows(byT, v => money(v))}</div></section>
  ${debts.length ? `<section class="box"><h2 class="over">Борги по оплатах</h2>${debts.map(payRow).join('')}</section>` : ''}
  <section class="box"><h2>Оплати найближчі 7 днів</h2>${upc.length ? upc.map(payRow).join('') : '<p class="mut">Нічого не очікується.</p>'}</section>
  <section class="box"><h2>Отримано за 6 місяців</h2>${barRows(hist, v => money(v))}</section></div></div>`;
}

function vProjects() {
  const q = pf.q.toLowerCase();
  const list = S.projects.filter(p => (pf.type === 'all' || p.type === pf.type) && (pf.status === 'all' || (pf.status === 'work' ? isAct(p) : p.status === pf.status)) && (!q || [p.name, p.client, p.niche, src(p.sourceId)?.name].join(' ').toLowerCase().includes(q)));
  const ord = { onboarding: 0, active: 1, lead: 2, paused: 3, done: 4 }; list.sort((a, b) => (ord[a.status] - ord[b.status]) || a.name.localeCompare(b.name));
  const seg = (k, v, l) => `<button aria-pressed="${pf[k] === v}" data-pf="${k}" data-v="${v}">${l}</button>`;
  return `<div class="head"><div><h1>Проєкти</h1><p class="mut">${list.length} ${plural(list.length, 'проєкт', 'проєкти', 'проєктів')} · активні дають ${esc(money(activeSum(list)))} / міс</p></div><button class="pri" data-act="add-proj">+ Проєкт</button></div>
  <div class="filters"><input id="pq" type="search" placeholder="Пошук: назва, клієнт, ніша" value="${esc(pf.q)}" aria-label="Пошук проєктів"><div class="seg scroll">${seg('type', 'all', 'Усі')}${seg('type', 'company', 'Компанія')}${seg('type', 'agency', 'Агенції')}${seg('type', 'own', 'Свої')}</div>
  <select id="pst" aria-label="Статус"><option value="work">В роботі й запуск</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}<option value="all">Усі статуси</option></select></div>
  ${list.length ? `<div class="cards">${list.map(pCard).join('')}</div>` : '<p class="mut">Немає проєктів за цим фільтром.</p>'}`;
}
const pCard = p => { const ot = openTasks(p.id).sort(byDue), nx = ot[0], s = src(p.sourceId), debt = S.fin.some(f => f.projectId === p.id && finStatus(f) === 'overdue');
  return `<article class="card" data-op="${esc(p.id)}" tabindex="0"><div class="ch"><span class="dot ${esc(p.status)}"></span><span>${esc(STATUS[p.status] || '')}</span><span class="mut r">${esc(s ? s.name : TYPES[p.type] || '')}</span></div><h3>${esc(p.name)}</h3>${p.client || p.niche ? `<p class="mut">${esc([p.client, p.niche].filter(Boolean).join(' · '))}</p>` : ''}<div class="tags">${(p.platforms || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>${debt ? '<p class="over">Прострочена оплата</p>' : ''}${puTracked(p) && p.paidUntil ? `<span class="pu ${puState(p).k}" style="align-self:start">${esc(puState(p).l)}</span>` : ''}<div class="cf"><b>${esc(payLabel(p))}</b>${ot.length ? `<span class="${nx.due && nx.due < today() ? 'over' : ''}">${ot.length} ${plural(ot.length, 'задача', 'задачі', 'задач')}${nx.due ? ' · ' + esc(rel(nx.due)) : ''}</span>` : (isAct(p) ? '<span class="warn">немає задач</span>' : '')}</div></article>`; };

function vTasks() {
  const t = today(), all = S.tasks.filter(x => !tf.p || x.projectId === tf.p);
  const open = all.filter(x => !x.done).sort(byDue), done = all.filter(x => x.done && !x.skipped).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const wk = addDays(t, 7);
  const G = [['Прострочені', open.filter(x => x.due && x.due < t), 'over'], ['Сьогодні', open.filter(x => x.due === t)], ['Завтра', open.filter(x => x.due === addDays(t, 1))], ['Цього тижня', open.filter(x => x.due > addDays(t, 1) && x.due <= wk)], ['Пізніше', open.filter(x => x.due > wk)], ['Без дати', open.filter(x => !x.due)]];
  const popts = S.projects.filter(p => p.status !== 'done').map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  return `<div class="head"><div><h1>Задачі</h1><p class="mut">${open.length} відкритих</p></div><div class="btns"><button data-act="routines">Регламент${S.routines.length ? ' · ' + S.routines.length : ''}</button><select id="tfp" style="width:auto" aria-label="Фільтр за проєктом"><option value="">Усі проєкти</option>${S.projects.map(p => `<option value="${esc(p.id)}" ${tf.p === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div></div>
  <form class="qadd" id="qa"><input id="qat" placeholder="Що треба зробити?" aria-label="Нова задача" required><select id="qap" aria-label="Проєкт"><option value="">Без проєкту</option>${popts}</select><input type="date" id="qad" value="${t}" aria-label="Дедлайн"><button class="pri">Додати</button></form>
  <section class="box">${G.filter(g => g[1].length).map(([l, a, c]) => `<p class="grp ${c || ''}">${l} · ${a.length}</p><ul class="tl">${a.map(tRow).join('')}</ul>`).join('') || '<p class="mut">Відкритих задач немає.</p>'}</section>
  ${done.length ? `<button data-act="toggle-done">${tf.showDone ? 'Сховати виконані' : 'Показати виконані (' + done.length + ')'}</button>${tf.showDone ? `<section class="box" style="margin-top:12px"><ul class="tl">${done.slice(0, 80).map(tRow).join('')}</ul></section>` : ''}` : ''}`;
}

function vFinance() {
  const m = finMonth, inM = [...S.fin.filter(f => f.kind === 'in' && f.period === m), ...planRows(m)], outM = S.fin.filter(f => f.kind === 'out' && f.period === m);
  const got = sumB(inM.filter(f => f.paid)), wait = sumB(inM.filter(f => finStatus(f) === 'wait')), over = sumB(inM.filter(f => finStatus(f) === 'overdue')), exp = sumB(outM), tax = got * (+S.settings.tax || 0) / 100, net = got - exp - tax;
  const byT = [['company', 'Компанія'], ['agency', 'Агенції'], ['own', 'Свої клієнти']].map(([k, l]) => [l, sumB(inM.filter(f => typeOf(f) === k))]);
  const byP = {}; inM.forEach(f => { const n = proj(f.projectId)?.name || f.title || 'Інше'; byP[n] = (byP[n] || 0) + conv(f.amount, f.currency); });
  const rows = [...inM, ...outM].sort(byDue);
  const puAll = S.projects.filter(puTracked).sort((a, b) => puSort(a).localeCompare(puSort(b)));
  return `<div class="head"><div><h1>Фінанси</h1><div class="mnav" style="margin-top:8px"><button data-mnav="-1" aria-label="Попередній місяць">‹</button><b>${esc(mname(m))}</b><button data-mnav="1" aria-label="Наступний місяць">›</button></div></div><div class="btns"><button class="pri" data-act="accrue">Нарахувати місяць</button><button data-act="add-in">+ Дохід</button><button data-act="add-out">+ Витрата</button></div></div>
  <div class="g2" style="margin-bottom:8px"><section class="slab"><small>Чистими за місяць (після витрат і податку ${esc(S.settings.tax)}%)</small><div class="big">${esc(money(net))}</div><small>Отримано ${esc(money(got))} · витрати ${esc(money(exp))} · податок ${esc(money(tax))}</small></section>
  <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><b>${esc(money(got + wait + over))}</b><span>нараховано</span></div><div><b>${esc(money(got))}</b><span>отримано</span></div><div><b>${esc(money(wait))}</b><span>очікується</span></div><div><b class="${over ? 'over' : ''}">${esc(money(over))}</b><span>прострочено</span></div></div></div>
  <section class="box"><h2>Хто до якого числа оплатив</h2>${puAll.length ? [['invoice', 'Агенції: рахунок у кінці місяця'], ['pre', 'Платять наперед'], ['post', 'Платять по закінченню періоду']].map(([k, l]) => { const a = puAll.filter(p => (p.payTiming || 'post') === k); return a.length ? `<p class="grp">${l} · ${a.length}</p>${a.map(puRow).join('')}` : ''; }).join('') : '<p class="mut">Немає активних проєктів.</p>'}</section>
  <div class="g2"><section class="box"><h2>Усі записи</h2>${rows.length ? `<table class="stack"><thead><tr><th>Що</th><th>Сума</th><th>Дата</th><th>Статус</th></tr></thead><tbody>${rows.map(f => { const p = proj(f.projectId), st = finStatus(f); return `<tr><td data-l="Що"><button class="link" ${f.virt ? `data-op="${esc(f.projectId)}"` : `data-ef="${esc(f.id)}"`}>${esc(p ? p.name : f.title)}</button><br><small class="mut">${esc(f.kind === 'out' ? (f.cat || 'Витрата') : (p ? f.title : TYPES[typeOf(f)]))}</small></td><td data-l="Сума"><b class="${f.kind === 'out' ? 'mut' : ''}">${f.kind === 'out' ? '−' : ''}${esc(money(f.amount, f.currency))}</b></td><td data-l="Дата">${esc(f.due ? fdate(f.due) : '')}</td><td data-l="Статус">${f.virt ? `<span class="st ${st}" style="display:inline-block">${st === 'overdue' ? 'Прострочено' : 'Очікується'}</span>` : f.kind === 'out' ? '<span class="mut">витрата</span>' : `<button class="st ${st}" data-pay="${esc(f.id)}">${esc(FST[st])}</button>`}</td></tr>`; }).join('')}</tbody></table>` : '<p class="mut">За цей місяць записів немає. Натисни «Нарахувати місяць», щоб створити очікувані оплати.</p>'}</section>
  <div><section class="box"><h2>За джерелами</h2>${barRows(byT, v => money(v))}</section><section class="box"><h2>За проєктами</h2>${Object.keys(byP).length ? barRows(Object.entries(byP).sort((a, b) => b[1] - a[1]), v => money(v)) : '<p class="mut">Немає даних.</p>'}</section></div></div>
  <p class="note">Суми в ${esc(S.settings.base)} за курсами з налаштувань: 1 USD = ${esc(S.settings.rates.USD)} грн, 1 EUR = ${esc(S.settings.rates.EUR)} грн.</p>`;
}

function vSources() {
  const m = curMonth();
  const card = (name, type, projects, s) => { const ids = projects.map(p => p.id); const fs = S.fin.filter(f => f.kind === 'in' && (ids.includes(f.projectId) || (s && f.sourceId === s.id)));
    const debt = sumB(fs.filter(f => finStatus(f) === 'overdue')), wait = sumB(fs.filter(f => finStatus(f) === 'wait')), act = projects.filter(isAct);
    return `<article class="card"><div class="ch"><span>${esc(TYPES[type])}</span>${s?.contact ? `<span class="mut r">${esc(s.contact)}</span>` : ''}</div><h3>${esc(name)}</h3>${s?.terms ? `<p class="mut">${esc(s.terms)}</p>` : ''}<div class="tags">${act.map(p => `<span>${esc(p.name)}</span>`).join('') || '<span>немає активних проєктів</span>'}</div><div class="cf"><span>Активні: <b>${esc(money(activeSum(projects)))}</b> / міс</span><span>${debt ? `<span class="over">Борг ${esc(money(debt))}</span>` : wait ? `Чекаєш ${esc(money(wait))}` : 'Без боргів'}</span></div><div class="btns">${act.some(p => p.payTiming === 'pre' || p.payTiming === 'invoice') ? `<button class="yel" data-inv="${esc(s ? s.id : 'own')}">Рахунок на оплату</button>` : ''}<button data-recon="${esc(s ? s.id : 'own')}">Звірка за місяць</button>${s ? `<button data-es="${esc(s.id)}">Редагувати</button>` : ''}</div></article>`; };
  const own = S.projects.filter(p => p.type === 'own' && !p.sourceId);
  const list = [...S.sources].sort((a, b) => (a.type > b.type ? 1 : -1));
  return `<div class="head"><div><h1>Агенції й компанія</h1><p class="mut">Хто дає проєкти, на яких умовах і скільки кожен винен.</p></div><button class="pri" data-act="add-src">+ Додати</button></div>
  <div class="cards">${list.map(s => card(s.name, s.type, S.projects.filter(p => p.sourceId === s.id), s)).join('')}${own.length ? card('Свої клієнти', 'own', own, null) : ''}</div>`;
}

// ───────── звірка з агенцією ─────────
function reconText(sid, m) {
  const s = sid === 'own' ? null : src(sid), projects = sid === 'own' ? S.projects.filter(p => p.type === 'own' && !p.sourceId) : S.projects.filter(p => p.sourceId === sid);
  const name = s ? s.name : 'Свої клієнти', lines = []; let tot = 0, got = 0;
  for (const p of projects) {
    const fs = S.fin.filter(f => f.kind === 'in' && f.projectId === p.id && f.period === m);
    if (fs.length) { const a = sumB(fs), g = sumB(fs.filter(f => f.paid)); tot += a; got += g; lines.push(`• ${p.name} — ${money(a)} — ${g >= a ? 'оплачено' : g > 0 ? 'частково, ' + money(g) : 'очікую оплату'}`); }
    else if (billable(p, m)) { const a = conv(amountFor(p, m), p.currency); tot += a; lines.push(`• ${p.name} — ${money(a)} — очікую оплату`); }
  }
  return `${name} — ${mname(m).toLowerCase()}\n\n${lines.join('\n') || 'Немає проєктів за цей місяць'}\n\nРазом: ${money(tot)}\nОтримано: ${money(got)}\nЗалишок до оплати: ${money(tot - got)}`;
}
function recon(sid, m = curMonth()) {
  const d = $('#dlg'), txt = reconText(sid, m);
  d.innerHTML = `<div><div class="dh"><h2>Звірка</h2><button class="x" data-close aria-label="Закрити">×</button></div><div class="mnav" style="margin-bottom:12px"><button data-rm="-1" aria-label="Попередній місяць">‹</button><b>${esc(mname(m))}</b><button data-rm="1" aria-label="Наступний місяць">›</button></div><p class="pre" id="rtxt">${esc(txt)}</p><div class="fa"><span class="sp"></span><button class="pri" id="rcp">Скопіювати</button></div><p class="note">Надішли цей текст менеджеру агенції, щоб звірити оплати.</p></div>`;
  d.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => recon(sid, addMonths(m + '-01', +b.dataset.rm).slice(0, 7)));
  $('#rcp').onclick = async () => { try { await navigator.clipboard.writeText(txt); toast('Скопійовано'); } catch (e) { toast('Виділи текст і скопіюй вручну'); } };
  if (!d.open) d.showModal();
}

// ───────── очікувані оплати проєктів, що платять за періодами (наперед / рахунок агенції) ─────────
function planRows(m) {
  const out = [];
  for (const p of S.projects) {
    if (!isAct(p) || !p.paidUntil || p.payModel === 'salary' || !['pre', 'invoice'].includes(p.payTiming)) continue;
    const inv = p.payTiming === 'invoice', step = s => p.payModel === 'week' ? addDays(s, 7) : addMonths(s, 1);
    let from = inv ? p.paidUntil : addDays(p.paidUntil, 1);
    for (let i = 0; i < 8 && from.slice(0, 7) <= m; i++, from = step(from)) {
      if (from.slice(0, 7) !== m) continue;
      const to = inv ? step(from) : addDays(step(from), -1);
      out.push({ id: 'v-' + p.id + '-' + from, virt: true, kind: 'in', projectId: p.id, sourceId: p.sourceId || '', title: (inv ? 'За рахунком ' : 'Наперед ') + dm(from) + '–' + dm(to), amount: rateFor(p, m), currency: p.currency || 'UAH', period: m, due: inv ? monthEnd(from) : from, paid: false });
    }
  }
  return out;
}

// ───────── рахунок агенції за періодами «оплачено до» ─────────
const dm = s => { const d = pd(s); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };
const daysBetween = (a, b) => Math.round((pd(b) - pd(a)) / 864e5) + 1;
function invoice(sid) {
  const s = sid === 'own' ? null : src(sid), name = s ? s.name : 'Свої клієнти';
  const list = (sid === 'own' ? S.projects.filter(p => p.type === 'own' && !p.sourceId) : S.projects.filter(p => p.sourceId === sid)).filter(p => isAct(p) && (p.payTiming === 'pre' || p.payTiming === 'invoice') && p.payModel !== 'salary');
  // період агенції: «оплачено до 15.12» → наступний 15.12–15.01 (дата кінця = дата початку наступного)
  const lastPay = p => S.fin.filter(f => f.kind === 'in' && f.projectId === p.id && f.paid).sort((a, b) => (b.paidDate || b.due || '').localeCompare(a.paidDate || a.due || ''))[0];
  const rows = list.map(p => { const from = p.paidUntil || p.start || today(), full = p.payModel === 'week' ? addDays(from, 7) : addMonths(from, 1), lp = lastPay(p);
    return { p, from, full, to: full, amount: rateFor(p), on: true, was: p.paidUntil, wasAmt: lp ? +lp.amount : 0 }; });
  const wasTxt = r => r.was ? `оплачено до ${dm(r.was)}${r.wasAmt ? ' (' + money(r.wasAmt, r.p.currency) + ')' : ''}` : 'раніше не оплачувався';
  const d = $('#dlg');
  const text = () => { const on = rows.filter(r => r.on), tot = on.reduce((x, r) => x + conv(r.amount, r.p.currency), 0);
    return `${name} — на оплату\n\n${on.map(r => `${r.p.name}\n   ${wasTxt(r)}\n   до оплати ${dm(r.from)}–${dm(r.to)} — ${money(r.amount, r.p.currency)}`).join('\n') || '—'}\n\nРазом: ${money(tot)}`; };
  d.innerHTML = `<div><div class="dh"><div><h2>Рахунок на оплату</h2><p class="mut" style="margin:4px 0 0">${esc(name)}: наступний період кожного проєкту від дати «оплачено до». Якщо проєкт закінчується раніше, зміни дату «до», і сума перерахується.</p></div><button class="x" data-close aria-label="Закрити">×</button></div>
  ${rows.length ? `<table class="stack"><thead><tr><th></th><th>Проєкт</th><th>Було</th><th>Від</th><th>До</th><th>Сума</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td data-l="У рахунку"><input type="checkbox" data-ion="${i}" checked aria-label="Включити ${esc(r.p.name)}" style="width:22px;height:22px;min-height:0"></td><td data-l="Проєкт"><b>${esc(r.p.name)}</b>${r.p.paidUntil ? '' : '<br><small class="warn">дата «оплачено до» не вказана</small>'}</td><td data-l="Було">${esc(r.was ? 'до ' + dm(r.was) + (r.wasAmt ? ' · ' + money(r.wasAmt, r.p.currency) : '') : '—')}</td><td data-l="Від">${esc(dm(r.from))}</td><td data-l="До"><input type="date" data-ito="${i}" value="${r.to}" style="min-height:38px;padding:6px 8px"></td><td data-l="Сума"><input type="number" inputmode="decimal" data-iam="${i}" value="${r.amount}" style="min-height:38px;padding:6px 8px;max-width:8em"></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Немає активних проєктів з оплатою наперед.</p>'}
  <p class="pre" id="itxt"></p>
  <div class="fa"><button id="icp">Скопіювати рахунок</button><span class="sp"></span><button class="pri" id="ipaid">Агенція оплатила</button></div>
  <p class="note">«Агенція оплатила» запише оплату по кожному відміченому проєкту й продовжить «оплачено до».</p></div>`;
  const upd = () => { $('#itxt').textContent = text(); }; upd();
  d.querySelectorAll('[data-ion]').forEach(e => e.onchange = () => { rows[+e.dataset.ion].on = e.checked; upd(); });
  d.querySelectorAll('[data-iam]').forEach(e => e.oninput = () => { rows[+e.dataset.iam].amount = +e.value || 0; upd(); });
  d.querySelectorAll('[data-ito]').forEach(e => e.onchange = () => { const r = rows[+e.dataset.ito]; if (!e.value || e.value <= r.from) { e.value = r.to; return; } r.to = e.value;
    r.amount = Math.round(rateFor(r.p) * Math.min(1, (daysBetween(r.from, r.to) - 1) / (daysBetween(r.from, r.full) - 1))); d.querySelector(`[data-iam="${e.dataset.ito}"]`).value = r.amount; upd(); });
  $('#icp').onclick = async () => { try { await navigator.clipboard.writeText(text()); toast('Скопійовано'); } catch (e) { toast('Виділи текст і скопіюй вручну'); } };
  $('#ipaid').onclick = async e => { const b = e.target, on = rows.filter(r => r.on && r.amount > 0); if (!on.length) return;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Так, оплачено ${on.length} ${plural(on.length, 'проєкт', 'проєкти', 'проєктів')}`; return; }
    b.disabled = true;
    for (const r of on) { const p = proj(r.p.id);
      await put('fin', { id: uid(), kind: 'in', projectId: p.id, sourceId: p.sourceId || '', title: `Оплата ${dm(r.from)}–${dm(r.to)}`, amount: r.amount, currency: p.currency || 'UAH', period: r.from.slice(0, 7), due: today(), paid: true, paidDate: today(), created: Date.now() }, { quiet: true });
      await put('projects', { ...p, paidUntil: r.to, log: [...(p.log || []), { d: today(), t: `Оплачено ${dm(r.from)}–${dm(r.to)} · ${money(r.amount, p.currency)}` }] }, { quiet: true }); }
    d.close(); render(); toast(`Записано оплату: ${on.length} ${plural(on.length, 'проєкт', 'проєкти', 'проєктів')}`); };
  if (!d.open) d.showModal();
}

// ───────── проєкт ─────────
function pdHtml(p) {
  const ts = S.tasks.filter(t => t.projectId === p.id), open = ts.filter(t => !t.done).sort(byDue), done = ts.filter(t => t.done && !t.skipped).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 5);
  const fs = S.fin.filter(f => f.projectId === p.id).sort((a, b) => (b.due || '').localeCompare(a.due || '')), s = src(p.sourceId);
  const total = sumB(fs.filter(f => f.kind === 'in' && f.paid)), rts = S.routines.filter(r => routineMatches(r, p) && !r.off);
  const info = [['Клієнт', p.client], ['Ніша', p.niche], ['Платформи', (p.platforms || []).join(', ')], ['Оплата', payLabel(p)], ['Рекламний бюджет', p.budget ? money(p.budget, p.currency) + ' / міс' : ''], ['KPI', p.kpi], ['Коли платить', TIMING[p.payTiming || 'post']], ['День оплати', p.payDay ? (p.payDay2 ? '50% — ' + dayLabel(p.payDay) + ', 50% — ' + dayLabel(p.payDay2) : dayLabel(p.payDay)) + (p.payLag ? ' наступного місяця' : '') : ''], ['Старт', p.start ? fdate(p.start) + ' ' + p.start.slice(0, 4) : ''], ['Завершення', p.end ? fdate(p.end) + ' ' + p.end.slice(0, 4) : ''], ['Неповний місяць', p.prorate ? 'рахується пропорційно' : ''], ['Заробив за весь час', money(total)]].filter(x => x[1]);
  const hist = (p.rateHist || []).slice().sort((a, b) => a.from.localeCompare(b.from));
  return `<div><div class="dh"><div><p class="mut" style="margin:0">${esc(TYPES[p.type] || '')}${s ? ' · ' + esc(s.name) : ''}</p><h2>${esc(p.name)}</h2></div><button class="x" data-close aria-label="Закрити">×</button></div>
  <div class="btns"><select id="pdst" style="width:auto" aria-label="Статус">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button data-ep="${esc(p.id)}">Редагувати</button></div>
  ${p.payModel !== 'salary' ? `<div class="box" style="background:var(--soft);margin:16px 0 0;padding:6px 14px">${puRow(p)}</div>` : ''}
  <dl class="info">${info.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
  ${hist.length > 1 ? `<div class="sec"><h3>Історія ставки</h3><ul class="log">${hist.map(h => `<li><small>${h.from < '2001' ? 'спочатку' : 'з ' + esc(mname(h.from).toLowerCase())}</small>${esc(money(h.rate, p.currency))}</li>`).join('')}</ul></div>` : ''}
  ${p.links ? `<div class="sec"><h3>Посилання</h3><p class="pre">${esc(p.links)}</p></div>` : ''}${p.access ? `<div class="sec"><h3>Доступи</h3><p class="pre">${esc(p.access)}</p></div>` : ''}${p.notes ? `<div class="sec"><h3>Нотатки</h3><p class="pre">${esc(p.notes)}</p></div>` : ''}
  <div class="sec"><h3>Задачі · ${open.length}</h3><form class="qadd" id="pdq" style="grid-template-columns:minmax(0,1fr) minmax(0,10em) auto"><input id="pdqt" placeholder="Нова задача по проєкту" aria-label="Нова задача" required><input type="date" id="pdqd" value="${today()}" aria-label="Дедлайн"><button class="pri">Додати</button></form><ul class="tl">${open.map(tRow).join('')}${done.map(tRow).join('')}</ul>
  <p class="mut" style="font-size:14px;margin-top:10px">Регламент: ${rts.length ? esc(rts.map(r => r.title + ' (' + freqLabel(r) + ')').join('; ')) : 'немає'} · <button class="link" data-act="routines" style="font-weight:700">налаштувати</button></p></div>
  <div class="sec"><h3>Оплати й витрати <button data-act="add-in" data-p="${esc(p.id)}">+ Оплата</button></h3>${fs.length ? fs.map(f => f.kind === 'in' ? payRow(f) : `<div class="pay"><div><button class="link" data-ef="${esc(f.id)}">${esc(f.title)}</button><small>витрата · ${esc(fdate(f.due))}</small></div><b>−${esc(money(f.amount, f.currency))}</b></div>`).join('') : '<p class="mut">Ще немає записів.</p>'}</div>
  <div class="sec"><h3>Журнал проєкту</h3><form id="pdl" style="display:grid;gap:8px"><textarea id="pdlt" rows="2" placeholder="Що зроблено, результати тестів, домовленості" aria-label="Запис у журнал"></textarea><button style="justify-self:start">Записати</button></form><ul class="log">${(p.log || []).slice().reverse().map(l => `<li><small>${esc(fdate(l.d))}</small>${esc(l.t)}</li>`).join('')}</ul></div></div>`;
}
function openProject(id) { pdId = id; const d = $('#pd'); drawPd(); if (!d.open) d.showModal(); }
function drawPd() { const p = proj(pdId), d = $('#pd'); if (!p) { if (d.open) d.close(); return; }
  const st = d.querySelector('#pdlt')?.value || '', qt = d.querySelector('#pdqt')?.value || '', sc = d.scrollTop; d.innerHTML = pdHtml(p); d.scrollTop = sc; if (st) $('#pdlt').value = st; if (qt) $('#pdqt').value = qt;
  $('#pdst').onchange = e => put('projects', { ...p, status: e.target.value });
  $('#pdq').onsubmit = e => { e.preventDefault(); const t = $('#pdqt').value.trim(); if (!t) return; $('#pdqt').value = ''; put('tasks', { id: uid(), projectId: p.id, title: t, due: $('#pdqd').value, prio: 'mid', repeat: 'none', done: false, created: Date.now() }); };
  $('#pdl').onsubmit = e => { e.preventDefault(); const t = $('#pdlt').value.trim(); if (!t) return; $('#pdlt').value = ''; put('projects', { ...p, log: [...(p.log || []), { d: today(), t }] }); };
}
$('#pd').addEventListener('close', () => { pdId = null; });

// ───────── forms ─────────
function field(f, v) { const id = 'f_' + f.k;
  if (f.t === 'check') return `<label class="chk w"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}>${esc(f.l)}</label>`;
  if (f.t === 'multi') return `<fieldset class="w"><legend>${esc(f.l)}</legend><div class="chips">${f.o.map(o => `<label class="chip"><input type="checkbox" name="${f.k}" value="${esc(o)}" ${(v || []).includes(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div></fieldset>`;
  let inp; if (f.t === 'select') inp = `<select id="${id}">${f.o.map(([a, b]) => `<option value="${esc(a)}" ${String(v ?? '') === String(a) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  else if (f.t === 'area') inp = `<textarea id="${id}" rows="${f.rows || 3}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>${esc(v)}</textarea>`;
  else inp = `<input id="${id}" type="${f.t || 'text'}" ${f.t === 'number' ? 'step="any" inputmode="decimal"' : ''} value="${esc(v)}" ${f.req ? 'required' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
  return `<div class="fld ${f.w || f.t === 'area' ? 'w' : ''}"><label for="${id}">${esc(f.l)}</label>${inp}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`; }
function form(title, fields, val, onSave, onDel, delLabel) {
  const d = $('#dlg'); d.innerHTML = `<form id="frm"><div class="dh"><h2>${esc(title)}</h2><button type="button" class="x" data-close aria-label="Закрити">×</button></div><div class="fg">${fields.map(f => field(f, val[f.k])).join('')}</div><div class="fa">${onDel ? `<button type="button" class="danger" id="fdel">${esc(delLabel || 'Видалити')}</button>` : ''}<span class="sp"></span><button type="button" data-close>Скасувати</button><button class="pri">Зберегти</button></div></form>`;
  const fr = $('#frm');
  fr.onsubmit = e => { e.preventDefault(); const o = { ...val }; fields.forEach(f => { const el = $('#f_' + f.k); if (f.t === 'multi') o[f.k] = [...fr.querySelectorAll(`input[name="${f.k}"]:checked`)].map(i => i.value); else if (f.t === 'check') o[f.k] = el.checked; else if (f.t === 'number') o[f.k] = el.value === '' ? '' : +el.value; else o[f.k] = el.value.trim(); }); d.close(); onSave(o); };
  if (onDel) { const b = $('#fdel'); b.onclick = () => { if (b.dataset.sure) { d.close(); onDel(); } else { b.dataset.sure = 1; b.textContent = 'Точно?'; } }; }
  d.showModal(); setTimeout(() => fr.querySelector('input:not([type=checkbox]),select,textarea')?.focus(), 30); }

const srcOpts = () => [['', 'Без джерела (мій клієнт)'], ...S.sources.map(s => [s.id, s.name + ' · ' + TYPES[s.type]])];
const projOpts = (none = 'Без проєкту') => [['', none], ...S.projects.filter(p => p.status !== 'done').map(p => [p.id, p.name])];
const curO = CURS.map(c => [c, c]);

function editProject(p) { const isNew = !p, old = p;
  p = p ? { ...p, rateFrom: curMonth() } : { id: uid(), type: 'own', sourceId: '', status: 'active', payModel: 'month', currency: S.settings.base, payDay: 31, payTiming: 'post', platforms: ['Meta'], start: today(), log: [], created: Date.now(), onboard: true };
  const F = [{ k: 'name', l: 'Назва проєкту', req: 1, w: 1 }, { k: 'sourceId', l: 'Звідки проєкт', t: 'select', o: srcOpts() }, { k: 'type', l: 'Тип (якщо без джерела)', t: 'select', o: Object.entries(TYPES) }, { k: 'client', l: 'Клієнт / контакт' }, { k: 'niche', l: 'Ніша' }, { k: 'status', l: 'Статус', t: 'select', o: Object.entries(STATUS) }, { k: 'platforms', l: 'Платформи', t: 'multi', o: PLATF },
    { k: 'payModel', l: 'Модель оплати', t: 'select', o: Object.entries(PAYM) }, { k: 'payTiming', l: 'Коли платить', t: 'select', o: Object.entries(TIMING) }, { k: 'rate', l: 'Ставка (сума, % або за годину)', t: 'number' }];
  if (!isNew) F.push({ k: 'rateFrom', l: 'Якщо ставка змінилась — з якого місяця', t: 'month', hint: 'Старі місяці лишаться за старою ставкою' });
  F.push({ k: 'currency', l: 'Валюта', t: 'select', o: curO }, { k: 'payDay', l: 'День оплати', t: 'number', hint: '31 = останній день місяця' }, { k: 'payLag', l: 'Гроші за місяць приходять', t: 'select', o: [['0', 'У тому ж місяці'], ['1', 'Наступного місяця (за минулий)']] }, { k: 'payDay2', l: 'Друга половина (50/50), число', t: 'number', hint: 'Лиши пустим, якщо платять одразу' }, { k: 'budget', l: 'Рекламний бюджет / міс', t: 'number' },
    { k: 'start', l: 'Старт', t: 'date' }, { k: 'paidUntil', l: 'Оплачено до (включно)', t: 'date' }, { k: 'end', l: 'Завершення (якщо відомо)', t: 'date' }, { k: 'prorate', l: 'За неповний місяць рахувати пропорційно днях роботи', t: 'check' }, { k: 'kpi', l: 'KPI', ph: 'Напр. CPL ≤ 150 грн', w: 1 },
    { k: 'links', l: 'Посилання', t: 'area', ph: 'Рекламний кабінет, звіт, папка з креативами, сайт' }, { k: 'access', l: 'Доступи', t: 'area', ph: 'ID кабінету, BM, хто дав доступ. Паролі сюди не пиши' }, { k: 'notes', l: 'Нотатки', t: 'area' });
  if (isNew) F.push({ k: 'onboard', l: 'Створити чек-лист запуску (шаблон агенції або стандартний)', t: 'check' });
  form(isNew ? 'Новий проєкт' : 'Редагувати проєкт', F, p, async o => {
    if (o.sourceId && src(o.sourceId)) o.type = src(o.sourceId).type;
    if (!isNew && +o.rate !== +old.rate) { const from = o.rateFrom || curMonth(); let h = (old.rateHist || []).length ? [...old.rateHist] : [{ from: '2000-01', rate: +old.rate || 0 }]; h = h.filter(x => x.from !== from); h.push({ from, rate: +o.rate }); o.rateHist = h.sort((a, b) => a.from.localeCompare(b.from)); }
    o.payLag = +o.payLag || 0; const ob = o.onboard; delete o.onboard; delete o.rateFrom; await put('projects', o);
    if (ob) { const tpl = (src(o.sourceId)?.onboard || '').split('\n').map(x => x.trim()).filter(Boolean); const list = tpl.length ? tpl : ONBOARD;
      for (let i = 0; i < list.length; i++) await put('tasks', { id: uid(), projectId: o.id, title: list[i], due: addDays(today(), Math.floor(i / 2) + (i ? 1 : 0)), prio: i < 3 ? 'high' : 'mid', repeat: 'none', done: false, created: Date.now() }, { quiet: true }); render(); }
    ensureRoutines(); toast(isNew ? 'Проєкт додано' : 'Збережено');
  }, isNew ? null : async () => { for (const t of S.tasks.filter(t => t.projectId === old.id)) await del('tasks', t.id); await del('projects', old.id); toast('Проєкт видалено'); }); }

function editTask(t, pid) { const isNew = !t; t = t || { id: uid(), projectId: pid || '', due: today(), prio: 'mid', repeat: 'none', done: false, created: Date.now() };
  form(isNew ? 'Нова задача' : 'Задача', [{ k: 'title', l: 'Що зробити', req: 1, w: 1 }, { k: 'projectId', l: 'Проєкт', t: 'select', o: projOpts() }, { k: 'due', l: 'Дедлайн', t: 'date' }, { k: 'prio', l: 'Пріоритет', t: 'select', o: Object.entries(PRIO) }, { k: 'repeat', l: 'Повтор', t: 'select', o: Object.entries(REPEAT) }, { k: 'note', l: 'Деталі', t: 'area' }], t,
    o => { put('tasks', o); toast('Збережено'); },
    isNew ? null : () => t.rt ? put('tasks', { ...t, done: true, skipped: true }) : del('tasks', t.id), t.rt ? 'Пропустити цього разу' : 'Видалити'); }

function editFin(f, kind, pid) { const isNew = !f; kind = f?.kind || kind; const p = proj(pid);
  f = f || { id: uid(), kind, projectId: pid || '', title: kind === 'in' ? 'Оплата за ' + mname(finMonth).toLowerCase() : '', amount: p && kind === 'in' ? amountFor(p, finMonth) || '' : '', currency: p?.currency || S.settings.base, period: finMonth, due: kind === 'in' && p?.payDay ? dueFor(payMonth(p, finMonth), p.payDay) : today(), paid: kind === 'out', cat: EXPC[0], created: Date.now() };
  const F = kind === 'in' ? [{ k: 'projectId', l: 'Проєкт', t: 'select', o: projOpts('Без проєкту'), w: 1 }, { k: 'title', l: 'Опис', w: 1 }, { k: 'amount', l: 'Сума', t: 'number', req: 1 }, { k: 'currency', l: 'Валюта', t: 'select', o: curO }, { k: 'period', l: 'За який місяць', t: 'month' }, { k: 'due', l: 'Очікувана дата оплати', t: 'date' }, { k: 'paid', l: 'Гроші вже отримано', t: 'check' }]
    : [{ k: 'title', l: 'На що', req: 1, w: 1 }, { k: 'cat', l: 'Категорія', t: 'select', o: EXPC.map(c => [c, c]) }, { k: 'projectId', l: 'Проєкт (якщо стосується)', t: 'select', o: projOpts('Загальна витрата') }, { k: 'amount', l: 'Сума', t: 'number', req: 1 }, { k: 'currency', l: 'Валюта', t: 'select', o: curO }, { k: 'due', l: 'Дата', t: 'date' }, { k: 'period', l: 'Місяць обліку', t: 'month' }];
  form(kind === 'in' ? (isNew ? 'Нова оплата' : 'Оплата') : (isNew ? 'Нова витрата' : 'Витрата'), F, f, o => { if (o.paid && !o.paidDate) o.paidDate = today(); if (!o.period && o.due) o.period = o.due.slice(0, 7); put('fin', o); toast('Збережено'); }, isNew ? null : () => del('fin', f.id)); }

function editSource(s) { const isNew = !s; s = s || { id: uid(), type: 'agency', created: Date.now() };
  form(isNew ? 'Агенція або компанія' : s.name, [{ k: 'name', l: 'Назва', req: 1, w: 1 }, { k: 'type', l: 'Тип', t: 'select', o: [['agency', 'Агенція'], ['company', 'Компанія (моя робота)']] }, { k: 'contact', l: 'Контакт', ph: '@telegram, менеджер' }, { k: 'terms', l: 'Умови співпраці та оплати', t: 'area' },
    { k: 'onboard', l: 'Чек-лист запуску нового проєкту від цієї агенції', t: 'area', rows: 6, ph: 'Одна задача на рядок. Порожньо = стандартний чек-лист', hint: 'Використовується, коли створюєш новий проєкт від цього джерела' }, { k: 'note', l: 'Нотатки', t: 'area' }], s,
    async o => { await put('sources', o); for (const p of S.projects.filter(p => p.sourceId === o.id && p.type !== o.type)) await put('projects', { ...p, type: o.type }); toast('Збережено'); },
    isNew ? null : async () => { for (const p of S.projects.filter(p => p.sourceId === s.id)) await put('projects', { ...p, sourceId: '', type: 'own' }); await del('sources', s.id); }); }

// ───────── регламент UI ─────────
const scopeOpts = () => [['one', 'Одна загальна задача (без проєкту)'], ['all', 'Окремо для кожного активного проєкту'], ['type:agency', 'Усі проєкти від агенцій'], ['type:own', 'Усі мої клієнти'], ['type:company', 'Усі проєкти компанії'], ...S.sources.map(s => ['src:' + s.id, 'Проєкти: ' + s.name]), ...S.projects.filter(isAct).map(p => ['proj:' + p.id, 'Тільки: ' + p.name])];
function routines() {
  const d = $('#dlg'), list = S.routines.slice().sort((a, b) => a.title.localeCompare(b.title));
  const unused = PRESETS.filter(x => !S.routines.some(r => r.title === x.title));
  d.innerHTML = `<div><div class="dh"><div><h2>Регламент</h2><p class="mut" style="margin:4px 0 0">Повторювані задачі по проєктах. Вони з'являються самі за тиждень-півтора до дедлайну.</p></div><button class="x" data-close aria-label="Закрити">×</button></div>
  <ul class="rlist">${list.map(r => `<li><div><b>${esc(r.title)}</b><small>${esc(freqLabel(r))} · ${esc(scopeLabel(r.scope))}${r.off ? ' · вимкнено' : ''}</small></div><button data-er="${esc(r.id)}">Змінити</button></li>`).join('') || '<li class="mut">Поки порожньо.</li>'}</ul>
  ${unused.length ? `<div class="sec"><h3>Типові</h3><ul class="rlist">${unused.map((x, i) => `<li><div><b>${esc(x.title)}</b><small>${esc(freqLabel(x))} · ${esc(scopeLabel(x.scope))}</small></div><button data-preset="${i}">Додати</button></li>`).join('')}</ul></div>` : ''}
  <div class="fa"><span class="sp"></span><button class="pri" id="radd">+ Своє правило</button></div></div>`;
  d.querySelectorAll('[data-er]').forEach(b => b.onclick = () => editRoutine(S.routines.find(r => r.id === b.dataset.er)));
  d.querySelectorAll('[data-preset]').forEach(b => b.onclick = async () => { await put('routines', { ...unused[+b.dataset.preset], id: uid() }); await ensureRoutines(); routines(); toast('Додано'); });
  $('#radd').onclick = () => editRoutine();
  if (!d.open) d.showModal();
}
function editRoutine(r) { const isNew = !r; r = r || { id: uid(), freq: 'month', day: 31, scope: 'all', prio: 'mid' };
  form(isNew ? 'Нове правило' : 'Правило', [{ k: 'title', l: 'Задача', req: 1, w: 1, ph: 'Напр. Звіт агенції' }, { k: 'scope', l: 'Для яких проєктів', t: 'select', o: scopeOpts(), w: 1 }, { k: 'freq', l: 'Як часто', t: 'select', o: [['month', 'Щомісяця'], ['week', 'Щотижня']] }, { k: 'day', l: 'Число місяця або день тижня', t: 'number', hint: 'Місяць: 1–31 (31 = останній день). Тиждень: 1 = пн … 7 = нд' }, { k: 'prio', l: 'Пріоритет', t: 'select', o: Object.entries(PRIO) }, { k: 'off', l: 'Тимчасово вимкнути', t: 'check' }], r,
    async o => { o.day = Math.max(1, Math.min(o.freq === 'week' ? 7 : 31, +o.day || 1)); await put('routines', o); await ensureRoutines(); routines(); },
    isNew ? null : async () => { await del('routines', r.id); routines(); }); }

// ───────── дії ─────────
async function completeTask(id, val) { const t = S.tasks.find(x => x.id === id); if (!t) return;
  await put('tasks', { ...t, done: val, doneAt: val ? Date.now() : null, skipped: false });
  if (val && t.repeat && t.repeat !== 'none' && !t.spawned) { const b = t.due || today(); const nd = t.repeat === 'daily' ? addDays(b, 1) : t.repeat === 'weekly' ? addDays(b, 7) : addMonths(b, 1);
    await put('tasks', { ...S.tasks.find(x => x.id === id), spawned: true }, { quiet: true });
    await put('tasks', { ...t, id: uid(), due: nd, done: false, doneAt: null, spawned: false, created: Date.now() }); toast('Готово. Наступна: ' + rel(nd)); } }
async function accrue(m) { const list = S.projects.filter(p => billable(p, m) && !S.fin.some(f => f.kind === 'in' && f.projectId === p.id && f.period === m));
  for (const p of list) { const tot = amountFor(p, m), parts = p.payDay2 ? [[p.payDay, Math.round(tot / 2), ' (1/2)'], [p.payDay2, tot - Math.round(tot / 2), ' (2/2)']] : [[p.payDay, tot, '']];
    for (const [day, amt, suf] of parts) await put('fin', { id: uid(), kind: 'in', projectId: p.id, sourceId: p.sourceId || '', title: 'Оплата за ' + mname(m).toLowerCase() + suf, amount: amt, currency: p.currency || 'UAH', period: m, due: dueFor(payMonth(p, m), day), paid: false, created: Date.now() }, { quiet: true }); }
  render(); toast(list.length ? `Нараховано: ${list.length} ${plural(list.length, 'проєкт', 'проєкти', 'проєктів')}` : 'Усе вже нараховано'); }

// ───────── швидке додавання ─────────
const WDMAP = { 'пн': 1, 'понеділок': 1, 'вт': 2, 'вівторок': 2, 'ср': 3, 'середа': 3, 'середу': 3, 'чт': 4, 'четвер': 4, 'пт': 5, "п'ятниця": 5, "п'ятницю": 5, 'пʼятниця': 5, 'пʼятницю': 5, 'сб': 6, 'субота': 6, 'суботу': 6, 'нд': 7, 'неділя': 7, 'неділю': 7 };
function parseQuick(text) {
  let s = ' ' + text.trim() + ' ', due = '', prio = 'mid', projectId = '';
  const low = () => s.toLowerCase(), t = today(), cut = re => { s = s.replace(re, ' '); };
  if (/!|\sтерміново\s/i.test(s)) { prio = 'high'; cut(/!+/g); cut(/\sтерміново\s/i); }
  let m;
  if ((m = low().match(/\s(сьогодні)\s/))) { due = t; cut(/\sсьогодні\s/i); }
  else if ((m = low().match(/\s(післязавтра)\s/))) { due = addDays(t, 2); cut(/\sпіслязавтра\s/i); }
  else if ((m = low().match(/\s(завтра)\s/))) { due = addDays(t, 1); cut(/\sзавтра\s/i); }
  else if ((m = low().match(/\sчерез\s(\d+)\s(дн[іья]в?|день|тижн[іья]в?|тиждень)\s/))) { const n = +m[1] * (/^т/.test(m[2]) ? 7 : 1); due = addDays(t, n); cut(/\sчерез\s\d+\s\S+\s/i); }
  else if ((m = low().match(/\s(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{2,4}))?\s/))) { let y = m[3] ? +m[3] : pd(t).getFullYear(); if (y < 100) y += 2000; let d = `${y}-${pad(m[2])}-${pad(m[1])}`; if (!m[3] && d < t) d = `${y + 1}-${pad(m[2])}-${pad(m[1])}`; due = d; cut(/\s\d{1,2}[.\/]\d{1,2}(?:[.\/]\d{2,4})?\s/); }
  else { for (const [w, n] of Object.entries(WDMAP)) { const re = new RegExp('\\s(?:в\\s|у\\s|до\\s)?' + w + '\\s', 'i'); if (re.test(s)) { const cur = (pd(t).getDay() + 6) % 7 + 1; let diff = n - cur; if (diff <= 0) diff += 7; due = addDays(t, diff); cut(re); break; } } }
  // проєкт: повна назва, потім перше слово назви (від 3 літер)
  const norm = x => x.toLowerCase().replace(/[«»"']/g, '').replace(/\s+/g, ' ').trim();
  const cands = S.projects.filter(p => p.status !== 'done').sort((a, b) => b.name.length - a.name.length);
  for (const p of cands) { const n = norm(p.name.replace(/\(.*?\)/g, '').split(/\s[—-]\s/)[0]); if (n.length >= 2 && norm(s).includes(n)) { projectId = p.id; const re = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); s = norm(s).replace(re, ' '); break; } }
  if (!projectId) for (const p of cands) { const w = norm(p.name).split(/[\s—-]+/)[0]; if (w.length >= 3) { const re = new RegExp('(^|\\s)' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\S*', 'i'); if (re.test(s)) { projectId = p.id; s = s.replace(re, ' '); break; } } }
  let title = s.replace(/\s+/g, ' ').trim().replace(/^[-—:,]\s*/, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return { title, due: due || t, prio, projectId };
}
function quickPreview() { const v = $('#qkIn').value.trim(), h = $('#qkHint'); if (!v) { h.hidden = true; return; } const q = parseQuick(v); h.hidden = false; h.textContent = `«${q.title || '…'}» → ${q.projectId ? proj(q.projectId).name : 'без проєкту'}, ${rel(q.due)}${q.prio === 'high' ? ', високий пріоритет' : ''}`; }
$('#qkIn').addEventListener('input', quickPreview);
$('#qk').addEventListener('submit', async e => { e.preventDefault(); const v = $('#qkIn').value.trim(); if (!v) return; const q = parseQuick(v); if (!q.title) { toast('Напиши, що зробити'); return; }
  await put('tasks', { id: uid(), ...q, repeat: 'none', done: false, created: Date.now() }); $('#qkIn').value = ''; quickPreview(); toast(`Додано: ${q.title}${q.projectId ? ' · ' + proj(q.projectId).name : ''} · ${rel(q.due)}`); });
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) { const mic = $('#qkMic'); mic.hidden = false; let rec = null;
  mic.onclick = () => { if (rec) { rec.stop(); return; } rec = new SR(); rec.lang = 'uk-UA'; rec.interimResults = true;
    rec.onresult = e => { $('#qkIn').value = [...e.results].map(r => r[0].transcript).join(' '); quickPreview(); };
    rec.onend = () => { rec = null; mic.textContent = 'Голос'; $('#qkIn').focus(); }; rec.onerror = () => toast('Не вдалося розпізнати голос');
    mic.textContent = 'Слухаю…'; rec.start(); }; }

// ───────── налаштування ─────────
function settings() { const d = $('#dlg'), st = S.settings;
  d.innerHTML = `<form id="sf"><div class="dh"><h2>Налаштування</h2><button type="button" class="x" data-close aria-label="Закрити">×</button></div><div class="fg">
  <div class="fld"><label for="s_b">Основна валюта</label><select id="s_b">${CURS.map(c => `<option ${st.base === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
  <div class="fld"><label for="s_t">Податок, % від отриманого</label><input id="s_t" type="number" step="any" value="${esc(st.tax)}"></div>
  <div class="fld"><label for="s_u">1 USD у гривнях</label><input id="s_u" type="number" step="any" value="${esc(st.rates.USD)}"></div>
  <div class="fld"><label for="s_e">1 EUR у гривнях</label><input id="s_e" type="number" step="any" value="${esc(st.rates.EUR)}"></div></div>
  <div class="fa"><button type="button" data-act="routines">Регламент</button><span class="sp"></span><button class="pri">Зберегти</button></div>
  <div class="sec"><h3>Резервна копія і перенесення даних</h3><p class="mut">Скопіюй дані й збережи у файл. Щоб відновити або перенести, встав копію нижче.</p><textarea id="s_x" rows="4" aria-label="Дані у форматі JSON" placeholder="Встав сюди резервну копію"></textarea><div class="btns" style="margin-top:8px"><button type="button" id="s_cp">Скопіювати всі дані</button><button type="button" id="s_im">Відновити з копії</button></div></div>
  <div class="sec"><h3>Встановити на телефон</h3><p class="mut">iPhone: відкрий у Safari → «Поділитися» → «На початковий екран». Android: меню Chrome → «Додати на головний екран».</p></div>
  <p class="note">${sb ? 'Дані в Supabase, синхронізуються між пристроями. ' + (user ? 'Акаунт: ' + esc(user.email) : '') : 'Supabase не налаштовано: дані лише в цьому браузері.'}</p>${user ? '<button type="button" id="s_out">Вийти</button>' : ''}</form>`;
  $('#sf').onsubmit = e => { e.preventDefault(); put('settings', { ...st, base: $('#s_b').value, tax: +$('#s_t').value || 0, rates: { UAH: 1, USD: +$('#s_u').value || DEF.rates.USD, EUR: +$('#s_e').value || DEF.rates.EUR } }); d.close(); toast('Збережено'); };
  $('#s_cp').onclick = async () => { const j = JSON.stringify({ sources: S.sources, projects: S.projects, tasks: S.tasks, fin: S.fin, routines: S.routines, settings: S.settings }); $('#s_x').value = j; try { await navigator.clipboard.writeText(j); toast('Скопійовано'); } catch (e) { $('#s_x').select(); toast('Виділено, скопіюй вручну'); } };
  $('#s_im').onclick = async e => { const b = e.target; let j; try { j = JSON.parse($('#s_x').value); } catch (x) { toast('Це не схоже на копію даних'); return; }
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Додати ці дані до поточних?'; return; }
    b.disabled = true; b.textContent = 'Переношу…';
    for (const c of ['sources', 'projects', 'tasks', 'fin', 'routines']) for (const o of (Array.isArray(j[c]) ? j[c] : [])) if (o && o.id) await put(c, o, { quiet: true });
    if (j.settings) await put('settings', { ...DEF, ...j.settings }, { quiet: true }); d.close(); render(); ensureRoutines(); toast('Дані перенесено'); };
  const so = $('#s_out'); if (so) so.onclick = async () => { await sb.auth.signOut(); location.reload(); };
  d.showModal(); }

// ───────── вхід ─────────
function loginView(msg) {
  $('#view').innerHTML = `<form class="login" id="lg"><h1>Вхід у CRM</h1>${msg ? `<p class="${/помилк|невір/i.test(msg) ? 'over' : 'mut'}">${esc(msg)}</p>` : ''}<label class="fld"><span style="font-weight:700">Email</span><input id="lgE" type="email" autocomplete="username" required></label><label class="fld"><span style="font-weight:700">Пароль</span><input id="lgP" type="password" autocomplete="current-password" minlength="6" required></label><button class="pri">Увійти</button><button type="button" id="lgS">Створити акаунт (перший раз)</button></form>`;
  $('#qk').hidden = true;
  $('#lg').onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: $('#lgE').value, password: $('#lgP').value }); if (error) loginView('Помилка входу: ' + (error.message === 'Invalid login credentials' ? 'невірний email або пароль' : error.message)); };
  $('#lgS').onclick = async () => { const email = $('#lgE').value, password = $('#lgP').value; if (!email || password.length < 6) { toast('Введи email і пароль від 6 символів'); return; }
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) loginView('Помилка: ' + error.message); else if (!data.session) loginView('Готово. Підтверди email за посиланням з листа, потім увійди.'); };
}

// ───────── render & events ─────────
function render() {
  if (!ready) return;
  $('#qk').hidden = false;
  document.querySelectorAll('#nav a').forEach(a => { a.toggleAttribute('aria-current', a.dataset.r === route); a.querySelector('em')?.remove(); });
  const t = today(), hot = S.tasks.filter(x => !x.done && x.due && x.due <= t).length, debt = S.fin.filter(f => f.kind === 'in' && finStatus(f) === 'overdue').length;
  const badge = (r, n) => { if (n) { const e = document.createElement('em'); e.textContent = n; document.querySelector(`#nav a[data-r=${r}]`).append(e); } }; badge('tasks', hot); badge('finance', debt);
  const v = $('#view'), ae = document.activeElement?.id, sel = document.activeElement?.selectionStart;
  v.innerHTML = ({ today: vToday, projects: vProjects, tasks: vTasks, finance: vFinance, sources: vSources }[route] || vToday)();
  if (route === 'projects') { $('#pst').value = pf.status; $('#pq').oninput = e => { pf.q = e.target.value; render(); }; }
  if (route === 'tasks') { $('#tfp').onchange = e => { tf.p = e.target.value; render(); }; if (tf.p) $('#qap').value = tf.p;
    $('#qa').onsubmit = e => { e.preventDefault(); const title = $('#qat').value.trim(); if (!title) return; put('tasks', { id: uid(), title, projectId: $('#qap').value, due: $('#qad').value, prio: 'mid', repeat: 'none', done: false, created: Date.now() }); setTimeout(() => $('#qat')?.focus(), 0); }; }
  if (ae === 'pq') { const e = $('#pq'); e.focus(); try { e.setSelectionRange(sel, sel); } catch (x) { } }
  if (pdId && $('#pd').open) drawPd();
  setSync(syncState || 'ok');
}

document.addEventListener('click', e => { const g = e.target.closest('[data-close],[data-act],[data-op],[data-ep],[data-et],[data-ef],[data-es],[data-pay],[data-pf],[data-mnav],[data-recon],[data-puext],[data-puset],[data-pustop],[data-inv]'); if (!g) return;
  if (g.dataset.close !== undefined) { g.closest('dialog').close(); return; }
  if (g.tagName === 'A') e.preventDefault();
  const a = g.dataset;
  if (a.act) ({ 'add-task': () => editTask(null, pdId), 'add-proj': () => editProject(), 'add-in': () => editFin(null, 'in', a.p || ''), 'add-out': () => editFin(null, 'out'), 'add-src': () => editSource(), accrue: () => accrue(route === 'finance' ? finMonth : curMonth()), settings, routines, 'toggle-done': () => { tf.showDone = !tf.showDone; render(); } })[a.act]?.();
  else if (a.op) openProject(a.op); else if (a.ep) editProject(proj(a.ep)); else if (a.et) editTask(S.tasks.find(x => x.id === a.et)); else if (a.ef) editFin(S.fin.find(x => x.id === a.ef)); else if (a.es) editSource(src(a.es)); else if (a.recon) recon(a.recon); else if (a.inv) invoice(a.inv);
  else if (a.puext) extendPaid(proj(a.puext)); else if (a.puset) setPaid(proj(a.puset)); else if (a.pustop) { if (g.dataset.sure) stopProject(proj(a.pustop)); else { g.dataset.sure = 1; g.textContent = 'Точно стоп?'; } }
  else if (a.pay) { const f = S.fin.find(x => x.id === a.pay); if (f) put('fin', { ...f, paid: !f.paid, paidDate: !f.paid ? today() : '' }); }
  else if (a.pf) { pf[a.pf] = a.v; render(); }
  else if (a.mnav) { finMonth = addMonths(finMonth + '-01', +a.mnav).slice(0, 7); render(); }
});
document.addEventListener('change', e => { if (e.target.dataset.done) completeTask(e.target.dataset.done, e.target.checked); if (e.target.id === 'pst') { pf.status = e.target.value; render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('article[data-op]')) e.target.click(); });
const go = () => { const h = location.hash.slice(1); route = ['today', 'projects', 'tasks', 'finance', 'sources'].includes(h) ? h : 'today'; render(); scrollTo(0, 0); };
addEventListener('hashchange', go);
addEventListener('online', flush);

// ───────── старт ─────────
async function startCloud(u) {
  user = u; queue = ls.get(lsKey('crm-queue'), []);
  const cached = ls.get(lsKey('crm-cache'), null);
  if (cached) { Object.assign(S, cached); ready = true; go(); }
  try { await loadCloud(); ready = true; go(); setSync(queue.length ? 'pending' : 'ok'); flush(); ensureRoutines(); }
  catch (e) { if (!cached) { $('#view').innerHTML = `<p class="over">Не вдалося завантажити дані: ${esc(e.message || e)}. Перевір інтернет і config.js.</p>`; return; } setSync('offline'); ready = true; go(); }
  sb.channel('items-' + u.id).on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'user_id=eq.' + u.id }, pl => {
    if (pl.eventType === 'DELETE') { const o = pl.old || {}; if (o.col && o.id) applyLocal(o.col, { id: o.id }, true); }
    else if (pl.new?.col) { if (queue.some(q => q.col === pl.new.col && q.id === pl.new.id)) return; applyLocal(pl.new.col, pl.new.data); }
    persistLocal(); render();
  }).subscribe();
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && navigator.onLine) { try { await flush(); await loadCloud(); render(); ensureRoutines(); } catch (e) { } } });
}
async function init() {
  if (!sb) { const d = ls.get(LS_LOCAL, null); if (d) Object.assign(S, d); S.settings = { ...DEF, ...S.settings }; ready = true; go(); setSync(''); ensureRoutines(); return; }
  const { data } = await sb.auth.getSession();
  if (data.session) startCloud(data.session.user); else loginView();
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_IN' && session && !user) startCloud(session.user); if (ev === 'SIGNED_OUT') location.reload(); });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
setInterval(() => { if (ready && document.visibilityState === 'visible') { render(); ensureRoutines(); } }, 10 * 60 * 1000);
init();
})();
