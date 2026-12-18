/*
 * "My tickets" for the players' screen: each player keeps their own Tambola tickets on their device,
 * and they are auto-checked against the host's live `called` numbers and prizes.
 * Stored only in this browser (KEY below). Never writes to the host's game or to Firestore.
 */
(function (global) {
  'use strict';

  const KEY = 'officeBingo.myTickets.v1';
  const BALL_COUNT = 99;
  const PRINTED_MAX = 90; // printed tickets are 1–90; higher numbers are flagged as likely misreads

  const GPT_PROMPT = [
    'You are reading a photo of Tambola / Housie tickets (Indian bingo). Extract every ticket exactly.',
    '',
    'Ticket rules — use them to double-check your reading:',
    '- Each ticket has 3 rows x 9 columns and exactly 15 numbers: 5 numbers and 4 blank cells per row.',
    '- Column 1 = 1-9, column 2 = 10-19, column 3 = 20-29, ... column 8 = 70-79, column 9 = 80-90.',
    '- In each row numbers increase left to right; in each column they increase top to bottom.',
    '- No number repeats within a ticket.',
    '',
    'Output format — follow EXACTLY:',
    '- One line per ticket, in the order they appear in the photo (top to bottom).',
    '- Line format: Ticket <serial>: <top row> | <middle row> | <bottom row>',
    '- <serial> is the ticket number printed on the ticket (often in a corner). If none is visible use 1, 2, 3...',
    '- Each row lists only its 5 numbers, left to right, separated by single spaces. Skip blank cells.',
    '- Put all lines inside ONE code block and write nothing before or after it.',
    '',
    'Example of one line:',
    'Ticket 123: 4 21 45 60 83 | 13 38 52 67 85 | 7 29 49 75 88',
    '',
    'If a number is hard to read, give your best reading that still fits the column rules.',
  ].join('\n');

  // Patterns checked automatically; matched to the host's prizes by name (case-insensitive).
  const PATTERNS = [
    { id: 'early5', name: 'Early Five', k: 5, nums: (t) => t.all },
    { id: 'top', name: 'Top Line', nums: (t) => t.rows[0] },
    { id: 'mid', name: 'Middle Line', nums: (t) => t.rows[1] },
    { id: 'bot', name: 'Bottom Line', nums: (t) => t.rows[2] },
    { id: 'corners', name: 'Four Corners', nums: (t) => [...new Set([t.rows[0][0], t.rows[0][t.rows[0].length - 1], t.rows[2][0], t.rows[2][t.rows[2].length - 1]])] },
    { id: 'full', name: 'Full House', nums: (t) => t.all },
  ];

  // ---- Storage ----
  const defaults = { ticketsText: '', announced: [], gameSig: '', sound: true, vibrate: true };
  let S;
  try { S = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { S = { ...defaults }; }
  if (!Array.isArray(S.announced)) S.announced = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } };

  // ---- Parsing & validation ----
  const colOf = (n) => Math.min(8, Math.floor(n / 10)); // 1-9, 10-19, …, 80-99
  const toLine = (t) => `${t.label}: ${t.rows.map((r) => r.join(' ')).join(' | ')}`;

  function checkTicket(t) {
    const w = [];
    t.rows.forEach((r, i) => {
      if (r.length !== 5) w.push(`row ${i + 1} has ${r.length} numbers, not 5`);
      if (new Set(r.map(colOf)).size !== r.length) w.push(`row ${i + 1} has 2 numbers in the same column`);
    });
    if (new Set(t.all).size !== t.all.length) w.push('a number appears twice');
    for (let c = 0; c < 9; c++) {
      const col = t.rows.map((r) => r.find((n) => colOf(n) === c)).filter((n) => n != null);
      if (col.some((n, i) => i && n <= col[i - 1])) w.push(`column ${c + 1} isn't increasing top to bottom`);
    }
    t.all.filter((n) => n > PRINTED_MAX).forEach((n) => w.push(`${n} is above ${PRINTED_MAX}`));
    return w;
  }

  function parseTickets(text) {
    const out = [];
    const lines = String(text || '').split('\n')
      .map((l) => l.replace(/\*\*/g, '').replace(/^\s*[-*•]\s+/, '').trim())
      .filter((l) => l && !l.startsWith('```') && /\d/.test(l));
    lines.forEach((line, i) => {
      let label = `Ticket ${i + 1}`;
      let body = line;
      const m = line.match(/^([^:]+):(.*)$/);
      if (m) { label = m[1].replace(/<[^>]*>/g, '').replace(/[<>&"']/g, '').trim().slice(0, 40) || label; body = m[2]; }
      let rows = body.split('|').map((r) => (r.match(/\d+/g) || []).map(Number));
      // Also accept 15 plain numbers typed row by row (5 per row).
      if (rows.length === 1 && rows[0].length === 15) rows = [rows[0].slice(0, 5), rows[0].slice(5, 10), rows[0].slice(10)];
      if (rows.length !== 3 || rows.some((r) => !r.length)) throw new Error(`${label}: needs 3 rows separated by | (or 15 numbers row by row)`);
      rows.forEach((r) => {
        if (r.some((n) => n < 1 || n > BALL_COUNT)) throw new Error(`${label}: numbers must be 1–${BALL_COUNT}`);
        r.sort((a, b) => a - b);
      });
      const t = { label, rows, all: rows.flat() };
      t.warn = checkTicket(t);
      out.push(t);
    });
    return out;
  }

  const warnText = (list) => list.filter((t) => t.warn.length).map((t) => `${t.label}: ${t.warn.join('; ')}`).join('\n');

  let tickets;
  try { tickets = parseTickets(S.ticketsText); } catch { tickets = []; S.ticketsText = ''; }

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const el = {
    panel: $('ticketsPanel'), empty: $('ticketsEmpty'), list: $('ticketList'), nearBox: $('nearBox'), nearList: $('nearList'),
    enableAlertsBtn: $('enableAlertsBtn'), addBtn: $('addTicketsBtn'), manageBtn: $('manageTicketsBtn'), emptyAddBtn: $('emptyAddBtn'),
    addDialog: $('addDialog'), promptText: $('promptText'), copyPromptBtn: $('copyPromptBtn'),
    importText: $('importText'), pasteBtn: $('pasteBtn'), importBtn: $('importBtn'),
    manageDialog: $('manageDialog'), ticketText: $('ticketText'), saveTicketsBtn: $('saveTicketsBtn'),
    shareTicketsBtn: $('shareTicketsBtn'), optSound: $('optSound'), optVibrate: $('optVibrate'),
    testWinBtn: $('testWinBtn'), manageAddBtn: $('manageAddBtn'),
    winOverlay: $('winOverlay'), winList: $('winList'), winOkBtn: $('winOkBtn'),
  };

  let ctx = { tiles: [], toast: () => {}, confetti: () => {} };
  let lastGame = { called: [], prizes: [] };
  let gameKey = 'local';
  let prevNear = null; // near-miss keys from the previous update; null until the first live update
  let alertsUnlocked = false;

  // ---- Evaluation ----
  const norm = (s) => String(s || '').trim().toLowerCase();

  function activePatterns(prizes) {
    if (!prizes.length) return PATTERNS.map((p) => ({ p, taken: false }));
    return PATTERNS.map((p) => {
      const hp = prizes.find((h) => norm(h.name) === norm(p.name));
      return hp ? { p, taken: Boolean(hp.winner) } : null;
    }).filter(Boolean);
  }

  function evaluate(game) {
    const called = new Set(game.called);
    const actives = activePatterns(game.prizes);
    return tickets.map((t) => ({
      t,
      line: toLine(t),
      results: actives.map(({ p, taken }) => {
        const nums = p.nums(t);
        const k = p.k || nums.length;
        const missing = nums.filter((n) => !called.has(n));
        const hit = nums.length - missing.length;
        return { p, taken, won: hit >= k, left: Math.max(0, k - hit), missing };
      }),
    }));
  }

  function nearMap(ev) {
    const map = new Map();
    ev.forEach((e) => e.results.forEach((r) => {
      if (!r.won && !r.taken && r.left === 1) map.set(`${e.line}::${r.p.id}`, { t: e.t, p: r.p, need: r.p.k ? null : r.missing });
    }));
    return map;
  }

  // ---- Sound, vibration, wake lock ----
  let audio = null;
  function audioCtx() {
    if (!audio) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
  }
  function tone(freq, start, dur, type = 'sine', vol = 0.2) {
    const ac = audioCtx();
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    const t0 = ac.currentTime + start;
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  function sound(kind) {
    if (!S.sound) return;
    try {
      if (kind === 'win') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.14, 0.3, 'triangle', 0.35));
      else if (kind === 'near') [988, 988].forEach((f, i) => tone(f, i * 0.18, 0.12, 'square', 0.08));
      else tone(660, 0, 0.15, 'sine', 0.2);
    } catch { /* audio unavailable */ }
  }
  function buzz(pattern) {
    if (!S.vibrate || !navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // blocked until the first tap
    try { navigator.vibrate(pattern); } catch { /* not allowed */ }
  }

  let wakeLock = null;
  async function keepAwake() {
    if (!tickets.length) {
      if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
      return;
    }
    try {
      if ('wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch { /* not supported or denied */ }
  }
  document.addEventListener('visibilitychange', keepAwake);

  // ---- Alerts ----
  function celebrate(wins) {
    el.winList.replaceChildren(...wins.map((w) => {
      const p = document.createElement('p');
      p.className = 'win-line';
      p.textContent = `${w.p.name} — ${w.t.label}`;
      return p;
    }));
    el.winOverlay.hidden = false;
    sound('win');
    setTimeout(() => sound('win'), 1100);
    buzz([400, 150, 400, 150, 800]);
    ctx.confetti(260);
  }

  function nearAlert(list) {
    sound('near');
    buzz([90, 70, 90]);
    const v = list[0];
    ctx.toast(`🔥 ${v.t.label}: ${v.p.name} needs ${v.need ? v.need.join(', ') : 'any 1 more'}!${list.length > 1 ? ` (+${list.length - 1} more)` : ''}`);
  }

  // ---- Core update (runs on every host change) ----
  let hasGame = false; // false until the first host update arrives

  function refresh({ alerts = true } = {}) {
    const game = lastGame;
    if (!hasGame) {
      // No host data yet: just draw the tickets; don't touch remembered wins.
      render(evaluate(game), new Map());
      return;
    }
    const sig = `${gameKey}:${game.called[0] ?? ''}`;
    if (game.called.length && S.gameSig !== sig) { S.gameSig = sig; S.announced = []; }

    const ev = evaluate(game);
    const wonKeys = new Set();
    ev.forEach((e) => e.results.forEach((r) => { if (r.won) wonKeys.add(`${e.line}::${r.p.id}`); }));
    S.announced = S.announced.filter((k) => wonKeys.has(k)); // host undo or a new game re-arms the alert

    const fresh = [];
    ev.forEach((e) => e.results.forEach((r) => {
      const key = `${e.line}::${r.p.id}`;
      if (r.won && !r.taken && !S.announced.includes(key)) { S.announced.push(key); fresh.push({ t: e.t, p: r.p }); }
    }));

    const near = nearMap(ev);
    const freshNear = prevNear ? [...near].filter(([k]) => !prevNear.has(k)).map(([, v]) => v) : [];
    prevNear = new Set(near.keys());

    save();
    render(ev, near);
    if (!alerts) return;
    if (fresh.length) celebrate(fresh);
    else if (freshNear.length) nearAlert(freshNear);
  }

  // ---- Rendering ----
  function tag(text, cls) {
    const s = document.createElement('span');
    s.className = `ttag${cls ? ` ${cls}` : ''}`;
    s.textContent = text;
    return s;
  }

  function render(ev, near) {
    const called = new Set(lastGame.called);
    const hot = new Set();
    near.forEach((v) => v.need && v.need.forEach((n) => hot.add(n)));
    const mine = new Set(tickets.flatMap((t) => t.all));

    for (let n = 1; n < ctx.tiles.length; n++) {
      const tile = ctx.tiles[n];
      if (!tile) continue;
      tile.classList.toggle('mine', mine.has(n));
      tile.classList.toggle('hot', hot.has(n) && !called.has(n));
    }

    const has = tickets.length > 0;
    el.empty.hidden = has;
    el.manageBtn.hidden = !has;
    el.enableAlertsBtn.hidden = !has || alertsUnlocked;

    el.nearBox.hidden = !near.size;
    el.nearList.replaceChildren(...[...near.values()].map((v) => {
      const li = document.createElement('li');
      li.append(`${v.t.label} · ${v.p.name} → `);
      const b = document.createElement('b');
      b.textContent = v.need ? `needs ${v.need.join(', ')}` : 'any 1 more';
      li.append(b);
      return li;
    }));

    el.list.replaceChildren(...ev.map((e) => {
      const t = e.t;
      const card = document.createElement('article');
      const full = e.results.find((r) => r.p.id === 'full');
      card.className = `ticket-card${full && full.won ? ' full' : ''}`;

      const head = document.createElement('div');
      head.className = 'ticket-head';
      const name = document.createElement('span');
      name.className = 'ticket-name';
      name.textContent = t.label;
      const count = document.createElement('span');
      count.className = 'ticket-count';
      count.textContent = `${t.all.filter((n) => called.has(n)).length}/${t.all.length}`;
      head.append(name, count);

      // Place numbers in a 3×9 grid by column (1-9, 10-19, …, 80-99).
      const cells = Array.from({ length: 3 }, () => Array(9).fill(null));
      t.rows.forEach((row, r) => row.forEach((n) => {
        let c = colOf(n);
        while (cells[r][c] !== null && c < 8) c++;
        if (cells[r][c] !== null) c = cells[r].indexOf(null);
        if (c !== -1) cells[r][c] = n;
      }));
      const grid = document.createElement('div');
      grid.className = 'ticket-grid';
      cells.flat().forEach((n) => {
        const cell = document.createElement('div');
        cell.className = 'tcell';
        if (n !== null) {
          cell.textContent = n;
          if (called.has(n)) cell.classList.add('hit');
          else if (hot.has(n)) cell.classList.add('need');
        }
        grid.append(cell);
      });

      const tags = document.createElement('div');
      tags.className = 'ticket-tags';
      if (t.warn.length) {
        const w = tag(`⚠ Check: ${t.warn[0]}`, 'warn');
        w.title = t.warn.join('; ');
        tags.append(w);
      }
      e.results.forEach((r) => {
        if (r.taken) tags.append(tag(r.p.name, 'taken'));
        else if (r.won) tags.append(tag(`✓ ${r.p.name}`, 'won'));
        else if (r.left === 1) tags.append(tag(`${r.p.name}: ${r.p.k ? '1 more' : r.missing.join(', ')}`, 'near'));
        else tags.append(tag(`${r.p.name} −${r.left}`));
      });

      card.append(head, grid, tags);
      return card;
    }));

    keepAwake();
  }

  // ---- Ticket changes ----
  function setTickets(list) {
    tickets = list;
    S.ticketsText = list.map(toLine).join('\n');
    save();
    prevNear = null; // don't fire "one away" toasts for tickets just added
    refresh();
  }

  function addTickets(list) {
    const have = new Set(tickets.map(toLine));
    const fresh = list.filter((t) => !have.has(toLine(t)));
    if (fresh.length) setTickets([...tickets, ...fresh]);
    return fresh.length;
  }

  // ---- Copy / paste helpers ----
  async function copyText(text, fallbackTextarea) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      if (!fallbackTextarea) return false;
      const details = fallbackTextarea.closest('details');
      if (details) details.open = true;
      fallbackTextarea.focus();
      fallbackTextarea.select();
      try { return document.execCommand('copy'); } catch { return false; }
    }
  }

  // ---- Share links (#t=…) ----
  function shareUrl() {
    const url = new URL(global.location.href); // keeps ?game=… so friends land on the same game
    url.hash = `t=${encodeURIComponent(S.ticketsText)}`;
    return url.href;
  }

  function clearHash() {
    global.history.replaceState(null, '', global.location.pathname + global.location.search);
  }

  function importFromLink() {
    const m = global.location.hash.match(/^#t=(.+)$/);
    if (!m) return;
    clearHash();
    let incoming;
    try { incoming = parseTickets(decodeURIComponent(m[1])); } catch { ctx.toast('That ticket link looks broken.'); return; }
    const have = new Set(tickets.map(toLine));
    const fresh = incoming.filter((t) => !have.has(toLine(t)));
    if (!fresh.length) { ctx.toast('Those tickets are already added.'); return; }
    if (!global.confirm(`Add ${fresh.length} ticket${fresh.length === 1 ? '' : 's'}?\n\n${fresh.map(toLine).join('\n')}`)) return;
    ctx.toast(`🎟️ Added ${addTickets(fresh)} ticket(s).`);
  }

  // ---- Events ----
  function openAdd() {
    if (el.manageDialog.open) el.manageDialog.close();
    el.addDialog.showModal();
  }
  function openManage() {
    el.ticketText.value = S.ticketsText;
    el.optSound.checked = S.sound;
    el.optVibrate.checked = S.vibrate;
    el.manageDialog.showModal();
  }

  function wire() {
    el.promptText.value = GPT_PROMPT;
    [el.addBtn, el.emptyAddBtn, el.manageAddBtn].forEach((b) => b.addEventListener('click', openAdd));
    el.manageBtn.addEventListener('click', openManage);
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

    el.copyPromptBtn.addEventListener('click', async () => {
      const ok = await copyText(GPT_PROMPT, el.promptText);
      ctx.toast(ok ? '📋 Prompt copied — now open ChatGPT.' : 'Select the prompt text and copy it.');
    });

    el.pasteBtn.addEventListener('click', async () => {
      try { el.importText.value = await navigator.clipboard.readText(); } catch { el.importText.focus(); ctx.toast('Long-press the box and choose Paste.'); }
    });

    el.importBtn.addEventListener('click', () => {
      let incoming;
      try { incoming = parseTickets(el.importText.value); } catch (err) { global.alert(err.message); return; }
      if (!incoming.length) { global.alert("Couldn't find any tickets. Paste ChatGPT's whole answer."); return; }
      const issues = warnText(incoming);
      if (issues && !global.confirm(`These may be misread — compare with your paper ticket:\n\n${issues}\n\nAdd anyway? You can fix them later under ⚙️.`)) return;
      const added = addTickets(incoming);
      el.importText.value = '';
      el.addDialog.close();
      ctx.toast(added ? `🎟️ Added ${added} ticket(s) — check them against your paper 👀` : 'Those tickets are already added.');
      el.panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    el.saveTicketsBtn.addEventListener('click', () => {
      let list;
      try { list = parseTickets(el.ticketText.value); } catch (err) { global.alert(err.message); return; }
      const issues = warnText(list);
      if (issues && !global.confirm(`Please double-check against your paper ticket:\n\n${issues}\n\nSave anyway?`)) return;
      setTickets(list);
      el.manageDialog.close();
      ctx.toast(list.length ? `Saved ${list.length} ticket(s).` : 'All tickets removed.');
    });

    el.shareTicketsBtn.addEventListener('click', async () => {
      if (!tickets.length) { ctx.toast('Add tickets first.'); return; }
      const url = shareUrl();
      try {
        if (navigator.share) { await navigator.share({ title: 'My Tambola tickets', url }); return; }
      } catch (err) { if (err && err.name === 'AbortError') return; }
      if (await copyText(url)) ctx.toast('🔗 Link copied — send it to a friend.');
      else global.prompt('Copy this link:', url);
    });

    el.optSound.addEventListener('change', () => { S.sound = el.optSound.checked; save(); });
    el.optVibrate.addEventListener('change', () => { S.vibrate = el.optVibrate.checked; save(); });
    el.testWinBtn.addEventListener('click', () => {
      el.manageDialog.close();
      alertsUnlocked = true;
      el.enableAlertsBtn.hidden = true;
      celebrate([{ t: tickets[0] || { label: 'Ticket 123' }, p: PATTERNS[1] }]);
    });

    // Browsers block sound/vibration until the user taps; this one tap unlocks alerts for the session.
    el.enableAlertsBtn.addEventListener('click', () => {
      alertsUnlocked = true;
      el.enableAlertsBtn.hidden = true;
      audioCtx();
      sound('beep');
      buzz(80);
      keepAwake();
      ctx.toast('🔔 Alerts on — keep this screen open.');
    });
    document.addEventListener('pointerdown', () => { if (audio) audioCtx(); keepAwake(); }, { passive: true });

    el.winOkBtn.addEventListener('click', () => { el.winOverlay.hidden = true; });
    global.addEventListener('hashchange', importFromLink);
  }

  global.BingoTickets = {
    /** Call once after the board tiles exist. */
    init({ tiles, toast, confetti }) {
      ctx = { tiles, toast, confetti };
      wire();
      refresh();
      importFromLink();
    },
    /** Call on every host update with the normalised game ({ called, prizes }). */
    update(game, key) {
      lastGame = { called: game.called, prizes: game.prizes };
      if (key) gameKey = key;
      hasGame = true;
      refresh();
    },
  };
})(window);
