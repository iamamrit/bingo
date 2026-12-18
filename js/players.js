/* Players' screen: read-only, live view of the host's game. */
(() => {
  'use strict';

  const BALL_COUNT = 99;
  const STORAGE_KEY = 'officeBingo.v1';
  const DEFAULT_TITLE = 'Office Bingo Bash';
  const DECADE_COLORS = ['#2a7de1', '#ffc600', '#00358e', '#3fa9f5', '#e0ae00', '#1a5dbf', '#6cc3ff', '#5b8def', '#ffd94d', '#0b4da2'];

  const $ = (id) => document.getElementById(id);
  const el = {
    title: $('gameTitle'), calledCount: $('calledCount'), leftCount: $('leftCount'), prizeCount: $('prizeCount'),
    liveStatus: $('liveStatus'), lastBall: $('lastBall'), lastCall: $('lastCall'), lastMeta: $('lastMeta'),
    historyList: $('historyList'), board: $('board'), prizeList: $('prizeList'), toasts: $('toasts'), confetti: $('confetti'),
  };

  const cloud = window.BingoCloud && window.BingoCloud.enabled ? window.BingoCloud : null;
  const callFor = (n) => (window.BingoHints ? window.BingoHints.getCall(n) : `Number ${n}`);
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

  function toast(message) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    el.toasts.append(t);
    setTimeout(() => { t.classList.add('hide'); setTimeout(() => t.remove(), 450); }, 4500);
  }

  // Small confetti burst for prize winners.
  const confetti = (() => {
    const ctx = el.confetti.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pieces = [];
    let running = false;
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      el.confetti.width = innerWidth * dpr;
      el.confetti.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();
    function frame() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      pieces.forEach((p) => {
        p.vy += 0.3; p.x += p.vx; p.y += p.vy; p.rot += p.spin;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      pieces = pieces.filter((p) => p.y < innerHeight + 30);
      if (pieces.length) requestAnimationFrame(frame);
      else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }
    return (count) => {
      if (reduced) return;
      for (let i = 0; i < count; i++) {
        pieces.push({
          x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.4, y: innerHeight * 0.4,
          vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 14 - 4,
          size: 7 + Math.random() * 7, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.4,
          color: DECADE_COLORS[i % DECADE_COLORS.length],
        });
      }
      if (!running) { running = true; requestAnimationFrame(frame); }
    };
  })();

  // ---- Board ----
  const tiles = [];
  for (let n = 1; n <= BALL_COUNT; n++) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    const label = document.createElement('span');
    label.textContent = n;
    tile.append(label);
    tiles[n] = tile;
    el.board.append(tile);
  }
  for (let i = BALL_COUNT % 10; i > 0 && i < 10; i++) {
    const filler = document.createElement('div');
    filler.className = 'tile filler';
    filler.setAttribute('aria-hidden', 'true');
    const icon = document.createElement('span');
    icon.textContent = '🎱';
    filler.append(icon);
    el.board.append(filler);
  }

  // ---- Rendering ----
  function normalise(data) {
    const called = [...new Set((data && Array.isArray(data.called) ? data.called : [])
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= BALL_COUNT))];
    return {
      title: (data && typeof data.title === 'string' && data.title) || DEFAULT_TITLE,
      called,
      prizes: data && Array.isArray(data.prizes) ? data.prizes : [],
    };
  }

  function render(game) {
    const { called, prizes } = game;
    const last = called[called.length - 1];
    const claimed = prizes.filter((p) => p.winner).length;

    el.title.textContent = game.title;
    document.title = `${game.title} · Players 🎱`;
    el.calledCount.textContent = called.length;
    el.leftCount.textContent = Math.max(0, BALL_COUNT - called.length);
    el.prizeCount.textContent = `${claimed}/${prizes.length}`;

    const order = new Map(called.map((n, i) => [n, i + 1]));
    for (let n = 1; n <= BALL_COUNT; n++) {
      const pos = order.get(n);
      tiles[n].classList.toggle('called', Boolean(pos));
      tiles[n].classList.toggle('latest', n === last);
      tiles[n].title = pos ? `${n} — ${ordinal(pos)} ball` : `${n} — not called yet`;
    }

    if (last == null) {
      const ph = document.createElement('div');
      ph.className = 'placeholder';
      ph.textContent = '?';
      el.lastBall.replaceChildren(ph);
      el.lastCall.textContent = 'Waiting for the first ball…';
      el.lastMeta.textContent = 'Get your ticket ready!';
    } else {
      el.lastBall.replaceChildren(ballEl(last));
      el.lastCall.textContent = `${last} — ${callFor(last)}`;
      el.lastMeta.textContent = `Ball ${called.length} of ${BALL_COUNT}`;
    }

    if (!called.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No numbers called yet.';
      el.historyList.replaceChildren(empty);
    } else {
      el.historyList.replaceChildren(...[...called].reverse().map((n) => ballEl(n)));
    }

    el.prizeList.replaceChildren(...prizes.map((p) => {
      const li = document.createElement('li');
      li.className = p.winner ? 'prize claimed' : 'prize';
      const icon = document.createElement('div');
      icon.className = 'prize-icon';
      icon.textContent = p.winner ? '🏆' : (p.icon || '🎁');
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
        badge.textContent = 'WON';
        name.append(badge);
        status.textContent = `Won by ${p.winner.name}`;
      } else {
        status.textContent = `${p.desc || ''}${p.desc ? ' · ' : ''}up for grabs!`;
      }
      body.append(name, status);
      li.append(icon, body);
      return li;
    }));
  }

  // Celebrate what changed since the last update (but not on first load).
  let previous = null;
  let gameKey = 'local';
  function update(data) {
    const game = normalise(data);
    if (previous) {
      const newBall = game.called.length > previous.called.length ? game.called[game.called.length - 1] : null;
      if (newBall != null && navigator.vibrate) navigator.vibrate(60);
      const wonBefore = new Set(previous.prizes.filter((p) => p.winner).map((p) => p.id));
      game.prizes.filter((p) => p.winner && !wonBefore.has(p.id)).forEach((p) => {
        toast(`🏆 ${p.name} won by ${p.winner.name}!`);
        confetti(180);
      });
    }
    previous = game;
    render(game);
    if (window.BingoTickets) window.BingoTickets.update(game, gameKey);
  }

  function setLive(status, text) {
    el.liveStatus.dataset.status = status;
    el.liveStatus.textContent = text;
  }

  // ---- Start ----
  render(normalise(null));
  if (window.BingoTickets) window.BingoTickets.init({ tiles, toast, confetti });
  const params = new URLSearchParams(window.location.search);
  if (cloud && params.get('mode') !== 'local') {
    const gameId = params.get('game');
    if (!cloud.isValidGameId(gameId)) {
      setLive('offline', '📷 Scan the host\'s QR code');
      el.lastCall.textContent = 'No game selected';
      el.lastMeta.textContent = 'Ask the host to show the 📱 Players QR code, and scan it to follow their game.';
      return;
    }
    gameKey = gameId;
    cloud.initViewer().then(() => {
      cloud.watchGame(gameId, (data, meta) => {
        setLive(meta.fromCache ? 'offline' : 'live', meta.fromCache ? '⚠️ Reconnecting…' : '🟢 Live');
        if (data) update(data);
        else setLive('connecting', '⏳ Waiting for the host…');
      }, (err) => setLive('offline', `⚠️ ${err.message}`));
    }).catch(() => setLive('offline', '⚠️ Offline — check your connection'));
  } else {
    // No cloud: mirror the host page open in this same browser (e.g. a projector window).
    const readLocal = () => {
      try { update(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch { update(null); }
    };
    readLocal();
    window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY || e.key === null) readLocal(); });
    setLive('local', '📺 Same-device mode');
  }
})();
