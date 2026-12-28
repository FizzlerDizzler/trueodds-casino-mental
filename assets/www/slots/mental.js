(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/rng.js'));
  } else {
    root.MentalSlot = factory(root.SlotRNG);
  }
})(typeof self !== 'undefined' ? self : this, function (SlotRNG) {
  'use strict';

  const REEL_HEIGHTS = [3, 2, 3, 2, 3];
  const MAX_WIN_CAP = 66666;

  const SYMBOLS = {
    EYE: { id: 'EYE', icon: '👁️', label: 'Eye', tier: 'low', color: '#94A3B8' },
    BRAIN: { id: 'BRAIN', icon: '🧠', label: 'Brain', tier: 'low', color: '#FDA4AF' },
    HEART: { id: 'HEART', icon: '🫀', label: 'Heart', tier: 'low', color: '#EF4444' },
    LUNGS: { id: 'LUNGS', icon: '🫁', label: 'Lungs', tier: 'low', color: '#FB7185' },
    HAND: { id: 'HAND', icon: '🦴', label: 'Skeleton Hand', tier: 'low', color: '#CBD5E1' },
    P5: { id: 'P5', icon: '🤕', label: 'Patient 5', tier: 'high', color: '#E2E8F0' },
    P4: { id: 'P4', icon: '😷', label: 'Patient 4', tier: 'high', color: '#FDE68A' },
    P3: { id: 'P3', icon: '😵', label: 'Patient 3', tier: 'high', color: '#FDBA74' },
    P2: { id: 'P2', icon: '🩸', label: 'Patient 2', tier: 'high', color: '#F87171' },
    P1: { id: 'P1', icon: '🤪', label: 'Patient 1', tier: 'high', color: '#DC2626' },
    DEAD: { id: 'DEAD', icon: '🪦', label: 'Dead Patient', tier: 'special', color: '#64748B' },
    WILD: { id: 'WILD', icon: '💀', label: 'Wild Skull', tier: 'wild', color: '#F59E0B' },
    SCORPION: { id: 'SCORPION', icon: '🦂', label: 'Scorpion', tier: 'scatter', color: '#FBBF24' },
    SPIDER: { id: 'SPIDER', icon: '🕷️', label: 'Spider', tier: 'scatter', color: '#C084FC' },
    XSPLIT: { id: 'XSPLIT', icon: '⚔️', label: 'xSplit', tier: 'special', color: '#EF4444' },
    XWAYS: { id: 'XWAYS', icon: '✖️', label: 'xWays', tier: 'special', color: '#38BDF8' },
  };

  const PATIENTS = ['P1', 'P2', 'P3', 'P4', 'P5'];
  const PAYING_SYMBOLS = ['EYE', 'BRAIN', 'HEART', 'LUNGS', 'HAND', 'P5', 'P4', 'P3', 'P2', 'P1'];

  // Paytable: payout per single way (multiples of base bet)
  const PAYTABLE = {
    EYE: { 3: 0.06, 4: 0.15, 5: 0.40 },
    BRAIN: { 3: 0.06, 4: 0.15, 5: 0.40 },
    HEART: { 3: 0.08, 4: 0.18, 5: 0.48 },
    LUNGS: { 3: 0.09, 4: 0.21, 5: 0.55 },
    HAND: { 3: 0.11, 4: 0.25, 5: 0.65 },
    P5: { 3: 0.14, 4: 0.32, 5: 0.85 },
    P4: { 3: 0.18, 4: 0.42, 5: 1.10 },
    P3: { 3: 0.22, 4: 0.52, 5: 1.35 },
    P2: { 3: 0.28, 4: 0.68, 5: 1.75 },
    P1: { 3: 0.40, 4: 0.95, 5: 2.50 },
  };

  const BASE_WEIGHTS = [
    { value: 'EYE', weight: 22.8 },
    { value: 'BRAIN', weight: 21.8 },
    { value: 'HEART', weight: 19.8 },
    { value: 'LUNGS', weight: 17.2 },
    { value: 'HAND', weight: 14.8 },
    { value: 'P5', weight: 6.8 },
    { value: 'P4', weight: 5.3 },
    { value: 'P3', weight: 3.9 },
    { value: 'P2', weight: 2.8 },
    { value: 'P1', weight: 1.8 },
    { value: 'DEAD', weight: 1.25 },
    { value: 'WILD', weight: 0.85 },
  ];

  const FS_WEIGHTS = [
    { value: 'EYE', weight: 21.0 },
    { value: 'BRAIN', weight: 20.0 },
    { value: 'HEART', weight: 18.0 },
    { value: 'LUNGS', weight: 15.8 },
    { value: 'HAND', weight: 13.8 },
    { value: 'P5', weight: 7.6 },
    { value: 'P4', weight: 6.0 },
    { value: 'P3', weight: 4.4 },
    { value: 'P2', weight: 3.2 },
    { value: 'P1', weight: 2.2 },
    { value: 'DEAD', weight: 1.90 },
    { value: 'WILD', weight: 1.35 },
  ];

  const FIRE_FRAME_COUNT_WEIGHTS = [
    { value: 1, weight: 22 },
    { value: 2, weight: 26 },
    { value: 3, weight: 22 },
    { value: 4, weight: 13 },
    { value: 5, weight: 8 },
    { value: 6, weight: 4.5 },
    { value: 7, weight: 2.2 },
    { value: 8, weight: 1.2 },
    { value: 9, weight: 0.6 },
    { value: 10, weight: 0.3 },
    { value: 11, weight: 0.12 },
    { value: 12, weight: 0.06 },
    { value: 13, weight: 0.02 },
  ];

  const DEAD_MULT_WEIGHTS = [
    { value: 5, weight: 42.0 },
    { value: 10, weight: 24.0 },
    { value: 15, weight: 13.0 },
    { value: 30, weight: 8.5 },
    { value: 50, weight: 5.5 },
    { value: 100, weight: 3.5 },
    { value: 300, weight: 1.8 },
    { value: 500, weight: 0.95 },
    { value: 1000, weight: 0.50 },
    { value: 9999, weight: 0.25 },
  ];

  const BASE_ENHANCER_WEIGHTS = [
    { value: 'PATIENT', weight: 62 },
    { value: 'XWAYS', weight: 16 },
    { value: 'DEAD', weight: 8 },
    { value: 'XSPLIT', weight: 7 },
    { value: 'WILD', weight: 7 },
  ];

  const FS_ENHANCER_WEIGHTS = [
    { value: 'PATIENT', weight: 50 },
    { value: 'XWAYS', weight: 20 },
    { value: 'DEAD', weight: 12 },
    { value: 'XSPLIT', weight: 9 },
    { value: 'WILD', weight: 9 },
  ];

  const BASE_SPIDER_WEIGHTS = [
    { value: 'PATIENT', weight: 60 },
    { value: 'XWAYS', weight: 17 },
    { value: 'DEAD', weight: 8 },
    { value: 'XSPLIT', weight: 8 },
    { value: 'WILD', weight: 7 },
  ];

  const FS_SPIDER_WEIGHTS = [
    { value: 'PATIENT', weight: 46 },
    { value: 'XWAYS', weight: 21 },
    { value: 'DEAD', weight: 13 },
    { value: 'XSPLIT', weight: 10 },
    { value: 'WILD', weight: 10 },
  ];

  const BONUS_MODES = {
    autopsy: {
      id: 'autopsy',
      name: 'Autopsy Free Spins',
      baseSpins: 8,
      ffSeed: 5,
      ffCap: 6,
      stickySpiders: 0,
      deadMultMode: 'none',
      buyCost: 80,
    },
    lobotomy: {
      id: 'lobotomy',
      name: 'Lobotomy Free Spins',
      baseSpins: 9,
      ffSeed: 5,
      ffCap: 7,
      stickySpiders: 1,
      deadMultMode: 'reset',
      buyCost: 200,
    },
    mental: {
      id: 'mental',
      name: 'Mental Free Spins',
      baseSpins: 10,
      ffSeed: 6,
      ffCap: 9,
      stickySpiders: 2,
      deadMultMode: 'persist',
      buyCost: 1000,
    },
    luckyDraw: {
      id: 'luckyDraw',
      name: 'Lucky Draw',
      buyCost: 220,
    },
  };

  function allCellKeys() {
    const keys = [];
    for (let r = 0; r < REEL_HEIGHTS.length; r++) {
      for (let row = 0; row < REEL_HEIGHTS[r]; row++) {
        keys.push(`${r}:${row}`);
      }
    }
    return keys;
  }

  function shuffleArray(arr, rng) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pickPatient(rng) {
    return PATIENTS[rng.nextInt(PATIENTS.length)];
  }

  function pickPayingSymbol(rng) {
    return PAYING_SYMBOLS[rng.nextInt(PAYING_SYMBOLS.length)];
  }

  function cloneGrid(grid) {
    return grid.map((col) => col.map((cell) => ({ ...cell })));
  }

  function createMentalSlot() {
    function createBonusState(modeId, extraSpins = 0, rng = SlotRNG.createSecureRng()) {
      const mode = BONUS_MODES[modeId] || BONUS_MODES.autopsy;
      const allKeys = shuffleArray(allCellKeys(), rng);
      const stickyFireFrames = allKeys.slice(0, mode.ffSeed);
      const stickySpiderCells = [];
      if (mode.stickySpiders >= 1) stickySpiderCells.push('1:0');
      if (mode.stickySpiders >= 2) stickySpiderCells.push('3:0');

      const patientMults = { P1: 0, P2: 0, P3: 0, P4: 0, P5: 0 };
      if (mode.id === 'lobotomy') {
        const seedPatient = ['P1', 'P2', 'P3'][rng.nextInt(3)];
        patientMults[seedPatient] = 5;
      } else if (mode.id === 'mental') {
        patientMults.P1 = 25;
        patientMults.P2 = 20;
        patientMults.P3 = 15;
        patientMults.P4 = 10;
      }

      return {
        mode: mode.id,
        spinsLeft: mode.baseSpins + extraSpins,
        totalSpinsAwarded: mode.baseSpins + extraSpins,
        stickyFireFrames,
        stickySpiderCells,
        patientMults,
        roundWinMult: 0,
      };
    }

    function spin(options = {}) {
      const baseBet = options.bet || 1;
      const rng = options.rng || SlotRNG.createSecureRng();
      const bonusState = options.bonusState || null;
      const isFreeSpin = !!bonusState;
      const buyMode = !isFreeSpin ? options.buyBonus || null : null;

      let wager = 0;
      if (!isFreeSpin) {
        if (buyMode && BONUS_MODES[buyMode]) {
          wager = baseBet * BONUS_MODES[buyMode].buyCost;
        } else {
          wager = baseBet;
        }
      }

      const events = [];
      const symWeights = isFreeSpin ? FS_WEIGHTS : BASE_WEIGHTS;
      const scorpionProb = isFreeSpin ? 0.045 : 0.059;
      const spiderProb = isFreeSpin ? 0.036 : 0.028;
      const xSplitProb = isFreeSpin ? 0.010 : 0.006;

      // 1. Sample 3-2-3-2-3 grid
      const grid = [];
      for (let r = 0; r < REEL_HEIGHTS.length; r++) {
        const col = [];
        let hasScorpionOnReel = false;
        let hasSpiderOnReel = false;
        for (let row = 0; row < REEL_HEIGHTS[r]; row++) {
          const key = `${r}:${row}`;
          let sym = SlotRNG.weightedPick(symWeights, rng);

          // Sticky spider overrides in Lobotomy / Mental
          if (isFreeSpin && bonusState.stickySpiderCells.includes(key)) {
            sym = 'SPIDER';
            hasSpiderOnReel = true;
          } else if ((r === 0 || r === 2 || r === 4) && !hasScorpionOnReel && rng.nextFloat() < scorpionProb) {
            sym = 'SCORPION';
            hasScorpionOnReel = true;
          } else if ((r === 1 || r === 3) && !hasSpiderOnReel && rng.nextFloat() < spiderProb) {
            sym = 'SPIDER';
            hasSpiderOnReel = true;
          } else if (r >= 1 && r <= 3 && rng.nextFloat() < xSplitProb) {
            sym = 'XSPLIT';
          }

          col.push({
            sym,
            size: 1,
            mult: 1,
            fireFrame: false,
            isEnhancer: false,
            fromStickySpider: isFreeSpin && bonusState.stickySpiderCells.includes(key),
          });
        }
        grid.push(col);
      }

      // If Bonus Buy, force the exact scatters for the chosen tier
      if (buyMode) {
        let targetMode = buyMode;
        if (buyMode === 'luckyDraw') {
          targetMode = SlotRNG.weightedPick(
            [
              { value: 'autopsy', weight: 50 },
              { value: 'lobotomy', weight: 40 },
              { value: 'mental', weight: 10 },
            ],
            rng
          );
        }
        // Clear any accidental scatters
        for (let r = 0; r < REEL_HEIGHTS.length; r++) {
          for (let row = 0; row < REEL_HEIGHTS[r]; row++) {
            if (grid[r][row].sym === 'SCORPION' || grid[r][row].sym === 'SPIDER') {
              grid[r][row].sym = SlotRNG.weightedPick(BASE_WEIGHTS, rng);
            }
          }
        }
        // Place 3 Scorpions on reels 0, 2, 4
        for (const r of [0, 2, 4]) {
          const row = rng.nextInt(REEL_HEIGHTS[r]);
          grid[r][row].sym = 'SCORPION';
        }
        if (targetMode === 'lobotomy') {
          const r = rng.nextInt(2) === 0 ? 1 : 3;
          const row = rng.nextInt(REEL_HEIGHTS[r]);
          grid[r][row].sym = 'SPIDER';
        } else if (targetMode === 'mental') {
          grid[1][rng.nextInt(REEL_HEIGHTS[1])].sym = 'SPIDER';
          grid[3][rng.nextInt(REEL_HEIGHTS[3])].sym = 'SPIDER';
        }
      }

      const initialGrid = cloneGrid(grid);

      // 2. Fire Frames
      let fireFramePositions = [];
      if (!isFreeSpin) {
        const ffCount = SlotRNG.weightedPick(FIRE_FRAME_COUNT_WEIGHTS, rng);
        const picked = shuffleArray(allCellKeys(), rng).slice(0, ffCount);
        fireFramePositions = picked;
      } else {
        const modeCfg = BONUS_MODES[bonusState.mode];
        if (bonusState.stickyFireFrames.length < modeCfg.ffCap && rng.nextFloat() < 0.55) {
          const remaining = allCellKeys().filter((k) => !bonusState.stickyFireFrames.includes(k));
          if (remaining.length > 0) {
            const addedKey = remaining[rng.nextInt(remaining.length)];
            bonusState.stickyFireFrames.push(addedKey);
          }
        }
        fireFramePositions = bonusState.stickyFireFrames.slice();
      }

      for (const key of fireFramePositions) {
        const [rStr, rowStr] = key.split(':');
        const r = Number(rStr);
        const row = Number(rowStr);
        const cell = grid[r][row];
        cell.fireFrame = true;
        cell.size = 2;
      }
      events.push({ type: 'fireFrames', positions: fireFramePositions.slice() });

      // 3. Count Scatters (pre-transform)
      let scorpionCount = 0;
      let scorpionsInFF = 0;
      let newSpiderCount = 0;
      for (let r = 0; r < REEL_HEIGHTS.length; r++) {
        for (let row = 0; row < REEL_HEIGHTS[r]; row++) {
          const cell = grid[r][row];
          if (cell.sym === 'SCORPION') {
            scorpionCount++;
            if (cell.fireFrame) scorpionsInFF++;
          } else if (cell.sym === 'SPIDER' && !cell.fromStickySpider) {
            newSpiderCount++;
          }
        }
      }

      let triggeredBonus = null;
      let upgradedBonus = null;
      if (!isFreeSpin && scorpionCount >= 3) {
        let modeId = 'autopsy';
        if (newSpiderCount >= 2) modeId = 'mental';
        else if (newSpiderCount === 1) modeId = 'lobotomy';
        triggeredBonus = {
          mode: modeId,
          extraSpins: scorpionsInFF,
          totalSpins: BONUS_MODES[modeId].baseSpins + scorpionsInFF,
        };
        events.push({ type: 'bonusTrigger', ...triggeredBonus });
      } else if (isFreeSpin && newSpiderCount > 0) {
        if (bonusState.mode === 'autopsy') {
          const nextMode = newSpiderCount >= 2 ? 'mental' : 'lobotomy';
          upgradedBonus = { from: 'autopsy', to: nextMode, addSpins: 1 };
          bonusState.mode = nextMode;
          bonusState.spinsLeft += 1;
          if (nextMode === 'lobotomy' && bonusState.stickySpiderCells.length < 1) {
            bonusState.stickySpiderCells.push('1:0');
          } else if (nextMode === 'mental') {
            if (!bonusState.stickySpiderCells.includes('1:0')) bonusState.stickySpiderCells.push('1:0');
            if (!bonusState.stickySpiderCells.includes('3:0')) bonusState.stickySpiderCells.push('3:0');
          }
          events.push({ type: 'bonusUpgrade', ...upgradedBonus });
        } else if (bonusState.mode === 'lobotomy') {
          upgradedBonus = { from: 'lobotomy', to: 'mental', addSpins: 1 };
          bonusState.mode = 'mental';
          bonusState.spinsLeft += 1;
          if (!bonusState.stickySpiderCells.includes('1:0')) bonusState.stickySpiderCells.push('1:0');
          if (!bonusState.stickySpiderCells.includes('3:0')) bonusState.stickySpiderCells.push('3:0');
          events.push({ type: 'bonusUpgrade', ...upgradedBonus });
        }
      }

      // Helper to resolve special reveal (Spider or Enhancer)
      function resolveReveal(revealType, targetCell) {
        if (revealType === 'PATIENT') {
          const p = pickPatient(rng);
          targetCell.sym = p;
          targetCell.size = targetCell.fireFrame ? 2 : 1;
          return { reveal: p, size: targetCell.size, mult: 1 };
        }
        if (revealType === 'XWAYS') {
          const p = pickPayingSymbol(rng);
          targetCell.sym = p;
          targetCell.xWays = true;
          targetCell.size = targetCell.fireFrame ? 6 : 3;
          return { reveal: p, xWays: true, size: targetCell.size, mult: 1 };
        }
        if (revealType === 'DEAD') {
          targetCell.sym = 'DEAD';
          targetCell.size = targetCell.fireFrame ? 2 : 1;
          targetCell.forcedDeadReveal = true;
          return { reveal: 'DEAD', size: targetCell.size, mult: 1 };
        }
        if (revealType === 'XSPLIT') {
          targetCell.sym = 'XSPLIT';
          return { reveal: 'XSPLIT', size: targetCell.size, mult: 1 };
        }
        targetCell.sym = 'WILD';
        targetCell.size = targetCell.fireFrame ? 2 : 1;
        return { reveal: 'WILD', size: targetCell.size, mult: 1 };
      }

      // 4. Mental Transform (Spiders on reels 1 & 3)
      const spiderWeights = isFreeSpin ? FS_SPIDER_WEIGHTS : BASE_SPIDER_WEIGHTS;
      const spiderTransforms = [];
      for (let r = 0; r < REEL_HEIGHTS.length; r++) {
        for (let row = 0; row < REEL_HEIGHTS[r]; row++) {
          const cell = grid[r][row];
          if (cell.sym === 'SPIDER') {
            const pick = SlotRNG.weightedPick(spiderWeights, rng);
            const info = resolveReveal(pick, cell);
            spiderTransforms.push({ reel: r, row, ...info });
          }
        }
      }
      if (spiderTransforms.length > 0) {
        events.push({ type: 'spiderTransform', transforms: spiderTransforms });
      }

      // 6 (part A). Enhancer Cells unlock check (we reveal enhancers before xSplit or after?
      // Blueprint diagram: 5. xSplit Resolution -> 6. Enhancer Cells -> 7. Dead Patient Reveal)
      // Let's follow the exact blueprint order: 5. xSplit Resolution -> 6. Enhancer Cells -> 7. Dead Patient Reveal!

      // 5. xSplit Resolution (Reels 1, 2, 3)
      const xSplitEvents = [];
      for (let r = 1; r <= 3; r++) {
        for (let row = 0; row < grid[r].length; row++) {
          const cell = grid[r][row];
          if (cell.sym === 'XSPLIT') {
            const splitTargets = [];
            const minTr = isFreeSpin && bonusState.mode === 'mental' ? 0 : Math.max(0, r - 1);
            const maxTr = isFreeSpin && bonusState.mode === 'mental' ? REEL_HEIGHTS.length - 1 : Math.min(REEL_HEIGHTS.length - 1, r + 1);
            for (let tr = minTr; tr <= maxTr; tr++) {
              const candidates = [];
              for (let trow = 0; trow < grid[tr].length; trow++) {
                const tc = grid[tr][trow];
                if (PAYTABLE[tc.sym] && !(tr === r && trow === row)) {
                  candidates.push({ reel: tr, row: trow, cell: tc });
                }
              }
              if (candidates.length > 0) {
                const chosen = candidates[rng.nextInt(candidates.length)];
                chosen.cell.size = Math.min(16, chosen.cell.size * 2);
                splitTargets.push({ reel: chosen.reel, row: chosen.row, newSize: chosen.cell.size });
              }
            }
            cell.sym = 'WILD';
            cell.size = cell.fireFrame ? 4 : 2;
            cell.wasXSplit = true;
            xSplitEvents.push({ source: { reel: r, row }, wildSize: cell.size, targets: splitTargets });
          }
        }
      }
      if (xSplitEvents.length > 0) {
        events.push({ type: 'xSplit', splits: xSplitEvents });
      }

      // 6. Enhancer Cells (Reel 2 unlocks at 4+ FF, Reel 4 unlocks at 6+ FF)
      const ffTotal = fireFramePositions.length;
      const enhancerWeights = isFreeSpin ? FS_ENHANCER_WEIGHTS : BASE_ENHANCER_WEIGHTS;
      const enhancerEvents = [];
      const enhancerReels = [];
      if (ffTotal >= 4) enhancerReels.push(1);
      if (ffTotal >= 6) enhancerReels.push(3);

      for (const er of enhancerReels) {
        const pick = SlotRNG.weightedPick(enhancerWeights, rng);
        const enhCell = {
          sym: 'EYE',
          size: 1,
          mult: 1,
          fireFrame: false,
          isEnhancer: true,
        };
        const info = resolveReveal(pick, enhCell);
        if (enhCell.sym === 'XSPLIT') {
          // Enhancer xSplit splits 1 paying symbol per reel x2 & turns into 2 Wilds
          const splitTargets = [];
          for (let tr = 0; tr < REEL_HEIGHTS.length; tr++) {
            const candidates = [];
            for (let trow = 0; trow < grid[tr].length; trow++) {
              const tc = grid[tr][trow];
              if (PAYTABLE[tc.sym]) {
                candidates.push({ reel: tr, row: trow, cell: tc });
              }
            }
            if (candidates.length > 0) {
              const chosen = candidates[rng.nextInt(candidates.length)];
              chosen.cell.size = Math.min(16, chosen.cell.size * 2);
              splitTargets.push({ reel: chosen.reel, row: chosen.row, newSize: chosen.cell.size });
            }
          }
          enhCell.sym = 'WILD';
          enhCell.size = 2;
          enhCell.wasXSplit = true;
          info.reveal = 'WILD';
          info.xSplitTargets = splitTargets;
        }
        grid[er].push(enhCell);
        enhancerEvents.push({ reel: er, row: grid[er].length - 1, ...info });
      }
      if (enhancerEvents.length > 0) {
        events.push({ type: 'enhancers', cells: enhancerEvents });
      }

      // 7. Dead Patient Reveal (2+ DEAD symbols reveal a Patient + 5x–9,999x mult)
      const deadCells = [];
      for (let r = 0; r < REEL_HEIGHTS.length; r++) {
        for (let row = 0; row < grid[r].length; row++) {
          if (grid[r][row].sym === 'DEAD') {
            deadCells.push({ reel: r, row, cell: grid[r][row] });
          }
        }
      }

      const deadReveals = [];
      if (deadCells.length >= 2) {
        for (const dc of deadCells) {
          const p = pickPatient(rng);
          const mult = SlotRNG.weightedPick(DEAD_MULT_WEIGHTS, rng);
          dc.cell.sym = p;
          dc.cell.mult = mult;
          dc.cell.wasDead = true;
          deadReveals.push({ reel: dc.reel, row: dc.row, patient: p, mult });
          if (isFreeSpin && (bonusState.mode === 'lobotomy' || bonusState.mode === 'mental')) {
            bonusState.patientMults[p] = (bonusState.patientMults[p] || 0) + mult;
          }
        }
        events.push({ type: 'deadPatient', reveals: deadReveals });
      }

      // 8. Ways Evaluation & Cap
      // For each candidate paying symbol on reel 0
      const wins = [];
      let totalWinMult = 0;
      const candidates = new Set();
      for (const c of grid[0]) {
        if (PAYTABLE[c.sym]) candidates.add(c.sym);
      }

      const consumedLobotomyPatients = new Set();

      for (const sym of candidates) {
        let consecutive = 0;
        let ways = 1;
        const positions = [];
        let deadMultSum = 0;

        for (let r = 0; r < grid.length; r++) {
          let reelWays = 0;
          const reelPos = [];
          for (let row = 0; row < grid[r].length; row++) {
            const c = grid[r][row];
            if (c.sym === sym || c.sym === 'WILD') {
              reelWays += c.size || 1;
              reelPos.push({ reel: r, row });
              if (c.sym === sym && c.mult > 1) {
                deadMultSum += c.mult;
              }
            }
          }
          if (reelWays === 0) break;
          consecutive++;
          ways *= reelWays;
          positions.push(...reelPos);
        }

        const basePay = PAYTABLE[sym]?.[consecutive];
        if (basePay > 0) {
          let appliedStickyMult = 0;
          if (
            isFreeSpin &&
            (bonusState.mode === 'lobotomy' || bonusState.mode === 'mental') &&
            PATIENTS.includes(sym) &&
            bonusState.patientMults[sym] > 0
          ) {
            appliedStickyMult = bonusState.patientMults[sym];
            if (bonusState.mode === 'lobotomy') {
              consumedLobotomyPatients.add(sym);
            }
          }
          const effectiveMult = Math.max(1, deadMultSum + appliedStickyMult);
          const payoutMult = basePay * ways * effectiveMult;
          totalWinMult += payoutMult;
          wins.push({
            symbol: sym,
            count: consecutive,
            ways,
            basePay,
            mult: effectiveMult,
            payout: payoutMult,
            positions,
          });
        }
      }

      // Reset consumed Lobotomy patient multipliers after win evaluation
      if (isFreeSpin && bonusState.mode === 'lobotomy') {
        for (const p of consumedLobotomyPatients) {
          bonusState.patientMults[p] = 0;
        }
      }

      let capped = false;
      let finalMult = totalWinMult;
      if (isFreeSpin) {
        const remainingCap = Math.max(0, MAX_WIN_CAP - bonusState.roundWinMult);
        if (finalMult > remainingCap) {
          finalMult = remainingCap;
          capped = true;
        }
        bonusState.roundWinMult += finalMult;
      } else if (finalMult > MAX_WIN_CAP) {
        finalMult = MAX_WIN_CAP;
        capped = true;
      }

      const payout = finalMult * baseBet;

      return {
        baseBet,
        wager,
        isFreeSpin,
        buyMode,
        initialGrid,
        finalGrid: cloneGrid(grid),
        fireFrameCount: ffTotal,
        enhancerReels,
        wins,
        multiplierWin: finalMult,
        payout,
        capped,
        triggeredBonus,
        upgradedBonus,
        events,
      };
    }

    return {
      SYMBOLS,
      PAYTABLE,
      PATIENTS,
      REEL_HEIGHTS,
      MAX_WIN_CAP,
      BONUS_MODES,
      createBonusState,
      spin,
    };
  }

  return {
    SYMBOLS,
    PAYTABLE,
    PATIENTS,
    REEL_HEIGHTS,
    MAX_WIN_CAP,
    BONUS_MODES,
    createMentalSlot,
  };
});
