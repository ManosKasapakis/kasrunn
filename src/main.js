import { SoundEngine } from './audio.js';
import { Renderer } from './renderer.js';
import { GameEngine } from './game.js';
import { Leaderboard } from './leaderboard.js';
import { CharacterManager } from './characters.js';
import { getDailyInfo, getTimeUntilDailyReset } from './daily.js';

// DOM references
const canvas = document.getElementById('gameCanvas');
const hud = document.getElementById('hud');
const hudSector = document.getElementById('hudSector');
const hudScore = document.getElementById('hudScore');
const hudBest = document.getElementById('hudBest');
const hudBestBlock = document.getElementById('hudBestBlock');
const dashBarFill = document.getElementById('dashBarFill');
const dashStatus = document.getElementById('dashStatus');
const comboBadge = document.getElementById('comboBadge');
const comboValue = document.getElementById('comboValue');
const comboTimerFill = document.getElementById('comboTimerFill');

const menuOverlay = document.getElementById('menuOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const leaderboardOverlay = document.getElementById('leaderboardOverlay');
const cameraOverlay = document.getElementById('cameraOverlay');

const menuCallsignInput = document.getElementById('menuCallsignInput');
const modeBtnEndless = document.getElementById('modeBtnEndless');
const modeBtnDaily = document.getElementById('modeBtnDaily');
const endlessBestVal = document.getElementById('endlessBestVal');
const dailyModBadge = document.getElementById('dailyModBadge');
const dailyModTag = document.getElementById('dailyModTag');
const dailyCountdown = document.getElementById('dailyCountdown');
const dailyStatusLine = document.getElementById('dailyStatusLine');

const charGrid = document.getElementById('charGrid');
const btnUploadPhoto = document.getElementById('btnUploadPhoto');
const btnOpenCamera = document.getElementById('btnOpenCamera');
const photoFileInput = document.getElementById('photoFileInput');
const cameraFallbackInput = document.getElementById('cameraFallbackInput');
const photoSwatch = document.getElementById('photoSwatch');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const photoPlaceholder = document.getElementById('photoPlaceholder');

const cameraVideo = document.getElementById('cameraVideo');
const cameraError = document.getElementById('cameraError');
const btnSnapPhoto = document.getElementById('btnSnapPhoto');
const btnCloseCamera = document.getElementById('btnCloseCamera');

const btnStart = document.getElementById('btnStart');
const btnStartLabel = document.getElementById('btnStartLabel');
const btnMenuBoard = document.getElementById('btnMenuBoard');
const btnPause = document.getElementById('btnPause');
const btnResume = document.getElementById('btnResume');
const btnPauseRestart = document.getElementById('btnPauseRestart');
const btnPauseMenu = document.getElementById('btnPauseMenu');
const btnRetry = document.getElementById('btnRetry');
const btnGameOverBoard = document.getElementById('btnGameOverBoard');
const btnToMenu = document.getElementById('btnToMenu');

const btnLeaderboard = document.getElementById('btnLeaderboard');
const btnCloseBoard = document.getElementById('btnCloseBoard');
const btnRefreshBoard = document.getElementById('btnRefreshBoard');
const boardModeLabel = document.getElementById('boardModeLabel');
const boardStatusDot = document.getElementById('boardStatusDot');
const boardEmptyState = document.getElementById('boardEmptyState');
const boardBestValue = document.getElementById('boardBestValue');
const leaderboardBody = document.getElementById('leaderboardBody');

const btnMusic = document.getElementById('btnMusic');
const btnMute = document.getElementById('btnMute');
const iconSoundOn = document.getElementById('iconSoundOn');
const iconSoundOff = document.getElementById('iconSoundOff');

const newBestBanner = document.getElementById('newBestBanner');
const gameOverModeLabel = document.getElementById('gameOverModeLabel');
const dailyResultBox = document.getElementById('dailyResultBox');
const dailyRankMain = document.getElementById('dailyRankMain');
const dailyRankSub = document.getElementById('dailyRankSub');
const statScore = document.getElementById('statScore');
const statBest = document.getElementById('statBest');
const statBestBox = document.getElementById('statBestBox');
const statDistance = document.getElementById('statDistance');
const statShards = document.getElementById('statShards');
const statCombo = document.getElementById('statCombo');
const statSector = document.getElementById('statSector');

const touchJump = document.getElementById('touchJump');
const touchSlam = document.getElementById('touchSlam');
const touchDash = document.getElementById('touchDash');

// Core modules
const audio = new SoundEngine();
const renderer = new Renderer(canvas);
const leaderboard = new Leaderboard();
const characterManager = new CharacterManager();

let selectedMode = 'endless'; // 'endless' | 'daily'
let boardOpen = false;
let cameraOpen = false;
let cameraStream = null;
let autoSaveSeq = 0;

// Prefill saved name
menuCallsignInput.value = leaderboard.getPlayerName();

function getActiveCallsign() {
  const val = menuCallsignInput.value || leaderboard.getPlayerName() || 'RUNNER';
  return leaderboard.setPlayerName(val);
}

menuCallsignInput.addEventListener('change', () => {
  menuCallsignInput.value = getActiveCallsign();
});

menuCallsignInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    menuCallsignInput.value = getActiveCallsign();
    menuCallsignInput.blur();
    startSelectedMode();
  }
});

function isTypingInInput() {
  const el = document.activeElement;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
}

/* ---------- Daily Status & 2-Mode Selection ---------- */

function syncDailyInfoUI() {
  const info = getDailyInfo();
  const dailyDone = leaderboard.getTodayDailyResult();

  dailyModBadge.textContent = dailyDone ? 'DONE' : info.modifier.name;
  dailyModTag.textContent = info.modifier.name;
  dailyCountdown.textContent = getTimeUntilDailyReset();

  if (dailyDone) {
    modeBtnDaily.classList.add('locked');
    if (dailyDone.rank && dailyDone.total) {
      dailyStatusLine.textContent = `TODAY: ${dailyDone.score.toLocaleString()} · #${dailyDone.rank} / ${dailyDone.total}`;
    } else {
      dailyStatusLine.textContent = `TODAY: ${dailyDone.score.toLocaleString()}`;
    }
    if (selectedMode === 'daily') {
      selectMode('endless');
    }
  } else {
    modeBtnDaily.classList.remove('locked');
    dailyStatusLine.textContent = '1 ATTEMPT TODAY';
  }
}

function selectMode(mode) {
  if (mode === 'daily' && leaderboard.hasPlayedDailyToday()) {
    selectedMode = 'endless';
  } else {
    selectedMode = mode === 'daily' ? 'daily' : 'endless';
  }

  modeBtnEndless.classList.toggle('active', selectedMode === 'endless');
  modeBtnDaily.classList.toggle('active', selectedMode === 'daily');
  btnStartLabel.textContent = selectedMode === 'daily' ? 'PLAY DAILY' : 'PLAY ENDLESS';
  btnStart.classList.toggle('daily-play-btn', selectedMode === 'daily');
}

function startSelectedMode() {
  menuCallsignInput.value = getActiveCallsign();
  if (selectedMode === 'daily') {
    if (leaderboard.hasPlayedDailyToday()) {
      selectMode('endless');
      return;
    }
    const info = getDailyInfo();
    leaderboard.markDailyStarted(info.modifier.name);
  }
  engine.startRun(selectedMode);
}

modeBtnEndless.addEventListener('click', () => selectMode('endless'));
modeBtnDaily.addEventListener('click', () => {
  if (leaderboard.hasPlayedDailyToday()) return;
  selectMode('daily');
});

/* ---------- Character (Default / User Photo) ---------- */

function syncCharacterUI() {
  const activeId = characterManager.getSelectedId();
  charGrid.querySelectorAll('.char-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.char === activeId);
  });

  if (characterManager.hasCustomPhoto()) {
    photoPreviewImg.src = characterManager.customPhotoDataUrl;
    photoPreviewImg.classList.remove('hidden');
    photoPlaceholder.classList.add('hidden');
    photoSwatch.classList.add('has-photo');
  } else {
    photoPreviewImg.classList.add('hidden');
    photoPlaceholder.classList.remove('hidden');
    photoSwatch.classList.remove('has-photo');
  }
}

charGrid.addEventListener('click', (e) => {
  const card = e.target.closest('.char-card');
  if (!card) return;
  const charId = card.dataset.char;
  if (charId === 'photo' && !characterManager.hasCustomPhoto()) {
    photoFileInput.click();
    return;
  }
  characterManager.select(charId);
  syncCharacterUI();
});

btnUploadPhoto.addEventListener('click', () => photoFileInput.click());

async function handleImageFile(file) {
  if (!file) return;
  try {
    await characterManager.loadPhotoFromFile(file);
    syncCharacterUI();
  } catch {
    // Ignore invalid files
  }
}

photoFileInput.addEventListener('change', (e) => {
  handleImageFile(e.target.files?.[0]);
  photoFileInput.value = '';
});

cameraFallbackInput.addEventListener('change', (e) => {
  handleImageFile(e.target.files?.[0]);
  cameraFallbackInput.value = '';
});

function stopCameraStream() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((t) => t.stop());
    cameraStream = null;
  }
  cameraVideo.srcObject = null;
}

function closeCameraModal() {
  stopCameraStream();
  cameraOpen = false;
  cameraOverlay.classList.add('hidden');
}

async function openCameraModal() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraFallbackInput.click();
    return;
  }

  cameraError.classList.add('hidden');
  cameraOpen = true;
  cameraOverlay.classList.remove('hidden');
  btnSnapPhoto.disabled = true;

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
      audio: false,
    });
    cameraVideo.srcObject = cameraStream;
    await cameraVideo.play();
    btnSnapPhoto.disabled = false;
  } catch {
    cameraError.textContent = 'Camera unavailable. Use Gallery instead.';
    cameraError.classList.remove('hidden');
  }
}

btnOpenCamera.addEventListener('click', () => openCameraModal());
btnCloseCamera.addEventListener('click', () => closeCameraModal());
btnSnapPhoto.addEventListener('click', () => {
  if (!cameraStream || cameraVideo.videoWidth === 0) return;
  characterManager.setPhotoFromSource(
    cameraVideo,
    cameraVideo.videoWidth,
    cameraVideo.videoHeight,
    true
  );
  syncCharacterUI();
  closeCameraModal();
});

syncCharacterUI();

/* ---------- Audio Icons ---------- */

function syncAudioIcons() {
  iconSoundOn.classList.toggle('hidden', audio.muted);
  iconSoundOff.classList.toggle('hidden', !audio.muted);

  const musicActive = audio.musicEnabled && !audio.muted;
  btnMusic.classList.toggle('active-toggle', musicActive);
  btnMusic.classList.toggle('muted-toggle', !musicActive);
}
syncAudioIcons();

function formatScore(num) {
  return String(num).padStart(5, '0');
}

function syncMenuStats() {
  endlessBestVal.textContent = engine.getBestForMode('endless').toLocaleString();
  syncDailyInfoUI();
}

/* ---------- Endless Leaderboard ---------- */

function syncBoardModeHeader(syncing = false) {
  if (leaderboard.isOnline) {
    if (syncing) {
      boardModeLabel.textContent = 'SYNCING...';
      boardStatusDot.classList.remove('online');
    } else if (leaderboard.isOnlineSynced) {
      boardModeLabel.textContent = 'LIVE';
      boardStatusDot.classList.add('online');
    } else {
      boardModeLabel.textContent = 'OFFLINE';
      boardStatusDot.classList.remove('online');
    }
  } else {
    boardModeLabel.textContent = 'LOCAL';
    boardStatusDot.classList.remove('online');
  }
}

function renderLeaderboardTable() {
  const entries = leaderboard.getEntries();
  boardBestValue.textContent = engine.getBestForMode('endless').toLocaleString();
  leaderboardBody.innerHTML = '';
  boardEmptyState.classList.toggle('hidden', entries.length > 0);

  entries.forEach((entry, index) => {
    const rank = index + 1;
    const tr = document.createElement('tr');
    if (entry.isPlayer) tr.classList.add('player-row');

    const rankClass = rank <= 3 ? `rank-num rank-${rank}` : 'rank-num';

    const tdRank = document.createElement('td');
    const rankSpan = document.createElement('span');
    rankSpan.className = rankClass;
    rankSpan.textContent = String(rank);
    tdRank.appendChild(rankSpan);

    const tdName = document.createElement('td');
    tdName.textContent = entry.name;
    if (entry.isPlayer) {
      const tag = document.createElement('span');
      tag.className = 'you-tag';
      tag.textContent = 'YOU';
      tdName.appendChild(tag);
    }

    const tdScore = document.createElement('td');
    tdScore.textContent = entry.score.toLocaleString();

    const tdDist = document.createElement('td');
    tdDist.textContent = `${entry.distance}m`;

    const tdSec = document.createElement('td');
    tdSec.textContent = `S${String(entry.sector).padStart(2, '0')}`;

    tr.append(tdRank, tdName, tdScore, tdDist, tdSec);
    leaderboardBody.appendChild(tr);
  });
}

async function openLeaderboard() {
  if (engine.state === 'playing') {
    engine.pause();
  }
  boardOpen = true;
  leaderboardOverlay.classList.remove('hidden');
  renderLeaderboardTable();

  if (leaderboard.isOnline) {
    syncBoardModeHeader(true);
    await leaderboard.fetchGlobal();
    syncBoardModeHeader(false);
    renderLeaderboardTable();
  } else {
    syncBoardModeHeader(false);
  }
}

function closeLeaderboard() {
  boardOpen = false;
  leaderboardOverlay.classList.add('hidden');
}

async function handleRunFinished(summary) {
  const seq = ++autoSaveSeq;
  const callsign = getActiveCallsign();

  if (summary.mode === 'daily') {
    dailyRankMain.textContent = 'RANKING...';
    dailyRankSub.textContent = '';

    const res = await leaderboard.submitDailyResult({
      name: callsign,
      score: summary.score,
      distance: summary.distance,
      sector: summary.sector,
      modifierName: summary.modifierName,
    });

    if (seq !== autoSaveSeq) return;

    dailyRankMain.textContent = `RANK #${res.rank} / ${res.total}`;
    if (res.ahead === 0) {
      dailyRankSub.textContent = res.total === 1
        ? 'First score on today’s board'
        : `Ahead of all ${res.total - 1} other player${res.total - 1 === 1 ? '' : 's'} today`;
    } else {
      dailyRankSub.textContent = `${res.ahead} player${res.ahead === 1 ? '' : 's'} scored higher today`;
    }
    syncDailyInfoUI();
    return;
  }

  // Endless auto-save to global leaderboard
  if (summary.score <= 0) return;
  await leaderboard.autoSaveEndlessRun({
    name: callsign,
    score: summary.score,
    distance: summary.distance,
    sector: summary.sector,
  });

  if (seq !== autoSaveSeq) return;
  syncBoardModeHeader(false);
  renderLeaderboardTable();
}

/* ---------- Game Engine ---------- */

let lastComboShown = 1;

const engine = new GameEngine({
  renderer,
  audio,
  characterManager,
  onHudUpdate: (data) => {
    hudScore.textContent = formatScore(data.score);
    hudBest.textContent = formatScore(data.bestScore);
    hudSector.textContent = data.sectorLabel;
    hudBestBlock.classList.toggle('hidden', data.mode === 'daily');

    const pct = Math.round(data.dashEnergy);
    dashBarFill.style.width = `${pct}%`;
    const ready = pct >= 100 && !data.isDashing;
    dashBarFill.classList.toggle('charging', !ready);
    dashStatus.textContent = data.isDashing ? 'ACTIVE' : ready ? 'READY' : `${pct}%`;
    dashStatus.classList.toggle('dash-ready', ready || data.isDashing);

    if (data.combo > 1) {
      comboBadge.classList.remove('hidden');
      if (data.combo !== lastComboShown) {
        comboValue.textContent = `x${data.combo}`;
        comboBadge.style.animation = 'none';
        void comboBadge.offsetWidth;
        comboBadge.style.animation = '';
        lastComboShown = data.combo;
      }
      comboTimerFill.style.width = `${Math.round(data.comboRatio * 100)}%`;
    } else {
      comboBadge.classList.add('hidden');
      lastComboShown = 1;
    }
  },
  onStateChange: (newState, summary) => {
    menuOverlay.classList.toggle('hidden', newState !== 'menu');
    pauseOverlay.classList.toggle('hidden', newState !== 'paused');
    gameOverOverlay.classList.toggle('hidden', newState !== 'gameover');

    const showHud = newState === 'playing' || newState === 'paused';
    hud.classList.toggle('hidden', !showHud);
    btnPause.classList.toggle('hidden', newState !== 'playing');

    // No Restart button during Pause on Daily (1 attempt only!)
    btnPauseRestart.classList.toggle('hidden', summary.mode === 'daily');

    if (newState === 'menu') {
      menuCallsignInput.value = leaderboard.getPlayerName();
      syncMenuStats();
    }

    if (newState === 'gameover') {
      const isDaily = summary.mode === 'daily';
      newBestBanner.classList.toggle('hidden', isDaily || !summary.isNewBest);
      dailyResultBox.classList.toggle('hidden', !isDaily);
      statBestBox.classList.toggle('hidden', isDaily);

      gameOverModeLabel.textContent =
        isDaily && summary.modifierName
          ? `DAILY · ${summary.modifierName}`
          : 'ENDLESS';

      statScore.textContent = summary.score.toLocaleString();
      statBest.textContent = summary.bestScore.toLocaleString();
      statDistance.textContent = `${summary.distance}m`;
      statShards.textContent = String(summary.shards);
      statCombo.textContent = `x${summary.maxCombo}`;
      statSector.textContent = String(summary.sector).padStart(2, '0');

      // On Daily Game Over, replace PLAY AGAIN with PLAY ENDLESS (1 try/day!)
      btnRetry.textContent = isDaily ? 'PLAY ENDLESS' : 'PLAY AGAIN';

      syncMenuStats();
      handleRunFinished(summary);
    }
  },
});

syncMenuStats();
selectMode('endless');
window.setInterval(syncDailyInfoUI, 1000);

// Button bindings
btnStart.addEventListener('click', () => startSelectedMode());
btnMenuBoard.addEventListener('click', () => openLeaderboard());
btnLeaderboard.addEventListener('click', () => {
  if (boardOpen) closeLeaderboard();
  else openLeaderboard();
  btnLeaderboard.blur();
});
btnCloseBoard.addEventListener('click', () => closeLeaderboard());
btnGameOverBoard.addEventListener('click', () => openLeaderboard());

btnRefreshBoard.addEventListener('click', async () => {
  btnRefreshBoard.disabled = true;
  syncBoardModeHeader(true);
  await leaderboard.fetchGlobal();
  syncBoardModeHeader(false);
  renderLeaderboardTable();
  btnRefreshBoard.disabled = false;
});

btnPause.addEventListener('click', () => engine.pause());
btnResume.addEventListener('click', () => engine.resume());
btnPauseRestart.addEventListener('click', () => {
  if (engine.mode === 'daily') return;
  engine.startRun('endless');
});
btnPauseMenu.addEventListener('click', () => engine.returnToMenu());
btnRetry.addEventListener('click', () => {
  // Daily is 1 try/day, so Game Over primary button launches Endless
  engine.startRun('endless');
});
btnToMenu.addEventListener('click', () => engine.returnToMenu());

btnMusic.addEventListener('click', () => {
  audio.toggleMusic();
  syncAudioIcons();
  btnMusic.blur();
});

btnMute.addEventListener('click', () => {
  audio.toggleMute();
  syncAudioIcons();
  btnMute.blur();
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (isTypingInInput()) {
    if (e.code === 'Escape') {
      document.activeElement.blur();
    }
    return;
  }

  if (cameraOpen) {
    if (e.code === 'Escape') closeCameraModal();
    return;
  }

  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }

  if (e.code === 'KeyM') {
    audio.toggleMute();
    syncAudioIcons();
    return;
  }

  if (e.code === 'KeyB') {
    audio.toggleMusic();
    syncAudioIcons();
    return;
  }

  if (e.code === 'KeyL') {
    if (boardOpen) closeLeaderboard();
    else openLeaderboard();
    return;
  }

  if (boardOpen) {
    if (e.code === 'Escape') closeLeaderboard();
    return;
  }

  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (engine.state === 'playing') engine.pause();
    else if (engine.state === 'paused') engine.resume();
    return;
  }

  if (engine.state === 'menu') {
    if (e.code === 'Space' || e.code === 'Enter') {
      startSelectedMode();
    }
    return;
  }

  if (engine.state === 'gameover') {
    if (!e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR')) {
      engine.startRun('endless');
    }
    return;
  }

  if (engine.state !== 'playing' || e.repeat) return;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    engine.triggerJump();
  } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    engine.triggerSlam();
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyD' || e.code === 'ArrowRight') {
    engine.triggerDash();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    engine.releaseJump();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (engine.state === 'playing' && !boardOpen && !cameraOpen) {
    e.preventDefault();
    engine.triggerJump();
  }
});

canvas.addEventListener('pointerup', () => {
  if (engine.state === 'playing') {
    engine.releaseJump();
  }
});

touchJump.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  engine.triggerJump();
});
touchJump.addEventListener('pointerup', () => engine.releaseJump());

touchSlam.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  engine.triggerSlam();
});

touchDash.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  engine.triggerDash();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.state === 'playing') {
    engine.pause();
  }
});

window.addEventListener('resize', () => renderer.resize());

// Start game loop & prefetch Endless leaderboard
syncBoardModeHeader(false);
if (leaderboard.isOnline) {
  leaderboard.fetchGlobal().then(() => syncBoardModeHeader(false));
}
engine.startLoop();
