(() => {
  'use strict';

  // ---- Game settings (tweak these for your game) ----
  const BALL_COUNT = 99;          // balls in the bag (1–99) and numbers on the board
  const TIMER_SECONDS = 10;       // guessing countdown
  const STORAGE_KEY = 'officeBingo.v1';
  const DEFAULT_TITLE = 'Office Bingo Bash';
  const DEFAULT_PRIZES = [
    { name: 'Early Five', icon: '⚡', desc: 'First to mark any 5 numbers' },
    { name: 'Top Line', icon: '🔝', desc: 'Every number in the first row' },
    { name: 'Middle Line', icon: '➖', desc: 'Every number in the middle row' },
    { name: 'Bottom Line', icon: '⬇️', desc: 'Every number in the last row' },
    { name: 'Four Corners', icon: '📐', desc: 'The four corner numbers' },
    { name: 'Full House', icon: '🏠', desc: 'Every number on the ticket' },
  ];
  const DECADE_COLORS = ['#2a7de1', '#ffc600', '#00358e', '#3fa9f5', '#e0ae00', '#1a5dbf', '#6cc3ff', '#5b8def', '#ffd94d', '#0b4da2'];

  const $ = (id) => document.getElementById(id);
  const el = {
    title: $('gameTitle'), calledCount: $('calledCount'), leftCount: $('leftCount'), prizeCount: $('prizeCount'),
    undoBtn: $('undoBtn'), soundBtn: $('soundBtn'), voiceBtn: $('voiceBtn'), fullscreenBtn: $('fullscreenBtn'), newGameBtn: $('newGameBtn'),
    rollForm: $('rollForm'), ballInput: $('ballInput'), drawBtn: $('drawBtn'), entryHelp: $('entryHelp'),
    hintPopup: $('hintPopup'), closeHintBtn: $('closeHintBtn'), hintBall: $('hintBall'), hintList: $('hintList'), hintProgress: $('hintProgress'), timerBar: $('timerBar'),
    timerBtn: $('timerBtn'), revealBtn: $('revealBtn'), cancelHintBtn: $('cancelHintBtn'),
    lastBall: $('lastBall'), lastCall: $('lastCall'), lastMeta: $('lastMeta'), historyList: $('historyList'),
    board: $('board'), progressBar: $('progressBar'),
    prizeList: $('prizeList'), addPrizeForm: $('addPrizeForm'), newPrizeName: $('newPrizeName'),
    claimDialog: $('claimDialog'), claimPrizeName: $('claimPrizeName'), winnerName: $('winnerName'),
    ticketNumbers: $('ticketNumbers'), ticketResult: $('ticketResult'),
    overlay: $('overlay'), overlayBall: $('overlayBall'), overlayTitle: $('overlayTitle'), overlaySubtitle: $('overlaySubtitle'),
    toasts: $('toasts'), confetti: $('confetti'),
    syncStatus: $('syncStatus'), shareBtn: $('shareBtn'), shareDialog: $('shareDialog'), qrBox: $('qrBox'), shareUrl: $('shareUrl'),
    copyLinkBtn: $('copyLinkBtn'), shareNote: $('shareNote'), openPlayersLink: $('openPlayersLink'),
    accountBox: $('accountBox'), accountEmail: $('accountEmail'), signOutBtn: $('signOutBtn'),
    hostGate: $('hostGate'), gateText: $('gateText'), signInBtn: $('signInBtn'), gateSignOutBtn: $('gateSignOutBtn'),
    localModeBtn: $('localModeBtn'), modeSwitchBtn: $('modeSwitchBtn'),
  };

  // ---- State ----
  const uid = () => Math.random().toString(36).slice(2, 10);
  const freshPrizes = () => DEFAULT_PRIZES.map((p) => ({ ...p, id: uid(), winner: null }));
  const cleanCalled = (list) => [...new Set((Array.isArray(list) ? list : []).filter((n) => Number.isInteger(n) && n >= 1 && n <= BALL_COUNT))];

  function loadState() {
    const fallback = { title: DEFAULT_TITLE, called: [], prizes: freshPrizes(), sound: true, voice: false };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.called) && Array.isArray(saved.prizes)) {
        return { ...fallback, ...saved, called: cleanCalled(saved.called) };
      }
    } catch { /* corrupted storage: start fresh */ }
    return fallback;
  }

  const state = loadState();
  let pending = null; // { n, hints, read: Set } while the audience is guessing

  // Optional cloud sync (js/firebase-config.js). The cloud copy is the source of truth once the host signs in.
  // The host can also choose "this device only" mode, which skips sign-in and keeps the game in this browser.
  const MODE_KEY = 'officeBingo.mode';
  const cloudAvailable = Boolean(window.BingoCloud && window.BingoCloud.enabled);
  const localMode = !cloudAvailable || localStorage.getItem(MODE_KEY) === 'local';
  const cloud = cloudAvailable && !localMode ? window.BingoCloud : null;
  let cloudLive = false;
  let cloudGameId = null; // the signed-in host's user id = their own game

  // Only these fields are shared with other devices and the players' screen.
  const sharedState = () => ({ title: state.title, called: [...state.called], prizes: state.prizes });

  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }

  function save() {
    saveLocal();
    if (cloudLive) pushToCloud();
  }

  function pushToCloud() {
    setSync('saving');
    cloud.saveGame(cloudGameId, sharedState())
      .then(() => setSync('synced'))
      .catch((err) => {
        setSync('offline', err.message);
        toast(`⚠️ Couldn't sync to the cloud: ${err.message}`, 'warn');
      });
  }

  // ---- Helpers ----
  const colorFor = (n) => DECADE_COLORS[Math.min(9, Math.floor((n - 1) / 10))];

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function ballEl(n) {
    const ball = document.createElement('div');
    ball.className = 'ball';
    ball.style.setProperty('--c', colorFor(n));
    const span = document.createElement('span');
    span.textContent = n;
    ball.append(span);
    return ball;
  }

  function toast(message, kind = 'info') {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = message;
    el.toasts.append(t);
    setTimeout(() => { t.classList.add('hide'); setTimeout(() => t.remove(), 450); }, 3200);
  }

  const isTyping = (target) =>
    target instanceof HTMLElement && (target.matches('input, textarea') || target.isContentEditable);

  // ---- Sound effects (Web Audio, no files needed) ----
  let audioCtx = null;
  function tone(freq, duration, { type = 'sine', when = 0, volume = 0.2 } = {}) {
    if (!state.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = audioCtx.currentTime + when;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.05);
    } catch { /* audio unavailable */ }
  }
  const sfx = {
    pop: () => tone(660, 0.12, { volume: 0.12 }),
    tick: () => tone(1200, 0.06, { type: 'square', volume: 0.06 }),
    ding: () => { tone(880, 0.3); tone(1318.5, 0.5, { when: 0.12 }); },
    buzz: () => tone(150, 0.6, { type: 'sawtooth', volume: 0.12 }),
    fanfare: () => {
      [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.3, { type: 'triangle', when: i * 0.13 }));
      tone(1046.5, 0.9, { type: 'triangle', when: 0.42, volume: 0.25 });
    },
  };

  // ---- Voice (Web Speech API) ----
  function speak(text, force = false) {
    if (!(force || state.voice) || !('speechSynthesis' in window)) return;
    const clean = text.replace(/_{2,}/g, ' ... ').replace(/\p{Extended_Pictographic}/gu, '');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 0.95;
    if (/[\u0900-\u097F]/.test(clean)) {
      // Nepali text: prefer a Nepali voice, then Hindi (both read Devanagari).
      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find((v) => /^ne/i.test(v.lang)) || voices.find((v) => /^hi/i.test(v.lang));
      utterance.lang = voice ? voice.lang : 'ne-NP';
      if (voice) utterance.voice = voice;
    }
    window.speechSynthesis.speak(utterance);
  }

  // ---- Confetti ----
  const confetti = (() => {
    const canvas = el.confetti;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pieces = [];
    let running = false;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();

    function frame() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      pieces.forEach((p) => {
        p.vy += 0.3;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      pieces = pieces.filter((p) => p.y < innerHeight + 30);
      if (pieces.length) requestAnimationFrame(frame);
      else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }

    return function burst(count = 120) {
      if (reduced) return;
      for (let i = 0; i < count; i++) {
        pieces.push({
          x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.3,
          y: innerHeight * 0.45,
          vx: (Math.random() - 0.5) * 18,
          vy: -Math.random() * 16 - 4,
          size: 7 + Math.random() * 7,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.4,
          color: DECADE_COLORS[i % DECADE_COLORS.length],
        });
      }
      if (!running) { running = true; requestAnimationFrame(frame); }
    };
  })();

  // ---- Overlay (big reveal / winner announcement) ----
  let overlayTimer = null;
  function showOverlay({ ball, emoji, title, subtitle = '', duration = 5000 }) {
    if (ball != null) {
      el.overlayBall.replaceChildren(ballEl(ball));
    } else {
      const e = document.createElement('span');
      e.className = 'emoji';
      e.textContent = emoji;
      el.overlayBall.replaceChildren(e);
    }
    el.overlayTitle.textContent = title;
    el.overlaySubtitle.textContent = subtitle;
    el.overlay.hidden = false;
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(hideOverlay, duration);
  }
  function hideOverlay() {
    clearTimeout(overlayTimer);
    el.overlay.hidden = true;
  }

  // ---- Rendering ----
  const tiles = [];
  function buildBoard() {
    for (let n = 1; n <= BALL_COUNT; n++) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.dataset.n = n;
      const label = document.createElement('span');
      label.textContent = n;
      tile.append(label);
      tiles[n] = tile;
      el.board.append(tile);
    }
    // Pad the last row of the 10-column grid.
    for (let i = BALL_COUNT % 10; i > 0 && i < 10; i++) {
      const filler = document.createElement('div');
      filler.className = 'tile filler';
      filler.setAttribute('aria-hidden', 'true');
      const icon = document.createElement('span');
      icon.textContent = '🎱';
      filler.append(icon);
      el.board.append(filler);
    }
  }

  function renderBoard() {
    const order = new Map(state.called.map((n, i) => [n, i + 1]));
    const latest = state.called[state.called.length - 1];
    for (let n = 1; n <= BALL_COUNT; n++) {
      const tile = tiles[n];
      const pos = order.get(n);
      tile.classList.toggle('called', Boolean(pos));
      tile.classList.toggle('latest', n === latest);
      tile.setAttribute('aria-pressed', String(Boolean(pos)));
      tile.title = pos ? `${n} — called ${ordinal(pos)} (click to unmark)` : `${n} — not called yet (click to call it)`;
    }
    el.progressBar.style.width = `${Math.min(100, (state.called.length / BALL_COUNT) * 100)}%`;
  }

  function renderStats() {
    const claimed = state.prizes.filter((p) => p.winner).length;
    el.calledCount.textContent = state.called.length;
    el.leftCount.textContent = Math.max(0, BALL_COUNT - state.called.length);
    el.prizeCount.textContent = `${claimed}/${state.prizes.length}`;
    el.undoBtn.disabled = state.called.length === 0;
  }

  function renderLast() {
    const last = state.called[state.called.length - 1];
    if (last == null) {
      const ph = document.createElement('div');
      ph.className = 'placeholder';
      ph.textContent = '?';
      el.lastBall.replaceChildren(ph);
      el.lastCall.textContent = 'Waiting for the first ball…';
      el.lastMeta.textContent = 'Tap a number on the board to start!';
      return;
    }
    el.lastBall.replaceChildren(ballEl(last));
    el.lastCall.textContent = `${last} — ${BingoHints.getCall(last)}`;
    el.lastMeta.textContent = `Ball ${state.called.length} of ${BALL_COUNT}`;
  }

  function renderHistory() {
    if (!state.called.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No numbers called yet.';
      el.historyList.replaceChildren(empty);
      return;
    }
    el.historyList.replaceChildren(...[...state.called].reverse().map((n) => {
      const b = ballEl(n);
      b.title = `${n} — ${ordinal(state.called.indexOf(n) + 1)} ball`;
      return b;
    }));
  }

  function renderPrizes() {
    el.prizeList.replaceChildren(...state.prizes.map((p) => {
      const li = document.createElement('li');
      li.className = p.winner ? 'prize claimed' : 'prize';

      const icon = document.createElement('div');
      icon.className = 'prize-icon';
      icon.textContent = p.winner ? '🏆' : p.icon;

      const body = document.createElement('div');
      body.className = 'prize-body';
      const name = document.createElement('div');
      name.className = 'prize-name';
      const title = document.createElement('span');
      title.className = 'prize-title';
      title.textContent = p.name;
      name.append(title);
      const status = document.createElement('div');
      status.className = 'prize-status';
      if (p.winner) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'CLAIMED';
        name.append(badge);
        const at = p.winner.number != null ? ` · on ball ${p.winner.ball} (${p.winner.number})` : '';
        status.textContent = `Won by ${p.winner.name}${at}`;
      } else {
        status.textContent = `${p.desc} · up for grabs!`;
      }
      body.append(name, status);

      const actions = document.createElement('div');
      actions.className = 'prize-actions';
      const main = document.createElement('button');
      main.type = 'button';
      main.className = p.winner ? 'btn small ghost' : 'btn small primary';
      main.dataset.action = p.winner ? 'reopen' : 'claim';
      main.dataset.id = p.id;
      main.textContent = p.winner ? 'Reopen' : 'Claim';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-btn';
      remove.dataset.action = 'remove';
      remove.dataset.id = p.id;
      remove.title = `Remove "${p.name}"`;
      remove.textContent = '✕';
      actions.append(main, remove);

      li.append(icon, body, actions);
      return li;
    }));
  }

  function renderHint() {
    tiles.forEach((tile, n) => tile && tile.classList.toggle('selected', Boolean(pending) && pending.n === n));
    if (!pending) {
      el.hintPopup.hidden = true;
      return;
    }
    el.hintPopup.hidden = false;
    el.hintBall.textContent = pending.n;
    el.hintList.replaceChildren(...pending.hints.map((text, i) => {
      const li = document.createElement('li');
      li.dataset.index = i;
      li.tabIndex = 0;
      li.title = 'Tap once you have read this hint out';
      li.textContent = text;
      li.classList.toggle('read', pending.read.has(i));
      return li;
    }));
    el.hintProgress.textContent = `${pending.hints.length} hints · trickiest first · tap one to tick it off`;
  }

  function toggleHintRead(li) {
    if (!pending || !li) return;
    const i = Number(li.dataset.index);
    if (pending.read.has(i)) {
      pending.read.delete(i);
    } else {
      pending.read.add(i);
      speak(pending.hints[i]);
    }
    li.classList.toggle('read', pending.read.has(i));
  }

  function renderToggles() {
    el.soundBtn.textContent = state.sound ? '🔔' : '🔕';
    el.soundBtn.setAttribute('aria-pressed', String(state.sound));
    el.voiceBtn.classList.toggle('off', !state.voice);
    el.voiceBtn.setAttribute('aria-pressed', String(state.voice));
    el.voiceBtn.title = state.voice ? 'Voice is ON — ticked hints and calls are read aloud' : 'Voice is OFF — click to read ticked hints and calls aloud';
  }

  function render() {
    renderStats();
    renderBoard();
    renderLast();
    renderHistory();
    renderPrizes();
    renderHint();
    renderToggles();
  }

  // ---- Guess timer ----
  let timer = null;
  let timeLeft = 0;
  function stopTimer() {
    clearInterval(timer);
    timer = null;
    el.timerBtn.classList.remove('running');
    el.timerBtn.textContent = `⏱️ ${TIMER_SECONDS}s timer`;
    el.timerBar.style.width = '0';
  }
  function updateTimer() {
    el.timerBtn.textContent = `⏱️ ${timeLeft}s`;
    el.timerBar.style.width = `${(timeLeft / TIMER_SECONDS) * 100}%`;
  }
  function toggleTimer() {
    if (timer) { stopTimer(); return; }
    if (!pending) return;
    timeLeft = TIMER_SECONDS;
    el.timerBtn.classList.add('running');
    updateTimer();
    sfx.tick();
    timer = setInterval(() => {
      timeLeft -= 1;
      if (timeLeft <= 0) {
        stopTimer();
        sfx.buzz();
        toast("⏰ Time's up! Shout out your guesses!");
        speak("Time's up!");
        return;
      }
      if (timeLeft <= 3) sfx.tick();
      updateTimer();
    }, 1000);
  }

  // ---- Game actions ----
  const DOUBLE_TAP_MS = 400;
  let popupOpenedByTapAt = 0; // lets the 2nd tap of a double-tap (which lands on the popup) mark the ball

  function startHints(n, { fromTap = false } = {}) {
    if (!Number.isInteger(n) || n < 1 || n > BALL_COUNT) {
      toast(`Enter a number from 1 to ${BALL_COUNT}.`, 'warn');
      return;
    }
    const pos = state.called.indexOf(n);
    if (pos !== -1) {
      toast(`${n} was already called (${ordinal(pos + 1)} ball). Roll again!`, 'warn');
      sfx.buzz();
      return;
    }
    stopTimer();
    pending = { n, hints: BingoHints.getHints(n), read: new Set() };
    popupOpenedByTapAt = fromTap ? Date.now() : 0;
    el.ballInput.blur();
    renderHint();
    sfx.pop();
    el.revealBtn.focus({ preventScroll: true });
  }

  // Two digits trigger hints instantly; a single digit waits for Enter (or a leading zero, e.g. 07).
  function setEntryHelp(digit) {
    el.entryHelp.hidden = !digit;
    el.entryHelp.textContent = digit ? `Press Enter for ball ${digit} — or type the second digit.` : '';
  }
  function submitEntry() {
    const raw = el.ballInput.value;
    if (!raw) return;
    el.ballInput.value = '';
    setEntryHelp('');
    startHints(Number(raw));
  }
  function onEntryInput() {
    const digits = el.ballInput.value.replace(/\D/g, '').slice(0, 2);
    if (digits !== el.ballInput.value) el.ballInput.value = digits;
    if (digits.length === 2) submitEntry();
    else setEntryHelp(digits);
  }

  function cancelHints() {
    pending = null;
    stopTimer();
    renderHint();
  }

  function callNumber(n) {
    if (state.called.includes(n)) return;
    pending = null;
    stopTimer();
    state.called.push(n);
    save();
    render();
    const call = BingoHints.getCall(n);
    sfx.ding();
    speak(`${n}. ${call}!`);
    if (state.called.length >= BALL_COUNT) setTimeout(() => toast('That was the last ball in the bag! 🎉'), 1500);
  }

  function revealPending() {
    if (pending) callNumber(pending.n);
  }

  function drawRandom() {
    const remaining = [];
    for (let n = 1; n <= BALL_COUNT; n++) if (!state.called.includes(n)) remaining.push(n);
    if (!remaining.length) { toast('All balls have been drawn! 🎉'); return; }
    startHints(remaining[Math.floor(Math.random() * remaining.length)]);
  }

  function undoLast() {
    const last = state.called[state.called.length - 1];
    if (last == null) return;
    if (!confirm(`Undo the last ball (${last})?`)) return;
    state.called.pop();
    save();
    render();
    toast(`↩️ ${last} has been un-called.`);
  }

  function unmark(n) {
    const idx = state.called.indexOf(n);
    if (idx === -1) return;
    if (!confirm(`Unmark ${n}? It was the ${ordinal(idx + 1)} ball called.`)) return;
    state.called.splice(idx, 1);
    save();
    render();
    toast(`${n} unmarked.`);
  }

  function newGame() {
    if (!confirm('Start a new game?\n\nThis clears all called numbers and prize winners (your prize list is kept).')) return;
    state.called = [];
    state.prizes.forEach((p) => { p.winner = null; });
    cancelHints();
    hideOverlay();
    save();
    render();
    toast('🍀 New game started — good luck everyone!');
  }

  // ---- Prizes ----
  let claimingId = null;

  function openClaim(id) {
    const prize = state.prizes.find((p) => p.id === id);
    if (!prize) return;
    claimingId = id;
    el.claimPrizeName.textContent = prize.name;
    el.winnerName.value = '';
    el.ticketNumbers.value = '';
    renderTicketCheck();
    el.claimDialog.returnValue = '';
    el.claimDialog.showModal();
    el.winnerName.focus();
  }

  function renderTicketCheck() {
    const nums = [...new Set((el.ticketNumbers.value.match(/\d+/g) || []).map(Number))]
      .filter((n) => n >= 1 && n <= BALL_COUNT);
    if (!nums.length) { el.ticketResult.replaceChildren(); return; }
    const called = new Set(state.called);
    const missing = nums.filter((n) => !called.has(n));
    const chips = nums.map((n) => {
      const chip = document.createElement('span');
      chip.className = called.has(n) ? 'chip ok' : 'chip no';
      chip.textContent = called.has(n) ? `✓ ${n}` : `✗ ${n}`;
      return chip;
    });
    const verdict = document.createElement('div');
    verdict.className = missing.length ? 'verdict no' : 'verdict ok';
    verdict.textContent = missing.length
      ? `❌ Not called yet: ${missing.join(', ')} — looks like a bogey!`
      : `✅ All ${nums.length} numbers have been called — valid claim!`;
    el.ticketResult.replaceChildren(...chips, verdict);
  }

  function onClaimClosed() {
    const prize = state.prizes.find((p) => p.id === claimingId);
    const action = el.claimDialog.returnValue;
    claimingId = null;
    if (!prize) return;

    if (action === 'bogey') {
      sfx.buzz();
      showOverlay({ emoji: '🙅', title: 'BOGEY!', subtitle: `False alarm on ${prize.name} — the game goes on!`, duration: 3500 });
      speak('Bogey! False alarm. The game goes on!');
      return;
    }
    if (action !== 'confirm') return;

    const name = el.winnerName.value.trim();
    if (!name) return;
    prize.winner = { name, ball: state.called.length, number: state.called[state.called.length - 1] ?? null, at: Date.now() };
    save();
    renderPrizes();
    renderStats();
    showOverlay({ emoji: '🏆', title: `${prize.name} — claimed!`, subtitle: `Congratulations, ${name}! 🎉`, duration: 6000 });
    sfx.fanfare();
    confetti(260);
    speak(`Congratulations ${name}! ${prize.name} has been claimed.`);
    if (state.prizes.every((p) => p.winner)) {
      setTimeout(() => toast("🎊 All prizes are claimed — that's a wrap! Thanks for playing!"), 2500);
    }
  }

  function onPrizeAction(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const prize = state.prizes.find((p) => p.id === btn.dataset.id);
    if (!prize) return;
    if (btn.dataset.action === 'claim') {
      openClaim(prize.id);
    } else if (btn.dataset.action === 'reopen') {
      if (!confirm(`Reopen "${prize.name}"? This removes ${prize.winner.name} as the winner.`)) return;
      prize.winner = null;
      save();
      renderPrizes();
      renderStats();
    } else if (btn.dataset.action === 'remove') {
      if (!confirm(`Remove the prize "${prize.name}"?`)) return;
      state.prizes = state.prizes.filter((p) => p.id !== prize.id);
      save();
      renderPrizes();
      renderStats();
    }
  }

  function addPrize(e) {
    e.preventDefault();
    const name = el.newPrizeName.value.trim();
    if (!name) return;
    state.prizes.push({ id: uid(), name, icon: '🎁', desc: 'Bonus prize', winner: null });
    el.newPrizeName.value = '';
    save();
    renderPrizes();
    renderStats();
  }

  // ---- Title ----
  function applyTitle() {
    el.title.textContent = state.title;
    document.title = `${state.title} 🎱`;
  }

  // ---- Events ----
  el.rollForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (el.ballInput.value) submitEntry();
    else el.ballInput.focus();
  });
  el.ballInput.addEventListener('input', onEntryInput);
  el.drawBtn.addEventListener('click', drawRandom);

  el.hintList.addEventListener('click', (e) => toggleHintRead(e.target.closest('li')));
  el.hintList.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleHintRead(e.target.closest('li')); }
  });
  el.timerBtn.addEventListener('click', toggleTimer);
  el.revealBtn.addEventListener('click', revealPending);
  el.cancelHintBtn.addEventListener('click', cancelHints);
  el.closeHintBtn.addEventListener('click', cancelHints);

  // The popup covers the board, so the 2nd tap of a double-tap lands here: treat it as "mark rolled".
  el.hintPopup.addEventListener('click', (e) => {
    if (pending && popupOpenedByTapAt && Date.now() - popupOpenedByTapAt < DOUBLE_TAP_MS) {
      e.stopPropagation();
      callNumber(pending.n);
      return;
    }
    if (e.target === el.hintPopup) cancelHints(); // tap outside the card closes it
  }, true);

  // One tap = show hints (safe if touched by accident); a quick second tap = mark it rolled.
  // Handled manually because mobile browsers don't reliably fire dblclick.
  let lastTap = { n: 0, time: 0 };
  el.board.addEventListener('click', (e) => {
    const tile = e.target.closest('.tile[data-n]');
    if (!tile) return;
    const n = Number(tile.dataset.n);
    const now = Date.now();
    const isDouble = lastTap.n === n && now - lastTap.time < DOUBLE_TAP_MS;
    lastTap = isDouble ? { n: 0, time: 0 } : { n, time: now };
    const pos = state.called.indexOf(n);
    if (pos !== -1) {
      if (isDouble) unmark(n);
      else toast(`${n} was the ${ordinal(pos + 1)} ball. Double-tap it to unmark.`);
    } else if (isDouble) {
      callNumber(n);
    } else {
      startHints(n, { fromTap: true });
    }
  });

  el.undoBtn.addEventListener('click', undoLast);
  el.newGameBtn.addEventListener('click', newGame);
  el.soundBtn.addEventListener('click', () => { state.sound = !state.sound; saveLocal(); renderToggles(); sfx.pop(); });
  el.voiceBtn.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) { toast('Sorry, this browser cannot speak.', 'warn'); return; }
    state.voice = !state.voice;
    saveLocal();
    renderToggles();
    if (state.voice) speak('Voice on! Let the games begin.');
    else window.speechSynthesis.cancel();
  });
  el.fullscreenBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  });

  el.prizeList.addEventListener('click', onPrizeAction);
  el.addPrizeForm.addEventListener('submit', addPrize);
  el.ticketNumbers.addEventListener('input', renderTicketCheck);
  el.claimDialog.addEventListener('close', onClaimClosed);

  el.overlay.addEventListener('click', hideOverlay);

  el.title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.title.blur(); } });
  el.title.addEventListener('blur', () => {
    const title = el.title.textContent.trim().slice(0, 60) || DEFAULT_TITLE;
    const changed = title !== state.title;
    state.title = title;
    applyTitle();
    if (changed) save();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.overlay.hidden) { hideOverlay(); return; }
    if (e.key === 'Escape' && pending) { cancelHints(); return; }
    if (isTyping(e.target) || el.claimDialog.open || el.shareDialog.open || !el.hostGate.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key) && !pending) {
      // Focusing during keydown lets the typed digit land in the input.
      hideOverlay();
      el.ballInput.focus();
      return;
    }
    if (!pending) return;
    const key = e.key.toLowerCase();
    if (key === 't') toggleTimer();
    else if (key === 'r') { e.preventDefault(); revealPending(); }
  });

  // ---- Sync status ----
  const SYNC_LABELS = {
    local: ['💾 This device', 'Saved in this browser only. Set up cloud sync to host from any device.'],
    connecting: ['☁️ Connecting…', 'Connecting to the cloud…'],
    saving: ['☁️ Saving…', 'Saving to the cloud…'],
    synced: ['☁️ Synced', 'Saved to the cloud. Players see changes live.'],
    offline: ['⚠️ Not synced', 'Changes are not reaching the cloud yet.'],
  };
  function setSync(status, detail = '') {
    const [label, tip] = SYNC_LABELS[status];
    el.syncStatus.textContent = label;
    el.syncStatus.dataset.status = status;
    el.syncStatus.title = detail ? `${tip} (${detail})` : tip;
  }

  // ---- Players' screen (link + QR code) ----
  const playersUrl = () => {
    const url = new URL('players.html', window.location.href);
    if (cloud && cloudGameId) url.searchParams.set('game', cloudGameId);
    else if (cloudAvailable) url.searchParams.set('mode', 'local');
    return url.href;
  };

  function openShare() {
    const url = playersUrl();
    el.shareUrl.value = url;
    el.openPlayersLink.href = url;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      el.qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch {
      el.qrBox.textContent = 'QR code unavailable — share the link instead.';
    }
    const onWeb = /^https?:$/.test(window.location.protocol);
    if (!cloud) {
      el.shareNote.textContent = cloudAvailable
        ? 'This-device mode: the players\' screen only updates in this browser (handy for a projector or second window). Switch to online hosting so players can follow on their own phones.'
        : 'Cloud sync is off, so the players\' screen only updates in this browser (handy for a projector or second window). To let players use their own phones, set up cloud sync: see README → "Play across devices".';
    } else if (!onWeb) {
      el.shareNote.textContent = 'This page is opened from a file, so phones can\'t reach the link. Publish the site (e.g. GitHub Pages) and open the QR code from there.';
    } else {
      el.shareNote.textContent = 'Live for everyone with the link: no sign-in needed to watch.';
    }
    el.modeSwitchBtn.hidden = !cloudAvailable;
    el.modeSwitchBtn.textContent = localMode ? '☁️ Switch to online hosting (sign in)' : '💾 Switch to this-device mode';
    el.shareDialog.showModal();
  }

  function switchMode() {
    if (localMode) {
      if (!confirm('Switch to online hosting?\n\nYou\'ll sign in with Google. If you already have an online game, it replaces the game on this device.')) return;
      localStorage.removeItem(MODE_KEY);
    } else {
      if (!confirm('Switch to this-device mode?\n\nThe game stays in this browser only, and players\' phones stop getting updates. Your online game is kept for when you switch back.')) return;
      localStorage.setItem(MODE_KEY, 'local');
    }
    window.location.reload();
  }
  el.modeSwitchBtn.addEventListener('click', switchMode);
  el.localModeBtn.addEventListener('click', () => {
    localStorage.setItem(MODE_KEY, 'local');
    window.location.reload();
  });

  el.shareBtn.addEventListener('click', openShare);
  el.copyLinkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(el.shareUrl.value);
      toast('🔗 Link copied!');
    } catch {
      el.shareUrl.select();
      toast('Press Ctrl+C to copy the link.', 'warn');
    }
  });

  // ---- Host sign-in + cloud sync ----
  function showGate(text, { signIn = false, signOut = false } = {}) {
    el.gateText.textContent = text;
    el.signInBtn.hidden = !signIn;
    el.gateSignOutBtn.hidden = !signOut;
    el.localModeBtn.hidden = !(signIn || signOut);
    el.hostGate.hidden = false;
  }

  function applyRemote(data) {
    const remote = {
      title: typeof data.title === 'string' && data.title ? data.title : DEFAULT_TITLE,
      called: cleanCalled(data.called),
      prizes: Array.isArray(data.prizes) ? data.prizes : [],
    };
    if (JSON.stringify(remote) === JSON.stringify(sharedState())) return;
    Object.assign(state, remote);
    if (pending && state.called.includes(pending.n)) cancelHints();
    saveLocal();
    applyTitle();
    render();
  }

  function startCloud() {
    setSync('connecting');
    showGate('Connecting…');
    cloud.initHost().then(() => {
      let unwatch = null;
      cloud.onAuthChange((user) => {
        if (unwatch) { unwatch(); unwatch = null; }
        cloudLive = false;
        cloudGameId = null;
        el.accountBox.hidden = true;
        if (!user) {
          showGate('Sign in with your Google account to host your own game. Your players follow it with the QR code.', { signIn: true });
          return;
        }
        // Local copy belongs to someone else (shared browser): don't carry their game over.
        const localIsMine = !state.ownerUid || state.ownerUid === user.uid;
        cloudGameId = user.uid;
        state.ownerUid = user.uid;
        el.accountEmail.textContent = user.email || user.displayName || 'you';
        el.accountBox.hidden = false;
        showGate('Loading your game…');
        let first = true;
        unwatch = cloud.watchGame(cloudGameId, (data, meta) => {
          if (first) {
            first = false;
            cloudLive = true;
            el.hostGate.hidden = true;
            if (data) {
              applyRemote(data);
              saveLocal();
              setSync('synced');
            } else {
              // First time this account hosts: publish this device's game, or start fresh.
              if (!localIsMine) resetGame();
              save();
              render();
            }
            return;
          }
          if (data && !meta.fromThisDevice) applyRemote(data);
          if (!meta.fromThisDevice) setSync(meta.fromCache ? 'offline' : 'synced', meta.fromCache ? 'offline' : '');
        }, (err) => {
          cloudLive = false;
          setSync('offline', err.message);
          showGate(`Couldn't load your game: ${err.message}`, { signOut: true });
        });
      });
    }).catch((err) => {
      setSync('offline', err.message);
      showGate(`Couldn't reach the cloud (${err.message}). Check your internet connection and reload.`);
    });
  }

  function resetGame() {
    state.title = DEFAULT_TITLE;
    state.called = [];
    state.prizes = freshPrizes();
    cancelHints();
    applyTitle();
  }

  el.signInBtn.addEventListener('click', () => {
    cloud.signIn().catch((err) => {
      if (err && err.code === 'auth/popup-closed-by-user') return;
      el.gateText.textContent = `Sign-in failed: ${err.message}`;
    });
  });
  el.gateSignOutBtn.addEventListener('click', () => cloud.signOut());
  el.signOutBtn.addEventListener('click', () => { el.shareDialog.close(); cloud.signOut(); });

  // ---- Start ----
  buildBoard();
  applyTitle();
  render();
  if (cloud) startCloud();
  else setSync('local');
})();
