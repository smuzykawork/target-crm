// Ранкове повідомлення в Telegram. Запускається з GitHub Actions (див. .github/workflows/telegram.yml).
// Потрібні секрети репозиторію: SUPABASE_URL, SUPABASE_SERVICE_KEY, TELEGRAM_TOKEN, TELEGRAM_CHAT_ID.
// Необов'язково: CRM_URL (посилання на сайт), FORCE_WEEKLY=1 (надіслати тижневий підсумок не в понеділок).
const { SUPABASE_URL, SUPABASE_SERVICE_KEY, TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, CRM_URL, FORCE_WEEKLY } = process.env;
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_KEY, TELEGRAM_TOKEN, TELEGRAM_CHAT_ID })) if (!v) { console.error('Немає секрету ' + k); process.exit(1); }

const TZ = 'Europe/Kyiv';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const isMonday = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date()) === 'Mon';
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(Date.UTC(a, b - 1, c)); };
const ymd = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
const MS = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
const fdate = s => { const d = pd(s); return d.getUTCDate() + ' ' + MS[d.getUTCMonth()]; };
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

async function load() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/items?select=user_id,col,id,data&order=user_id&offset=${from}&limit=1000`, { headers: SUPABASE_SERVICE_KEY.startsWith('sb_') ? { apikey: SUPABASE_SERVICE_KEY } : { apikey: SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + SUPABASE_SERVICE_KEY } });
    if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + await r.text());
    const d = await r.json(); rows.push(...d); if (d.length < 1000) break;
  }
  return rows;
}
const H = SUPABASE_SERVICE_KEY.startsWith('sb_') ? { apikey: SUPABASE_SERVICE_KEY } : { apikey: SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + SUPABASE_SERVICE_KEY };
const rows = await load();
const uid = process.env.CRM_USER_ID || rows[0]?.user_id;
const manual = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
const sentDay = rows.find(r => r.user_id === uid && r.col === 'meta' && r.id === 'notify')?.data?.day;
if (!manual && sentDay === today) { console.log('Сьогодні вже надіслано'); process.exit(0); }
const S = { sources: [], projects: [], tasks: [], fin: [], settings: { base: 'UAH', rates: { UAH: 1, USD: 42, EUR: 49 } } };
for (const r of rows) if (r.user_id === uid) { if (r.col === 'settings') S.settings = { ...S.settings, ...r.data }; else if (S[r.col]) S[r.col].push(r.data); }

const rates = S.settings.rates || {}, base = S.settings.base || 'UAH';
const conv = (a, c) => (+a || 0) * (rates[c || base] || 1) / (rates[base] || 1);
const money = a => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(Math.round(a)) + (base === 'UAH' ? ' грн' : ' ' + base);
const proj = id => S.projects.find(p => p.id === id);
const pname = id => proj(id)?.name || '';
const isAct = p => p.status === 'active' || p.status === 'onboarding';

const open = S.tasks.filter(t => !t.done);
const over = open.filter(t => t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due));
const tod = open.filter(t => t.due === today);
const inc = S.fin.filter(f => f.kind === 'in' && !f.paid);
const payToday = inc.filter(f => f.due === today);
const payLate = inc.filter(f => f.due && f.due < today);
const addMonths = (s, k) => { const d = pd(s), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + k); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return ymd(d); };
const periodEnd = (p, from) => p.payModel === 'week' ? addDays(from, 6) : addDays(addMonths(from, 1), -1);
const monthEnd = s => { const d = pd(s); return ymd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); };
const payDue = p => p.payTiming === 'invoice' ? monthEnd(addDays(p.paidUntil, 1)) : p.payTiming === 'pre' ? addDays(p.paidUntil, 1) : periodEnd(p, addDays(p.paidUntil, 1));
const pu = S.projects.filter(p => isAct(p) && p.payModel !== 'salary' && p.paidUntil && payDue(p) <= addDays(today, 1)).sort((a, b) => payDue(a).localeCompare(payDue(b)));

const L = [];
const task = t => `• ${esc(t.title)}${t.projectId ? ' — <i>' + esc(pname(t.projectId)) + '</i>' : ''}`;
L.push(`<b>Доброго ранку! ${fdate(today)}</b>`);
if (pu.length) { L.push('', '<b>💳 Оплата проєктів</b>'); for (const p of pu) { const due = payDue(p), k = Math.round((pd(due) - pd(today)) / 864e5); L.push(`• ${esc(p.name)} — ${p.payTiming === 'invoice' ? (k < 0 ? `рахунок не оплачено з ${fdate(due)}` : k === 0 ? 'сьогодні кінець місяця, виставити рахунок' : 'завтра кінець місяця, виставити рахунок') : p.payTiming === 'pre' ? (k < 0 ? `не оплачено з ${fdate(due)}, оплатити або стоп` : k === 0 ? 'сьогодні нова оплата наперед' : 'завтра нова оплата наперед') : (k < 0 ? `оплата за роботу прострочена з ${fdate(due)}` : k === 0 ? 'сьогодні оплата за роботу' : 'завтра оплата за роботу')}`); } }
if (over.length) { L.push('', `<b>🔴 Прострочені задачі (${over.length})</b>`); over.slice(0, 15).forEach(t => L.push(task(t) + ` (${fdate(t.due)})`)); }
if (tod.length) { L.push('', `<b>📌 Сьогодні (${tod.length})</b>`); tod.slice(0, 20).forEach(t => L.push(task(t))); }
if (payToday.length) { L.push('', '<b>💰 Мають заплатити сьогодні</b>'); payToday.forEach(f => L.push(`• ${esc(pname(f.projectId) || f.title)} — ${money(conv(f.amount, f.currency))}`)); }
if (payLate.length) { L.push('', `<b>⚠️ Прострочені оплати: ${money(payLate.reduce((s, f) => s + conv(f.amount, f.currency), 0))}</b>`); payLate.sort((a, b) => a.due.localeCompare(b.due)).forEach(f => L.push(`• ${esc(pname(f.projectId) || f.title)} — ${money(conv(f.amount, f.currency))}, з ${fdate(f.due)}`)); }
if (L.length === 1) L.push('', 'На сьогодні все чисто 👌');

if (isMonday || FORCE_WEEKLY) {
  const wEnd = addDays(today, 6), wPrev = addDays(today, -7), m = today.slice(0, 7);
  const weekTasks = open.filter(t => t.due && t.due >= today && t.due <= wEnd).length;
  const weekPay = inc.filter(f => f.due && f.due >= today && f.due <= wEnd).reduce((s, f) => s + conv(f.amount, f.currency), 0);
  const gotWeek = S.fin.filter(f => f.kind === 'in' && f.paid && f.paidDate && f.paidDate >= wPrev && f.paidDate < today).reduce((s, f) => s + conv(f.amount, f.currency), 0);
  const mIn = S.fin.filter(f => f.kind === 'in' && f.period === m), gotM = mIn.filter(f => f.paid).reduce((s, f) => s + conv(f.amount, f.currency), 0), planM = mIn.reduce((s, f) => s + conv(f.amount, f.currency), 0);
  const act = S.projects.filter(isAct).length;
  L.push('', '<b>📊 Тиждень</b>', `• Активних проєктів: ${act}`, `• Задач на тиждень: ${weekTasks}`, `• Очікую оплат цього тижня: ${money(weekPay)}`, `• Отримано за минулий тиждень: ${money(gotWeek)}`, `• За місяць: ${money(gotM)} з ${money(planM)}`);
}
if (CRM_URL) L.push('', `<a href="${esc(CRM_URL)}">Відкрити CRM</a>`);

const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: L.join('\n'), parse_mode: 'HTML', disable_web_page_preview: true }) });
if (!r.ok) { console.error('Telegram', r.status, await r.text()); process.exit(1); }
await fetch(`${SUPABASE_URL}/rest/v1/items?on_conflict=user_id,col,id`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: uid, col: 'meta', id: 'notify', data: { day: today, at: new Date().toISOString() } }) }).catch(() => {});
console.log('Надіслано');
