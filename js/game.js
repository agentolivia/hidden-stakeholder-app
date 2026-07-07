// State machine, timer, sonar-ping mechanic, animation triggers, persistence.
'use strict';

const STORAGE_KEY = 'hiddenStakeholder:v2';

const state = {
  screen: 'TITLE',
  roundIndex: 0,
  results: [], // { found: boolean, timeMs: number, pingsUsed: number, reason: string }
  rafId: null,
  roundStart: 0,
  roundEnded: false,
  scale: 1,
  pingsRemaining: 0,
  pingsUsed: 0,
  lastPingAt: -Infinity,
};

const els = {};

function cacheEls() {
  els.screens = {
    TITLE: document.getElementById('screen-title'),
    ROUND_INTRO: document.getElementById('screen-round-intro'),
    PLAYING: document.getElementById('screen-play'),
    ROUND_RESULT: document.getElementById('screen-round-result'),
    GAME_SUMMARY: document.getElementById('screen-summary'),
  };
  els.bestScore = document.getElementById('best-score');
  els.btnStart = document.getElementById('btn-start');

  els.roundIntroTitle = document.getElementById('round-intro-title');
  els.roundIntroText = document.getElementById('round-intro-text');
  els.btnRoundStart = document.getElementById('btn-round-start');

  els.hudRoundLabel = document.getElementById('hud-round-label');
  els.progressFill = document.getElementById('progress-fill');
  els.pingStatus = document.getElementById('ping-status');
  els.pingDots = document.getElementById('ping-dots');
  els.sceneViewport = document.getElementById('scene-viewport');
  els.scene = document.getElementById('scene');

  els.resultStage = document.querySelector('#screen-round-result .result-stage');
  els.resultTugboatWrap = document.getElementById('result-tugboat-wrap');
  els.resultParticles = document.getElementById('result-particles');
  els.resultHeading = document.getElementById('result-heading');
  els.resultMessage = document.getElementById('result-message');
  els.btnResultContinue = document.getElementById('btn-result-continue');

  els.summaryHeading = document.getElementById('summary-heading');
  els.summaryStats = document.getElementById('summary-stats');
  els.summaryUrl = document.getElementById('summary-url');
  els.btnReplay = document.getElementById('btn-replay');
}

function showScreen(name) {
  state.screen = name;
  Object.entries(els.screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
}

function pickDecoyLine(decoy) {
  if (decoy.tooltip) return decoy.tooltip;
  return DECOY_LINE_BANK[Math.floor(Math.random() * DECOY_LINE_BANK.length)];
}

function placeSprite(def) {
  const { el, width, height } = renderDoodleArt(def.sprite, {
    scale: def.scale || 1,
    paletteOverride: def.paletteOverride,
  });
  const wrap = document.createElement('div');
  wrap.className = 'scene-sprite';
  wrap.style.left = `${def.x - width / 2}px`;
  wrap.style.top = `${def.y - height / 2}px`;
  wrap.style.width = `${width}px`;
  wrap.style.height = `${height}px`;
  wrap.appendChild(el);
  return wrap;
}

function buildScene(round) {
  els.scene.innerHTML = '';
  els.scene.className = `scene ${round.sceneClass}`;

  const targetWrap = placeSprite(round.target);
  targetWrap.classList.add('scene-sprite--target');
  els.scene.appendChild(targetWrap);
  els.targetEl = targetWrap;

  round.decoys.forEach((decoy) => {
    els.scene.appendChild(placeSprite(decoy));
  });
}

function computeScale() {
  const vp = els.sceneViewport;
  const scale = vp.clientWidth / SCENE_W;
  state.scale = scale;
  els.scene.style.setProperty('--scale', scale);
}

function classifyTier(dist, round) {
  if (dist <= round.target.foundRadius) return 'found';
  const pct = dist / MAX_DIST;
  if (pct <= TIER_THRESHOLDS.hot) return 'hot';
  if (pct <= TIER_THRESHOLDS.warm) return 'warm';
  if (pct <= TIER_THRESHOLDS.cool) return 'cool';
  return 'cold';
}

function downgradeTier(tier) {
  const order = ['cold', 'cool', 'warm', 'hot'];
  const idx = order.indexOf(tier);
  return idx <= 0 ? 'cold' : order[idx - 1];
}

function spawnRipple(x, y, tier) {
  const ripple = document.createElement('div');
  ripple.className = 'ping-ripple';
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.setProperty('--tier-color', TIER_COLOR[tier]);
  els.scene.appendChild(ripple);
  ripple.addEventListener('animationend', () => ripple.remove());
}

function setPingStatus(tier, text) {
  els.pingStatus.textContent = text;
  els.pingStatus.className = `ping-status ping-status--${tier}`;
}

function initPingDots(total) {
  els.pingDots.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const dot = document.createElement('span');
    dot.className = 'ping-dot';
    els.pingDots.appendChild(dot);
  }
}

function markPingUsed(usedCount) {
  const dot = els.pingDots.children[usedCount - 1];
  if (dot) dot.classList.add('used');
}

function onSceneTap(evt) {
  if (state.screen !== 'PLAYING' || state.roundEnded) return;
  if (state.pingsRemaining <= 0) return;

  const now = performance.now();
  if (now - state.lastPingAt < PING_COOLDOWN_MS) return;
  state.lastPingAt = now;

  const rect = els.sceneViewport.getBoundingClientRect();
  const x = (evt.clientX - rect.left) / state.scale;
  const y = (evt.clientY - rect.top) / state.scale;

  const round = ROUNDS[state.roundIndex];
  const dist = Math.hypot(x - round.target.x, y - round.target.y);
  let tier = classifyTier(dist, round);

  state.pingsRemaining -= 1;
  state.pingsUsed += 1;
  markPingUsed(state.pingsUsed);

  const occluder = round.decoys.find((d) => d.occluder);
  if (occluder && tier !== 'found') {
    const occDist = Math.hypot(x - occluder.x, y - occluder.y);
    if (occDist < OCCLUDER_DISTORT_RADIUS) tier = downgradeTier(tier);
  }

  spawnRipple(x, y, tier);

  if (tier === 'found') {
    els.targetEl.classList.add('target-reveal');
    setPingStatus('found', TIER_TEXT.found);
    const foundAtMs = performance.now() - state.roundStart;
    setTimeout(() => endRound(true, { reason: 'ping-found', forcedTimeMs: foundAtMs }), FOUND_REVEAL_DELAY_MS);
    return;
  }

  const nearDecoy = round.decoys.find((d) => Math.hypot(x - d.x, y - d.y) < DECOY_FLAVOR_RADIUS);
  const text =
    nearDecoy && (tier === 'cold' || tier === 'cool')
      ? `${TIER_TEXT[tier]} (${pickDecoyLine(nearDecoy)})`
      : TIER_TEXT[tier];
  setPingStatus(tier, text);

  if (state.pingsRemaining <= 0) {
    const exhaustedAtMs = performance.now() - state.roundStart;
    setTimeout(() => endRound(false, { reason: 'pings-exhausted', forcedTimeMs: exhaustedAtMs }), OUT_OF_PINGS_DELAY_MS);
  }
}

function tick(ts) {
  const round = ROUNDS[state.roundIndex];
  const elapsed = ts - state.roundStart;
  const remaining = round.duration - elapsed;
  const pct = Math.max(0, Math.min(1, remaining / round.duration));
  els.progressFill.style.width = `${pct * 100}%`;
  els.progressFill.classList.toggle('progress-danger', pct < 0.25);

  if (remaining <= 0) {
    endRound(false, { reason: 'timeout', forcedTimeMs: round.duration });
    return;
  }
  state.rafId = requestAnimationFrame(tick);
}

function startRoundIntro(idx) {
  state.roundIndex = idx;
  const round = ROUNDS[idx];
  els.roundIntroTitle.textContent = `Round ${round.id}: ${round.title}`;
  els.roundIntroText.textContent = round.intro;
  showScreen('ROUND_INTRO');
}

function startRound() {
  const round = ROUNDS[state.roundIndex];
  buildScene(round);
  els.hudRoundLabel.textContent = `Round ${round.id} of ${ROUNDS.length}: ${round.title}`;
  els.progressFill.style.width = '100%';
  els.progressFill.classList.remove('progress-danger');
  state.roundEnded = false;
  state.pingsRemaining = round.pings;
  state.pingsUsed = 0;
  state.lastPingAt = -Infinity;
  initPingDots(round.pings);
  setPingStatus('idle', TIER_TEXT.idle);
  showScreen('PLAYING');
  computeScale();
  state.roundStart = performance.now();
  state.rafId = requestAnimationFrame(tick);
}

function spawnParticles(container, count, className, contentFn) {
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = className;
    if (contentFn) p.textContent = contentFn(i);
    p.style.left = `${5 + Math.random() * 90}%`;
    p.style.animationDelay = `${Math.random() * 0.6}s`;
    container.appendChild(p);
    p.addEventListener('animationend', () => p.remove());
  }
}

function endRound(found, meta = {}) {
  if (state.roundEnded) return;
  state.roundEnded = true;
  cancelAnimationFrame(state.rafId);

  const timeMs = meta.forcedTimeMs != null ? meta.forcedTimeMs : performance.now() - state.roundStart;
  state.results.push({
    found,
    timeMs,
    pingsUsed: state.pingsUsed,
    reason: meta.reason || (found ? 'found' : 'timeout'),
  });

  showRoundResult(found);
}

function showRoundResult(found) {
  els.resultTugboatWrap.innerHTML = '';
  els.resultParticles.innerHTML = '';

  const { el, width, height } = renderDoodleArt('tugboat', { scale: 1.3 });
  el.classList.add('result-tugboat');
  els.resultTugboatWrap.style.width = `${width}px`;
  els.resultTugboatWrap.style.height = `${height}px`;
  els.resultTugboatWrap.appendChild(el);

  if (found) {
    el.classList.add('anim-launch-success');
    els.resultStage.classList.remove('stage-capsize');
    els.resultHeading.textContent = 'LAUNCHED SMOOTHLY';
    els.resultMessage.textContent = 'Found them! Feedback: "Actually... this works." Launch proceeds.';
    spawnParticles(els.resultParticles, 16, 'confetti-piece', null);
  } else {
    el.classList.add('anim-capsize');
    els.resultStage.classList.add('stage-capsize');
    els.resultHeading.textContent = 'THE LAUNCH HAS CAPSIZED';
    els.resultMessage.textContent = FEEDBACK_LINES[Math.floor(Math.random() * FEEDBACK_LINES.length)];
    spawnParticles(
      els.resultParticles,
      6,
      'feedback-bubble',
      () => FEEDBACK_LINES[Math.floor(Math.random() * FEEDBACK_LINES.length)]
    );
  }

  const isLast = state.roundIndex === ROUNDS.length - 1;
  els.btnResultContinue.textContent = isLast ? 'See Results' : 'Continue';
  showScreen('ROUND_RESULT');
}

function proceedAfterResult() {
  const next = state.roundIndex + 1;
  if (next < ROUNDS.length) {
    startRoundIntro(next);
  } else {
    showSummary();
  }
}

function loadBest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveBestIfImproved(roundsCleared, totalMs, pingsUsed) {
  const current = loadBest();
  const isBetter =
    !current ||
    roundsCleared > current.bestRoundsCleared ||
    (roundsCleared === current.bestRoundsCleared && pingsUsed < current.bestPingsUsed) ||
    (roundsCleared === current.bestRoundsCleared &&
      pingsUsed === current.bestPingsUsed &&
      totalMs < current.bestTotalMs);
  if (isBetter) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ bestRoundsCleared: roundsCleared, bestPingsUsed: pingsUsed, bestTotalMs: totalMs })
    );
  }
  return isBetter ? { bestRoundsCleared: roundsCleared, bestPingsUsed: pingsUsed, bestTotalMs: totalMs } : current;
}

function renderBestScoreLabel() {
  const best = loadBest();
  if (!best) {
    els.bestScore.textContent = 'No launches yet. Be the first to clear the harbor.';
    return;
  }
  const seconds = (best.bestTotalMs / 1000).toFixed(1);
  els.bestScore.textContent = `Best run: ${best.bestRoundsCleared}/${ROUNDS.length} rounds launched clean, ${best.bestPingsUsed} pings used, ${seconds}s total.`;
}

function randomPreviewSlug() {
  return Math.random().toString(36).slice(2, 7);
}

function showSummary() {
  const roundsCleared = state.results.filter((r) => r.found).length;
  const totalMs = state.results.reduce((sum, r) => sum + r.timeMs, 0);
  const pingsUsedTotal = state.results.reduce((sum, r) => sum + r.pingsUsed, 0);
  const best = saveBestIfImproved(roundsCleared, totalMs, pingsUsedTotal);

  if (roundsCleared === ROUNDS.length) {
    els.summaryHeading.textContent = 'LAUNCHED SMOOTHLY';
    els.summaryStats.textContent = `You triangulated every stakeholder before their feedback could capsize the launch, using ${pingsUsedTotal} pings. LGTM, truly.`;
  } else if (roundsCleared === 0) {
    els.summaryHeading.textContent = `${ROUNDS.length} CAPSIZES`;
    els.summaryStats.textContent = "Maybe stakeholder review isn't the bottleneck. (It's the bottleneck.)";
  } else {
    els.summaryHeading.textContent = `${roundsCleared}/${ROUNDS.length} LAUNCHED CLEAN`;
    els.summaryStats.textContent = `${ROUNDS.length - roundsCleared} launch(es) capsized by last-minute feedback. Best run: ${best.bestRoundsCleared}/${ROUNDS.length}, ${best.bestPingsUsed} pings, ${(best.bestTotalMs / 1000).toFixed(1)}s.`;
  }

  els.summaryUrl.textContent =
    roundsCleared === ROUNDS.length
      ? `yourlaunch-preview-${randomPreviewSlug()}.tugboat.dev — status: live, zero last-minute pivots`
      : `yourlaunch-preview-${randomPreviewSlug()}.tugboat.dev — status: capsized, incident review pending`;

  showScreen('GAME_SUMMARY');
}

function startGame() {
  state.results = [];
  startRoundIntro(0);
}

function init() {
  cacheEls();
  renderBestScoreLabel();
  showScreen('TITLE');

  els.btnStart.addEventListener('click', startGame);
  els.btnRoundStart.addEventListener('click', startRound);
  els.btnResultContinue.addEventListener('click', proceedAfterResult);
  els.btnReplay.addEventListener('click', () => {
    renderBestScoreLabel();
    showScreen('TITLE');
  });

  els.scene.addEventListener('pointerdown', onSceneTap);

  const debouncedRescale = debounce(() => {
    if (state.screen === 'PLAYING') computeScale();
  }, 100);
  window.addEventListener('resize', debouncedRescale);
  window.addEventListener('orientationchange', debouncedRescale);
}

function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

document.addEventListener('DOMContentLoaded', init);
