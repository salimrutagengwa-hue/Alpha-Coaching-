(async () => {
const sb = window.supabase.createClient('https://vxegxrvpjkavflkafhct.supabase.co', 'sb_publishable_CYnHiacXSG7UbXtJhMvEaQ_dvmrW1Zm', { auth: { persistSession: true, autoRefreshToken: true } });
const $ = i => document.getElementById(i), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ses = (await sb.auth.getSession()).data?.session;
if (!ses) return location.replace('../');
const ME = ses.user.email.toLowerCase();

/* dates: always the local day, as YYYY-MM-DD */
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date()), ago = s => Math.round((dt(today()) - dt(s)) / 864e5);
const plus = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const month = s => { const d = dt(s), k = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(k, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
const monday = s => plus(s, -((dt(s).getDay() + 6) % 7));
const nice = s => dt(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const day = s => { const n = ago(s); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : dt(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(dt(s).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), num = v => parseFloat(String(v ?? '').replace(',', '.')) || 0;

/* this device: unsent saves and open workouts */
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem('aos:' + ME + ':' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('aos:' + ME + ':' + k, JSON.stringify(v)); return true; } catch { return false; } } };
let Q = LS.get('q', []), busy = false, tm, qt, undoFn = null, loadedAt = 0;
const S = { p: 'today', c: null, slot: 'all', act: null, exq: '', q: '', form: null, com: null, more: {}, tr: LS.get('tr', {}) };
const saveTr = () => LS.set('tr', S.tr);
let D = null; // {brief, clients, slots, logs, extras, community, checkins, flags, staff, assign}

async function all(col) {
  let out = [], last = '';
  for (;;) {
    let q = sb.from('os_docs').select('id,data').eq('col', col).order('id').limit(1000); if (last) q = q.gt('id', last);
    const r = await q; if (r.error) throw r.error;
    out = out.concat(r.data); if (r.data.length < 1000) return out; last = r.data.at(-1).id;
  }
}
async function load() {
  const b = await sb.rpc('os_brief'); if (b.error) throw b.error;
  const cols = ['clients', 'slots', 'logs', 'extras', 'community', 'checkins'], adm = b.data.role === 'admin';
  const [docs, fl, st, as] = await Promise.all([Promise.all(cols.map(all)), adm ? all('today') : [], adm ? sb.from('os_staff').select('email,role,name,cap') : { data: [] }, sb.from('os_assign').select('coach_email,client_id,since')]);
  if (st.error || as.error) throw st.error || as.error;
  const n = { brief: b.data, adm, flags: Object.fromEntries(fl.map(x => [x.id, x.data])), staff: st.data, assign: as.data };
  cols.forEach((c, i) => n[c] = docs[i].map(x => ({ id: x.id, ...x.data })));
  D = n; Q.forEach(o => apply(o)); loadedAt = Date.now();
}
function apply(o) { // show an unsent save straight away
  if (o.col === 'today') { D.flags[o.id] = o.data; return; }
  const a = D[o.col]; if (!a) return; const i = a.findIndex(x => x.id === o.id), v = { id: o.id, ...o.data }; i < 0 ? a.push(v) : a[i] = v;
}

/* saving: every save goes in the queue first, so a lost signal never loses work */
function put(ops, wait = 0) { const at = Date.now() + wait; ops.forEach(o => { Q = Q.filter(x => !(x.col === o.col && x.id === o.id)); Q.push({ ...o, at }); apply(o); }); if (!LS.set('q', Q)) toast('This device is full. Stay online until it saves.'); clearTimeout(qt); qt = setTimeout(flush, wait + 50); net(); }
async function flush(force) {
  if (busy || !Q.length || !navigator.onLine) return net(); busy = true;
  try {
    for (;;) {
      const o = Q.find(x => force || x.at <= Date.now()); if (!o) break;
      const r = await sb.from('os_docs').upsert({ col: o.col, id: o.id, data: o.data, updated_at: new Date().toISOString() }, { onConflict: 'col,id' });
      if (r.error) { if (r.error.code === '42501') { drop(o); toast('One save was refused. This client may have moved to another coach.'); continue; } break; }
      drop(o);
    }
  } catch { } finally { busy = false; net(); if (Q.length) { clearTimeout(qt); qt = setTimeout(flush, Math.max(300, Math.min(15000, Q[0].at - Date.now() > 0 ? Q[0].at - Date.now() : 15000))); } }
}
const drop = o => { Q = Q.filter(x => x !== o); LS.set('q', Q); };
function net() { const n = Q.filter(x => x.at < Date.now() - 1500).length, off = !navigator.onLine; $('net').hidden = !(off || n); $('net').textContent = off ? (Q.length ? `No internet. ${Q.length} save${Q.length > 1 ? 's' : ''} kept on this device.` : 'No internet. You can keep logging.') : `Sending ${n} save${n > 1 ? 's' : ''}...`; }
addEventListener('online', () => flush(true)); addEventListener('offline', net);
addEventListener('pagehide', () => flush(true));
document.addEventListener('visibilitychange', async () => { if (document.hidden) return flush(true); flush(true); if (D && Date.now() - loadedAt > 60000 && !S.form && !S.act && !$('dlg').open && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { try { await load(); keep(); } catch { } } });

/* reading the data */
const T = { elite: 'Alpha Elite', pt: 'Personal', semi: 'Semi-Private', a84: 'Alpha 84', com: 'Community' }, TC = { elite: 'elite', pt: 'personal', semi: 'semi', a84: 'elite', com: 'community' };
const FM = { rft: 'Rounds for time', amrap: 'AMRAP', emom: 'EMOM', iv: 'Intervals' }, SC = { rft: 'Time (min:sec)', amrap: 'Rounds + reps', emom: 'Rounds completed', iv: 'Rounds completed' };
const cl = i => D.clients.find(c => c.id === i), file = i => D.brief.files[i] || {}, wk = () => monday(today());
const byName = (a, b) => a.name.localeCompare(b.name), coachOf = i => D.assign.find(a => a.client_id === i)?.coach_email || '';
const cname = e => e ? (D.staff.find(s => s.email === e)?.name || D.brief.name || 'Coach') : 'Coach Alpha';
const stage = i => { const p = String(file(i).preg || '').toLowerCase(); return /post|after|birth/.test(p) ? 'After birth' : /^(pregnan|yes)/.test(p) ? 'Pregnant' : p ? '' : null; };
const ck = (i, w = wk()) => D.checkins.find(x => x.clientId === i && x.week === w);
const start = () => D.checkins.reduce((m, x) => !m || x.week < m ? x.week : m, '');
const from = i => { const a = D.assign.find(x => x.client_id === i), s = start(); if (!s) return ''; const j = a?.since ? monday(plus(a.since, 6)) : s; return j > s ? j : s; };
const missed = i => { let n = 0; for (let w = plus(wk(), -7); from(i) && w >= from(i) && !ck(i, w); w = plus(w, -7)) n++; return ck(i) ? 0 : n; };
const score = m => { let e = 0, d = 0; m.forEach(c => { for (let k = 1; k < 5; k++) { const w = plus(wk(), -7 * k); if (from(c.id) && w >= from(c.id)) { e++; if (ck(c.id, w)) d++; } } }); return e ? { r: Math.round(d / e * 100), full: from(m[0].id) && start() <= plus(wk(), -28) } : null; };
const seen = i => [...D.logs, ...D.extras].reduce((m, l) => l.clientId === i && l.date > m && l.date <= today() ? l.date : m, file(i).att || '');
const until = i => { const f = file(i); if (f.start84) return { d: plus(f.start84, 84), set: true }; if (f.pend && (!f.paid || f.pend > f.paid)) return { d: f.pend, set: true }; return f.paid ? { d: month(f.paid), set: false } : null; };
const left = d => { const n = -ago(d); return n < 0 ? `Expired ${-n} day${n < -1 ? 's' : ''} ago` : n === 0 ? 'Expires today' : `${n} day${n > 1 ? 's' : ''} left`; };
const money = i => { const n = num(String(file(i).fee || '').replace(/[^\d.]/g, '')); return n ? n.toLocaleString('en-US') + ' RWF' : 'No price set'; };
const why = c => { const k = ck(c.id) || ck(c.id, plus(wk(), -7)), a = [], m = missed(c.id); if (k?.preg === 'Concern') a.push((stage(c.id) || 'Pregnancy or after birth') + ': concern'); if (k?.pain === 'Pain') a.push('Pain'); if (m > 1) a.push(`Missed ${m} check-ins`); return a; };
const fid = (k, i) => `${k}_${i}_${(k === 'u' && (ck(i) || ck(i, plus(wk(), -7)))?.at) || wk()}`.replace(/[^\w-]/g, ''), off = (k, i) => D.flags[fid(k, i)]?.on;
const tag = c => T[c.type] ? `<span class="t ${TC[c.type]}">${T[c.type]}</span>` : '';
const b = (a, i, t, k = '') => `<button data-a="${a}" data-i="${E(i)}" class="${k}">${t}</button>`;
const sets = l => (l.sets || []).map(x => +x.w ? `${x.w} kg × ${x.r}` : `${x.r} reps`).join(', '), top = l => Math.max(0, ...(l.sets || []).map(x => +x.w || 0));
const met = m => { const f = { ...FM }[m.fmt], mv = (m.moves || []).map(x => [x.r, x.n, x.w && `${x.w} kg`].filter(Boolean).join(' ')).join(', ') || m.stations || '', sc = m.score || (m.sec ? `${Math.floor(m.sec / 60)}:${String(m.sec % 60).padStart(2, '0')}` : m.rt || (m.rr ? `${m.rr}${m.rrep ? ' + ' + m.rrep : ''}${m.capd ? ' reps at the cap' : ''}` : '')); return `<p style="margin-top:5px">${E(m.name || f || 'Conditioning')}${sc ? `: <b>${E(sc)}</b>` : ''}${mv ? `<br><span class="m">${E(mv)}</span>` : ''}${m.notes && !(m.score && m.notes === 'Score: ' + m.score) ? `<br><span class="m">${E(m.notes)}</span>` : ''}</p>`; };
const sess = i => { const m = {}, g = d => m[d] ??= { d, l: [], m: [] }; D.logs.forEach(l => l.clientId === i && l.date && g(l.date).l.push(l)); D.extras.forEach(l => l.clientId === i && l.date && g(l.date).m.push(l)); return Object.values(m).sort((a, z) => a.d < z.d ? 1 : -1).map(x => (x.l.sort((p, q) => (p.o || 0) - (q.o || 0)), x)); };
const hist = x => `<div class="ex"><b>${day(x.d)}</b>${x.l.map(l => `<p style="margin-top:5px">${E(l.ex)}<br><span class="m">${E(sets(l))}</span></p>`).join('')}${x.m.map(met).join('')}</div>`;
const same = (a, z) => String(a).trim().toLowerCase() === String(z).trim().toLowerCase();
const last = (i, ex) => D.logs.filter(l => l.clientId === i && same(l.ex, ex)).sort((a, z) => a.date === z.date ? (z.o || 0) - (a.o || 0) : a.date < z.date ? 1 : -1)[0];
const warn = c => { const k = ck(c.id) || ck(c.id, plus(wk(), -7)); return k && (k.pain === 'Pain' || k.preg === 'Concern') ? `<div class="warn"><b>${k.pain === 'Pain' ? 'Pain' : 'Pregnancy or after-birth concern'} reported on ${nice(k.date)}</b><p>${E(k.note || 'No note was written.')}</p><p class="m">Plan: ${E(k.change.toLowerCase())}. Talk to the client before training.</p></div>` : ''; };
const slot = c => D.slots.find(s => s.id === c.slotId), names = () => [...D.clients].sort(byName);
const chips = () => { const u = D.slots.filter(s => D.clients.some(c => c.slotId === s.id)).sort((a, z) => a.time < z.time ? -1 : 1); return `<div class="chips">${b('slot', 'all', 'Everyone', S.slot === 'all' ? 'p' : '')}${u.map(s => b('slot', s.id, E(s.time), S.slot === s.id ? 'p' : '')).join('')}</div>`; };
const inSlot = () => names().filter(c => S.slot === 'all' || c.slotId === S.slot);
const sec = (id, h, p, rows, empty) => { const l = S.more[id] ? rows : rows.slice(0, 5); return `<section id="${id}"><div class="h"><h2>${h}</h2>${p ? `<p class="m">${p}</p>` : ''}</div>${l.join('') || `<p class="ok" style="padding:15px 0">${empty}</p>`}${rows.length > l.length ? `<div style="padding-top:12px">${b('all', id, `Show all ${rows.length}`)}</div>` : ''}</section>`; };
const row = (c, mid, btn) => `<div class="r"><div><b>${E(c.name)}</b>${tag(c)}${mid}</div><div class="a">${btn}</div></div>`;
const hd = (h, p) => $('top').innerHTML = `<h1>${h}</h1>${p ? `<p>${p}</p>` : ''}`;

/* pages */
function owner() {
  const u = names().filter(c => why(c).length && !off('u', c.id)), x = names().map(c => ({ c, u: until(c.id) })).filter(z => z.u && -ago(z.u.d) <= 7).sort((a, z) => a.u.d < z.u.d ? -1 : 1), no = names().filter(c => !until(c.id)).length;
  const s = names().map(c => ({ c, s: seen(c.id) })).filter(z => (!z.s || ago(z.s) >= 7) && !off('s', z.c.id)).sort((a, z) => a.s < z.s ? -1 : 1), n = u.length + x.length + s.length;
  $('top').innerHTML = `<h1>${n ? `${n} thing${n > 1 ? 's' : ''} to handle` : 'Nothing waiting on you'}</h1><p>${dt(today()).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><div class="k">${[['u', u.length, 'Need you now'], ['x', x.length, 'Expired or 7 days left'], ['s', s.length, 'Silent 7+ days']].map(k => `<button data-a="go" data-i="${k[0]}"><span class="n">${k[1]}</span>${k[2]}</button>`).join('')}</div>`;
  const co = [{ email: '', name: 'Coach Alpha', cap: 0 }, ...D.staff.filter(z => z.role === 'coach')];
  $('main').innerHTML = `<div class="g"><div>${sec('u', 'Need you now', 'Pain, pregnancy concerns and two missed check-ins come here.', u.map(c => { const k = ck(c.id) || ck(c.id, plus(wk(), -7)); return row(c, `<p class="red">${E(why(c).join(', '))}</p><p class="m">${E(cname(coachOf(c.id)))}${k?.note ? `: “${E(k.note)}”` : ''}</p>`, b('msg', c.id + '|u', 'Message', 'p') + b('off', 'u|' + c.id, 'Handled')); }), 'Nobody needs you right now.')}
${sec('x', 'Renewals', `Only you see money.${no ? ` ${no} client${no > 1 ? 's have' : ' has'} no payment date yet.` : ''}`, x.map(({ c, u }) => row(c, `<p><span class="${-ago(u.d) < 3 ? 'red' : ''}">${left(u.d)}</span>, ${c.type === 'a84' ? '84 days' : money(c.id)}</p>${u.set ? '' : '<p class="m">Counted one month from the last payment</p>'}`, b('msg', c.id + '|e', 'Message', 'p') + (c.type === 'a84' ? '' : b('pay', c.id, 'Record payment')))), 'No renewals this week.')}
${sec('s', 'Silent 7+ days', 'No session logged and no attendance marked.', s.map(({ c, s }) => row(c, `<p>${s ? `${ago(s)} days since last session` : 'No session logged yet'}</p><p class="m">${E(cname(coachOf(c.id)))}</p>`, b('msg', c.id + '|s', 'Message', 'p') + b('off', 's|' + c.id, 'Handled'))), 'Everyone has trained this week.')}</div>
<div>${sec('co', 'Your coaches', 'Limits go 5, 10, 15 when check-ins stay at 90% for 4 weeks.', co.map(k => { const m = names().filter(c => coachOf(c.id) === k.email), r = score(m), up = k.cap && k.cap < 15 && m.length && r?.full && r.r >= 90; return `<div class="co"><div class="x"><b>${E(k.name)}</b><span class="n">${r ? r.r + '%' : 'New'}</span></div><div class="x m"><span>${k.cap ? `${m.length} of ${k.cap} clients` : `${m.length} clients`}</span><span>${r ? 'last 4 weeks' : 'no full week yet'}</span></div><div class="bar"><i style="width:${r?.r || 0}%${r?.r >= 90 ? ';background:var(--green)' : ''}"></i></div><p class="m" style="margin-top:8px">This week: ${m.filter(c => ck(c.id)).length} of ${m.length} check-ins done</p>${up ? `<div style="margin-top:10px">${b('cap', k.email + '|' + (k.cap < 10 ? 10 : 15), `Raise limit to ${k.cap < 10 ? 10 : 15}`)}</div>` : ''}</div>`; }), '')}
${checks(true)}</div></div>`;
}
const checks = o => { const m = names().filter(c => !o || !coachOf(c.id)), t = m.filter(c => !ck(c.id)), d = m.filter(c => ck(c.id)); return sec('t', o ? 'Your check-ins this week' : 'To do this week', 'Most take under a minute.', t.map(c => row(c, `<p class="${missed(c.id) > 1 ? 'red' : 'm'}">${missed(c.id) ? `Missed ${missed(c.id)} week${missed(c.id) > 1 ? 's' : ''}` : stage(c.id) || (seen(c.id) ? 'Last trained ' + day(seen(c.id)) : 'No session yet')}</p>`, b('form', c.id, 'Check in', 'p'))), 'All done this week.') + (o ? '' : '</div><div>') + sec('d', 'Done this week', '', d.map(c => { const k = ck(c.id); return row(c, `<p class="m">${E(k.adherence)} done, sleep ${E(k.sleep)}/5, next: ${E(k.change.toLowerCase())}</p>${!o && why(c).length ? '<p class="red">Coach Alpha has been told</p>' : ''}`, b('form', c.id, 'Edit')); }), 'None yet.'); };
function coach() { const n = names().filter(c => !ck(c.id)).length; hd(!D.clients.length ? 'No clients yet' : n ? `${n} check-in${n > 1 ? 's' : ''} left this week` : 'All check-ins done', !D.clients.length ? 'Coach Alpha will add your clients.' : 'Hi ' + E(D.brief.name || 'Coach')); $('main').innerHTML = `<div class="g"><div>${checks(false)}</div></div>`; }
function clients() {
  if (S.c && cl(S.c)) return client(); hd('Clients', 'Pick a class time, then a client.');
  $('main').innerHTML = chips() + `<div class="f"><input id="q" type="search" placeholder="Find a client" aria-label="Find a client" value="${E(S.q)}" style="margin:0 0 6px"></div><section id="cl">${clist()}</section>`;
}
const clist = () => inSlot().filter(c => c.name.toLowerCase().includes(S.q.toLowerCase())).map(c => `<button class="row" data-a="open" data-i="${E(c.id)}"><span><b>${E(c.name)}</b>${tag(c)}<br><span class="m">${slot(c) ? E(slot(c).time) + ', ' : ''}${seen(c.id) ? 'last trained ' + day(seen(c.id)) : 'no session yet'}</span>${why(c).length ? `<br><span class="red">${E(why(c).join(', '))}</span>` : ''}</span><span class="m">Open</span></button>`).join('') || '<p class="m" style="padding:15px 0">No client found.</p>';
function client() {
  const c = cl(S.c), h = sess(c.id), ex = []; h.forEach(x => x.l.forEach(l => ex.some(e => same(e, l.ex)) || ex.push(l.ex))); const q = ex.find(e => same(e, S.exq)) || ex[0], u = until(c.id), k = ck(c.id);
  const by = {}; D.logs.filter(l => l.clientId === c.id && q && same(l.ex, q)).forEach(l => by[l.date] = Math.max(by[l.date] || 0, top(l))); const pt = Object.entries(by).sort((a, z) => a[0] < z[0] ? -1 : 1).slice(-6), mx = Math.max(1, ...pt.map(p => p[1])), g = pt.length > 1 ? +(pt.at(-1)[1] - pt[0][1]).toFixed(2) : 0;
  hd(E(c.name), [T[c.type], slot(c)?.time, D.adm && cname(coachOf(c.id)), stage(c.id)].filter(Boolean).map(E).join(', '));
  $('main').innerHTML = `<div class="a" style="margin-bottom:22px">${b('shutc', '', 'All clients')}${b('train', c.id, S.tr[c.id] ? 'Continue workout' : 'Start workout', 'p')}${b('form', c.id, k ? 'Edit check-in' : 'Weekly check-in')}${D.adm ? b('move', c.id, 'Change coach') : ''}</div>${warn(c)}<div class="g"><div>${ex.length ? `<section><div class="h"><h2>Progress</h2><p class="m">Heaviest set each session, in kg</p></div><div class="chips" style="margin:14px 0 0">${ex.slice(0, 30).map(x => b('exq', x, E(x), x === q ? 'p' : '')).join('')}</div><div class="ch">${pt.map(p => `<div><b>${p[1] || 'BW'}</b><i style="height:${Math.max(3, p[1] / mx * 88)}px"></i>${nice(p[0])}</div>`).join('')}</div><p style="margin-top:12px" class="${g > 0 ? 'ok' : 'm'}">${pt.length < 2 ? 'One session so far' : g > 0 ? `Up ${g} kg` : g < 0 ? `Down ${-g} kg` : 'Same weight so far'}</p></section>` : ''}
${D.adm ? `<section><div class="h"><h2>Plan and payment</h2><p class="m">Only you see this.</p></div><div class="r"><div><b>${c.type === 'a84' ? 'Alpha 84' : money(c.id) + (file(c.id).fee ? ' a month' : '')}</b><p class="${u && -ago(u.d) < 3 ? 'red' : 'm'}">${u ? `${left(u.d)}, ${nice(u.d)}${u.set ? '' : ' (one month from the last payment)'}` : 'No payment date yet'}</p></div><div class="a">${b('msg', c.id + '|e', 'Message', 'p')}${c.type === 'a84' ? '' : b('pay', c.id, 'Record payment')}</div></div></section>` : ''}
<section><div class="h"><h2>Photos, reports and files</h2></div><p style="padding:13px 0">These are in the full tracker, with everything else on this client.</p><a class="btn" href="../?full=1">Open full tracker</a></section></div><section><div class="h"><h2>Workout history</h2></div>${(S.more.h ? h : h.slice(0, 8)).map(hist).join('') || '<p class="m" style="padding:14px 0">No workouts yet.</p>'}${!S.more.h && h.length > 8 ? `<div style="padding-top:14px">${b('all', 'h', `Show all ${h.length} sessions`)}</div>` : ''}</section></div>`;
}
function train() {
  if (S.act && cl(S.act)) return work(); hd('Who is training?', 'Open several people in one class and switch between them.');
  $('main').innerHTML = chips() + `<section>${inSlot().map(c => `<button class="row" data-a="train" data-i="${E(c.id)}"><span><b>${E(c.name)}</b>${tag(c)}<br>${S.tr[c.id] ? '<span class="ok">Workout in progress</span>' : why(c).length ? `<span class="red">${E(why(c).join(', '))}</span>` : `<span class="m">${sess(c.id)[0] ? 'Last: ' + E([...new Set(sess(c.id)[0].l.map(l => l.ex))].slice(0, 4).join(', ') || sess(c.id)[0].m[0]?.name || '') : 'First workout'}</span>`}</span><span class="m">${S.tr[c.id] ? 'Continue' : 'Start'}</span></button>`).join('') || '<p class="m">Nobody at this time.</p>'}</section>`;
}
function work() {
  const c = cl(S.act), w = S.tr[c.id], on = Object.keys(S.tr).filter(cl), F = w.m;
  hd(E(c.name), w.d === today() ? "Today's workout" : 'Workout from ' + day(w.d));
  $('main').innerHTML = `<div class="chips">${on.map(i => b('train', i, E(cl(i).name), i === c.id ? 'p' : '')).join('')}${b('more', '', '+ Client')}</div><div class="form" style="max-width:720px">${warn(c)}<div class="h"><h2>Strength</h2></div>${w.e.map((e, n) => { const l = last(c.id, e.ex); return `<div class="ex"><div class="x"><h3>${E(e.ex)}</h3>${b('rm', n, 'Remove')}</div><p class="m" style="margin:5px 0 4px">${l ? `${day(l.date)}: ${E(sets(l))}` : 'First time. No earlier weight to compare.'}</p><div class="st"><span></span><label>kg</label><label>reps</label><span></span></div>${e.s.map((x, k) => `<div class="st"><b>${k + 1}</b><input inputmode="decimal" autocomplete="off" id="w${n}-${k}" data-k="${n}|${k}|0" aria-label="${E(e.ex)} set ${k + 1} kg" value="${E(x[0])}" placeholder="${E(l?.sets?.[k]?.w || '')}"><input inputmode="numeric" autocomplete="off" id="r${n}-${k}" data-k="${n}|${k}|1" aria-label="${E(e.ex)} set ${k + 1} reps" value="${E(x[1])}" placeholder="${E(l?.sets?.[k]?.r ?? '')}"><button data-a="ds" data-i="${n}|${k}" aria-label="Delete set ${k + 1}">×</button></div>`).join('')}<div class="a" style="margin-top:12px">${b('as', n, 'Add set')}${l ? b('same', n, 'Same as last time') : ''}</div></div>`; }).join('') || '<p class="m" style="padding:14px 0">Add the first exercise.</p>'}<div style="margin:16px 0 32px"><button data-a="pick" style="width:100%">Add exercise</button></div>
<div class="h"><h2>Metcon</h2></div>${F ? `<div style="padding:16px 0"><div class="chips" style="margin-bottom:12px">${Object.keys(FM).map(k => b('fm', k, FM[k], F.fmt === k ? 'p' : '')).join('')}</div><label class="m" for="m-ln">${F.fmt === 'rft' ? 'Rounds' : F.fmt === 'iv' ? 'Work, rest and rounds' : 'Minutes'}</label><input class="in" id="m-ln" data-m="ln" value="${E(F.ln)}" placeholder="${{ rft: '3', iv: '40/20 x 3', amrap: '12', emom: '10' }[F.fmt]}"><label class="m" for="m-mv" style="display:block;margin-top:12px">Movements, one per line</label><textarea id="m-mv" data-m="mv" placeholder="20 DB snatches&#10;10 burpees">${E(F.mv)}</textarea><label class="m" for="m-sc" style="display:block;margin-top:12px">Score: ${SC[F.fmt]}</label><input class="in" id="m-sc" data-m="sc" value="${E(F.sc)}" placeholder="${{ rft: '9:45', amrap: '5 + 12', emom: '10', iv: '3' }[F.fmt]}"><button data-a="nomet" style="margin-top:12px">Remove metcon</button></div>` : `<div style="margin:16px 0 30px"><button data-a="met" style="width:100%">Add metcon</button></div>`}<button class="p" data-a="fin" style="margin-top:10px">Finish workout</button><button data-a="more" style="width:100%;margin-top:10px">Back, keep it open</button></div>`;
}
const labs = x => String(x.lab || '').split(',').map(z => z.trim()).filter(Boolean);
const went = s => { const a = [...(s.people || [])]; (s.blocks || []).forEach(x => (x.rows || []).forEach(r => r.n && !a.some(n => same(n, r.n)) && a.push(r.n))); return a; };
function com() {
  const l = [...D.community].sort((a, z) => (z.date + z.time) < (a.date + a.time) ? -1 : 1), s = l.find(x => x.id === S.com);
  if (!s) { hd('Community sessions', 'Newest first.'); $('main').innerHTML = `<section>${l.map(x => `<button class="row" data-a="com" data-i="${E(x.id)}"><span><b>${E(x.title || 'Session')}</b><br><span class="m">${day(x.date)}${x.time ? ', ' + E(x.time) : ''}, ${went(x).length} attended</span></span><span class="m">Open</span></button>`).join('') || '<p class="m">No sessions yet.</p>'}</section><a class="btn" href="../?full=1">Plan a new session in the full tracker</a>`; return; }
  const who = went(s); hd(E(s.title || 'Session'), `${day(s.date)}${s.time ? ', ' + E(s.time) : ''}. ${who.length} attended.`);
  $('main').innerHTML = `<div class="a" style="margin-bottom:22px">${b('com', '', 'All sessions')}${b('person', '', 'Add person', 'p')}</div><div class="form" style="max-width:820px">${(s.blocks || []).map(x => { const c = labs(x); return `<section><div class="h"><h2>${E(x.t)}</h2></div><pre style="padding:12px 0 6px">${E(x.d)}</pre>${c.length && who.length ? `<div class="scroll" style="overflow-x:auto"><div style="min-width:${120 + 104 * (c.length + 1)}px">${[null, ...who].map(p => { const r = (x.rows || []).find(z => p && same(z.n, p)), st = `grid-template-columns:minmax(100px,1fr) repeat(${c.length + 1},96px)`; return p === null ? `<div class="pp m" style="${st}"><span>Name</span>${c.map(z => `<span>${E(z)}</span>`).join('')}<span>RPE</span></div>` : `<div class="pp" style="${st}"><b>${E(p)}</b>${c.map((z, j) => `<input class="in" data-r="${E(x.id)}" data-p="${E(p)}" data-j="${j}" aria-label="${E(p)}, ${E(z)}" value="${E(r?.c?.[j] ?? '')}">`).join('')}<input class="in" inputmode="decimal" data-r="${E(x.id)}" data-p="${E(p)}" data-j="rp" aria-label="${E(p)}, RPE" value="${E(r?.rp ?? '')}"></div>`; }).join('')}</div></div>` : ''}</section>`; }).join('')}</div>`;
}
/* community rows: read the newest copy, change one cell, save. Queued one after another. */
let chain = Promise.resolve();
const comSave = (id, fn) => chain = chain.then(async () => { const r = await sb.from('os_docs').select('data').eq('col', 'community').eq('id', id).single(); if (r.error) throw r.error; const d = r.data.data; fn(d); const w = await sb.from('os_docs').update({ data: d, updated_at: new Date().toISOString() }).eq('col', 'community').eq('id', id); if (w.error) throw w.error; const i = D.community.findIndex(x => x.id === id); D.community[i] = { id, ...d }; return true; }).catch(() => { toast('Not saved. Community needs internet, so try again.'); return false; });

/* weekly check-in */
const OP = { adherence: ['25%', '50%', '75%', '100%'], sleep: ['1', '2', '3', '4', '5'], pain: ['None', 'Sore', 'Pain'], change: ['Keep the same', 'Add load', 'Go lighter', 'Fix food'] };
const opt = (k, l, o, c = '', bad = '') => `<fieldset><legend>${l}</legend><div class="o ${c}">${o.map(x => `<button type="button" class="${x === bad ? 'bad' : ''}" data-a="set" data-i="${k}|${x}" aria-pressed="${S.form[k] === x}">${x}</button>`).join('')}</div></fieldset>`;
function form() {
  const f = S.form, c = cl(f.id), g = stage(c.id), n = ['adherence', 'sleep', 'pain', 'change', ...(g === '' ? [] : ['preg'])].filter(k => !f[k]).length, h = sess(c.id).filter(x => ago(x.d) < 7);
  hd(E(c.name), `Check-in for the week of ${nice(f.week)}`);
  $('main').innerHTML = `<div class="form"><button data-a="back" style="margin-bottom:22px">Back</button><section style="padding-bottom:26px"><div class="h"><h2>Trained in the last 7 days</h2></div>${h.map(hist).join('') || '<p class="m" style="padding:13px 0">No session logged.</p>'}</section>${opt('adherence', 'How much of the plan was done?', OP.adherence)}${opt('sleep', 'Sleep and recovery (5 is great)', OP.sleep, 'five')}${opt('pain', 'Any pain?', OP.pain, 'three', 'Pain')}${g === '' ? '' : opt('preg', g === 'Pregnant' ? 'Pregnancy' : g ? 'After-birth recovery' : 'Pregnant or after birth?', g ? ['All fine', 'Concern'] : ["Doesn't apply", 'All fine', 'Concern'], 'three', 'Concern')}${opt('change', 'Change for next week', OP.change)}<fieldset><legend>Note (optional)</legend><textarea id="nt" maxlength="300" aria-label="Note">${E(f.note || '')}</textarea></fieldset>${f.pain === 'Pain' || f.preg === 'Concern' ? `<p class="red" style="margin-bottom:14px">${D.adm ? 'This goes to the top of your list.' : 'This goes to the top of Coach Alpha’s list.'}</p>` : ''}<button class="p" data-a="save" ${n ? 'disabled' : ''}>${n ? `${n} answer${n > 1 ? 's' : ''} left` : 'Save check-in'}</button></div>`;
}
function draw() {
  $('tabs').innerHTML = [['today', D.adm ? 'Today' : 'Check-ins'], ['clients', 'Clients'], ['train', 'Train'], ['com', 'Community']].map(x => `<button data-a="page" data-i="${x[0]}" ${S.p === x[0] ? 'aria-current="page"' : ''}>${x[1]}</button>`).join('');
  if (S.form && cl(S.form.id)) return form(); ({ today: D.adm ? owner : coach, clients, train, com })[S.p]();
}
function toast(t, u) { undoFn = u || null; $('toast').innerHTML = `<span>${E(t)}</span>${u ? '<button data-a="undo">Undo</button>' : ''}`; $('toast').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('toast').hidden = true, 6000); }
const up = () => { draw(); scrollTo(0, 0); }, keep = () => { const y = scrollY; draw(); scrollTo(0, y); };
const pull = ids => { const gone = ids.every(i => Q.some(o => o.id === i)); if (gone) { Q = Q.filter(o => !ids.includes(o.id)); LS.set('q', Q); } return gone; };
const dlg = h => { $('dlg').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); };
const wa = p => { let n = String(p || '').replace(/\D/g, '').replace(/^00/, ''); if (/^0\d{9}$/.test(n)) n = '25' + n; else if (/^7\d{8}$/.test(n)) n = '250' + n; return n.length > 9 ? n : ''; };
const HOLD = 6500;
const A = {
  page(i) { S.p = i; S.c = S.act = S.form = S.com = null; up(); }, go: i => $(i).scrollIntoView({ behavior: 'smooth' }), all(i) { S.more[i] = 1; keep(); }, slot(i) { S.slot = i; keep(); }, open(i) { S.p = 'clients'; S.c = i; S.more.h = 0; up(); }, shutc() { S.c = null; up(); }, exq(i) { S.exq = i; keep(); },
  shut: () => $('dlg').close(), undo() { $('toast').hidden = true; const f = undoFn; undoFn = null; f?.(); },
  menu() { dlg(`<h2>${E(D?.brief.name || (D?.adm ? 'Coach Alpha' : 'Menu'))}</h2><div class="l"><a class="btn p" href="../?full=1">Open full tracker</a>${D?.adm ? '<p class="m">Photos, reports, files, new clients, your team, prices and change history are there.</p>' : ''}<button data-a="fresh">Refresh</button><button data-a="out">Sign out</button><button data-a="shut">Close</button></div>`); },
  async fresh() { $('dlg').close(); try { await flush(true); await load(); keep(); toast('Up to date'); } catch { toast('Could not refresh. Check your internet.'); } },
  async out() { await flush(true); if (Q.length) return dlg(`<h2>Not sent yet</h2><p>${Q.length} save${Q.length > 1 ? 's are' : ' is'} still on this device. Connect to the internet before you sign out, or you will lose them.</p><div class="l"><button class="p" data-a="shut">Stay signed in</button></div>`); try { localStorage.removeItem('aos:' + ME + ':tr'); localStorage.removeItem('aos:' + ME + ':q'); } catch { } await sb.auth.signOut(); location.replace('../'); },
  off(i) { const [k, c] = i.split('|'), id = fid(k, c); put([{ col: 'today', id, data: { on: true, by: ME, at: new Date().toISOString() } }], HOLD); keep(); toast(cl(c).name + ': handled', () => { pull([id]) ? delete D.flags[id] : put([{ col: 'today', id, data: { on: false } }]); keep(); }); },
  msg(i) { const [x, k] = i.split('|'), c = cl(x), f = c.name.split(' ')[0], u = until(x), n = u ? -ago(u.d) : null, s = seen(x), fee = file(x).fee ? ` It's ${money(x)}, and you can pay by MoMo.` : '', stay = 'Do you want to keep your place for next month?' + fee, pain = why(c).some(z => !z.startsWith('Missed'));
    const t = k === 'e' ? (n === null ? `Hi ${f}, ${stay}` : n < 0 ? `Hi ${f}, your ${T[c.type] || ''} plan has ended. ${stay}` : `Hi ${f}, your ${T[c.type] || ''} plan ends ${n ? `in ${n} day${n > 1 ? 's' : ''}` : 'today'}. ${stay}`) : k === 'u' && pain ? `Hi ${f}, we saw your check-in. How are you feeling today? Please don't train until we've talked.` : `Hi ${f}, we haven't seen you${s ? ` for ${ago(s)} days` : ' yet'}. Is everything okay? Tell us which day works and we'll plan your next session.`;
    dlg(`<h2>Message ${E(c.name)}</h2><textarea id="mt" data-ph="${wa(file(x).phone)}" style="min-height:150px" aria-label="Message">${E(t)}</textarea><p class="m" style="margin:8px 0 14px">${wa(file(x).phone) ? 'WhatsApp opens with the message ready. You press send.' : 'No number saved, so you will choose the contact in WhatsApp.'}</p><div class="a"><button class="p" data-a="wa">Open WhatsApp</button><button data-a="cp">Copy</button><button data-a="shut">Close</button></div>`); },
  wa() { const m = $('mt'); open('https://wa.me/' + m.dataset.ph + '?text=' + encodeURIComponent(m.value), '_blank', 'noopener'); $('dlg').close(); }, cp() { const m = $('mt'); navigator.clipboard.writeText(m.value).then(() => { $('dlg').close(); toast('Message copied'); }).catch(() => m.select()); },
  pay(i) { const c = cl(i), u = until(i), t = today(), base = u && u.d > t ? u.d : t; dlg(`<h2>Payment from ${E(c.name)}</h2><label class="fl">Amount (RWF)<input class="in" id="pa" inputmode="numeric" value="${E(String(file(i).fee || '').replace(/[^\d]/g, ''))}"></label><label class="fl">Paid on<input class="in" type="date" id="pd" value="${t}" max="${t}"></label><label class="fl">Paid until<input class="in" type="date" id="pu" value="${month(base)}"></label><p class="red" id="pe" style="margin-top:10px" role="alert"></p><div class="a" style="margin-top:10px"><button class="p" data-a="pays" data-i="${E(i)}|${uid()}">Save payment</button><button data-a="shut">Cancel</button></div>`); },
  async pays(i, el) { const [c, id] = i.split('|'), amt = num($('pa').value.replace(/[,\s]/g, '')), d = $('pd').value, u = $('pu').value; if (!amt || !d || !u || u <= d) return $('pe').textContent = 'Check the amount. "Paid until" must be after "Paid on".'; el.disabled = true; let r; try { r = await sb.rpc('os_add_payment', { p_client: c, p_id: id, p_amt: amt, p_date: d, p_until: u }); } catch (e) { r = { error: e }; } if (r.error) { el.disabled = false; return $('pe').textContent = 'Not saved. Check your internet and try again.'; } const f = D.brief.files[c] ??= {}; f.pend = u; f.paid = !f.paid || d > f.paid ? d : f.paid; f.fee ||= String(amt); $('dlg').close(); keep(); toast(`${cl(c).name}: paid until ${nice(u)}`); },
  move(i) { const c = cl(i), e = coachOf(i); dlg(`<h2>Coach for ${E(c.name)}</h2><p class="m">Now with ${E(cname(e))}. The new coach will see this client's full training history.</p><div class="l">${[{ email: '', name: 'Coach Alpha' }, ...D.staff.filter(s => s.role === 'coach')].filter(s => s.email !== e).map(s => { const n = names().filter(z => coachOf(z.id) === s.email).length, full = s.cap && n >= s.cap; return `<button data-a="mv" data-i="${E(i)}|${E(s.email)}" ${full ? 'disabled' : ''}>${E(s.name)}: ${s.cap ? `${n} of ${s.cap} clients${full ? ', full' : ''}` : `${n} clients`}</button>`; }).join('')}<button data-a="shut">Cancel</button></div>`); },
  async mv(i) { const [c, e] = i.split('|'), old = coachOf(c); const go = async to => { const r = await sb.rpc('os_reassign', { p_client: c, p_email: to || null }).catch(x => ({ error: x })); if (r.error) { toast('Not changed. Check your internet and try again.'); return false; } D.assign = D.assign.filter(a => a.client_id !== c); if (to) D.assign.push({ coach_email: to, client_id: c, since: today() }); keep(); return true; }; $('dlg').close(); if (await go(e)) toast(`${cl(c).name} is now with ${cname(e)}`, () => go(old)); },
  async cap(i) { const [e, n] = i.split('|'), r = await sb.from('os_staff').update({ cap: +n }).eq('email', e); if (r.error) return toast('Not changed. Check your internet.'); D.staff.find(s => s.email === e).cap = +n; keep(); toast(`${cname(e)} can now take ${n} clients`); },
  form(i) { const k = ck(i); S.form = { ...(k || {}), id: i, week: wk() }; up(); }, back() { S.form = null; up(); }, set(i) { const [k, v] = i.split('|'); S.form[k] = v; keep(); document.querySelector(`[data-i="${CSS.escape(i)}"]`)?.focus({ preventScroll: true }); },
  save() { const f = S.form, c = cl(f.id), id = c.id + '_' + f.week, old = ck(c.id, f.week), d = { clientId: c.id, week: f.week, date: today(), at: Date.now().toString(36), by: ME, adherence: f.adherence, sleep: f.sleep, pain: f.pain, change: f.change, note: (f.note || '').trim() }; if (f.preg) d.preg = f.preg; put([{ col: 'checkins', id, data: d }], HOLD); S.form = null; up(); toast(c.name + ' saved', () => { if (pull([id]) && !old) D.checkins = D.checkins.filter(x => x.id !== id); else if (old) { const { id: _, ...o } = old; put([{ col: 'checkins', id, data: o }]); } else { toast('Already sent. Tap Edit to change it.'); } keep(); }); },
  train(i) { S.tr[i] ??= { d: today(), e: [], m: null }; const w = S.tr[i]; if (!w.e.length && !w.m) w.d = today(); saveTr(); S.p = 'train'; S.c = null; S.form = null; S.act = i; up(); }, more() { const w = S.tr[S.act]; if (w && !w.e.length && !w.m) delete S.tr[S.act]; saveTr(); S.act = null; up(); },
  pick() { dlg(`<h2>Add exercise</h2><input class="in" id="pq" placeholder="Search or type a new one" aria-label="Search exercises"><div class="l" id="pl" style="max-height:46vh;overflow:auto"></div><button data-a="shut" style="margin-top:12px">Cancel</button>`); plist(''); },
  add(i) { S.tr[S.act].e.push({ ex: i, s: [['', '']] }); saveTr(); $('dlg').close(); keep(); $(`w${S.tr[S.act].e.length - 1}-0`).focus(); }, rm(i) { const w = S.tr[S.act], x = w.e.splice(i, 1)[0]; saveTr(); keep(); toast(x.ex + ' removed', () => { w.e.splice(i, 0, x); saveTr(); keep(); }); },
  as(i) { const e = S.tr[S.act].e[i]; e.s.push([...(e.s.at(-1) || ['', ''])]); saveTr(); keep(); }, ds(i) { const [n, k] = i.split('|'); S.tr[S.act].e[n].s.splice(k, 1); saveTr(); keep(); }, same(i) { const e = S.tr[S.act].e[i]; e.s = last(S.act, e.ex).sets.map(x => [x.w ? String(x.w) : '', String(x.r)]); saveTr(); keep(); },
  met() { S.tr[S.act].m = { fmt: 'rft', ln: '', mv: '', sc: '' }; saveTr(); keep(); }, nomet() { S.tr[S.act].m = null; saveTr(); keep(); }, fm(i) { S.tr[S.act].m.fmt = i; saveTr(); keep(); },
  fin() {
    const i = S.act, w = S.tr[i], c = cl(i), e = w.e.map(x => ({ ex: x.ex, sets: x.s.filter(s => num(s[1])).map(s => ({ w: num(s[0]), r: num(s[1]) })) })).filter(x => x.sets.length), M = w.m && (w.m.mv.trim() || w.m.sc.trim()) ? w.m : null;
    if (!e.length && !M) return toast('Type the reps for at least one set first');
    const half = w.e.flatMap(x => x.s.filter(s => num(s[0]) && !num(s[1])).map(() => x.ex)); if (half.length) return toast(`${half[0]}: add the reps, or delete that set`);
    const pr = [...new Set(e.filter(x => { const o = D.logs.filter(l => l.clientId === i && same(l.ex, x.ex)); return o.length && top(x) > Math.max(...o.map(top)); }).map(x => x.ex))];
    const o = Date.now() * 1000, ops = e.map((x, n) => ({ col: 'logs', id: uid() + n, data: { clientId: i, date: w.d, ex: x.ex, sets: x.sets, o: o + n, ...(top(x) ? {} : { bw: true }) } }));
    if (M) { const n = parseInt(M.ln) || null, mv = M.mv.split('\n').map(x => x.trim()).filter(Boolean), sc = M.sc.trim(), z = { clientId: i, date: w.d, score: sc, notes: sc ? 'Score: ' + sc : '' };
      if (M.fmt === 'iv') { const [a, r, k] = (M.ln.match(/\d+/g) || []).map(Number); Object.assign(z, { kind: 'iv', name: 'Intervals' + (M.ln ? ' ' + M.ln.trim() : ''), work: a || null, rest: r || null, rounds: k || null, stations: mv.join(' · '), slab: '', rs: '' }); }
      else { Object.assign(z, { kind: 'cf', fmt: M.fmt, name: 'CrossFit · ' + (M.fmt === 'rft' ? (n ? `${n} rounds for time` : 'For time') : `${FM[M.fmt]}${n ? ` ${n} min` : ''}`), rounds: M.fmt === 'rft' ? n : null, cap: M.fmt === 'rft' ? null : n, moves: mv.map(x => { const q = x.match(/^(\d[\d.,-]*(?:\s?(?:m|km|cal|s|sec|min))?)\s+(.+)$/i); return q ? { n: q[2], r: q[1], w: '' } : { n: x, r: '', w: '' }; }) }); const t = sc.match(/^(\d+):(\d{2})$/), a = sc.match(/^(\d+)(?:\s*\+\s*(\d+))?$/); if (M.fmt === 'rft' && t) z.sec = +t[1] * 60 + +t[2]; if (M.fmt === 'amrap' && a) { z.rr = +a[1]; z.rrep = a[2] ? +a[2] : null; } }
      ops.push({ col: 'extras', id: uid() + 'x', data: z }); }
    const ids = ops.map(x => x.id); put(ops, HOLD); if (e[0]) S.exq = pr[0] || e[0].ex; delete S.tr[i]; saveTr(); S.act = null; S.p = 'clients'; S.c = i; up();
    toast(pr.length ? `Saved. New best: ${pr.join(', ')}` : 'Workout saved', () => { if (pull(ids)) { D.logs = D.logs.filter(x => !ids.includes(x.id)); D.extras = D.extras.filter(x => !ids.includes(x.id)); S.tr[i] = w; saveTr(); A.train(i); } else toast('Already sent. Change it in the full tracker.'); });
  },
  com(i) { S.com = i || null; up(); }, person() { dlg(`<h2>Add person</h2><input class="in" id="pn" placeholder="Name" aria-label="Name"><div class="a" style="margin-top:12px"><button class="p" data-a="padd">Add</button><button data-a="shut">Cancel</button></div>`); },
  async padd() { const n = $('pn').value.trim(); if (!n) return; $('dlg').close(); if (await comSave(S.com, d => { d.people ??= []; if (!d.people.some(p => same(p, n))) d.people.push(n); })) keep(); }
};
const plist = q => { const seenEx = []; [...(D.brief.exercises || []), ...D.logs.map(l => l.ex)].forEach(x => x && !seenEx.some(e => same(e, x)) && seenEx.push(x)); const n = q.trim(), m = seenEx.filter(x => x.toLowerCase().includes(n.toLowerCase())).sort((a, z) => a.localeCompare(z)); $('pl').innerHTML = (n && !seenEx.some(x => same(x, n)) ? b('add', n, `Add “${E(n)}” as its own exercise`, 'p') : '') + m.map(x => b('add', x, E(x))).join(''); };
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (t && !t.disabled && (D || /menu|out|shut/.test(t.dataset.a))) A[t.dataset.a](t.dataset.i, t); });
document.addEventListener('input', e => { const d = e.target.dataset, v = e.target.value; if (d.k) { const [n, k, z] = d.k.split('|'); S.tr[S.act].e[n].s[k][z] = v; saveTr(); } if (d.m) { S.tr[S.act].m[d.m] = v; saveTr(); } const i = e.target.id; if (i === 'nt') S.form.note = v; if (i === 'pq') plist(v); if (i === 'q') { S.q = v; $('cl').innerHTML = clist(); } });
document.addEventListener('change', e => { const { r, p, j } = e.target.dataset, v = e.target.value.trim(); if (!r) return; comSave(S.com, d => { const x = d.blocks.find(z => z.id === r); if (!x) return; x.rows ??= []; let q = x.rows.find(z => same(z.n, p)); if (!q) { if (!v) return; x.rows.push(q = { id: uid(), n: p, c: [], w: '' }); } if (j === 'rp') { if (v) q.rp = num(v); else delete q.rp; } else { q.c ??= []; while (q.c.length < +j) q.c.push(''); q.c[+j] = v; if (j === '0') q.w = v; } }).then(ok => ok && toast('Saved')); });

try { await load(); draw(); flush(true); }
catch (e) { if (e?.message?.includes('not allowed')) { await sb.auth.signOut(); return location.replace('../'); } hd('Could not open', 'Check your internet, then try again.'); $('main').innerHTML = '<button class="p" onclick="location.reload()">Try again</button>'; }
net();
})();
