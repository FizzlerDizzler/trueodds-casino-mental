(function () {
  'use strict';

  const E = window.CasinoEngine;
  const A = window.CasinoAudio;

  const STARTING_BANKROLL = 1000;
  const MIN_BET = 5;
  const STORAGE_KEY = 'trueodds_casino_state_v1';

  const SUIT_SYMBOL = {
    spades: '♠',
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
  };

  function defaultStats() {
    return {
      totalWagered: 0,
      totalReturned: 0,
      peakBankroll: STARTING_BANKROLL,
      refills: 0,
      currentStreak: 0,
      bestStreak: 0,
      bjHands: 0,
      bjWins: 0,
      bjBlackjacks: 0,
      bjPushes: 0,
      bjLosses: 0,
      bjSurrenders: 0,
      bjSideWagered: 0,
      bjSideReturned: 0,
      bjSideHits: 0,
      rlSpins: 0,
      rlWagered: 0,
      rlReturned: 0,
      rlLaPartageSaves: 0,
      sbSpins: 0,
      sbWagered: 0,
      sbReturned: 0,
      sbBonuses: 0,
      mtSpins: 0,
      mtWagered: 0,
      mtReturned: 0,
      mtBonuses: 0,
      mtBestWin: 0,
    };
  }

  let state = {
    bankroll: STARTING_BANKROLL,
    soundEnabled: true,
    showHint: false,
    laPartage: false,
    sbSpeed: 'normal', // 'normal' | 'quick' | 'turbo'
    mtSpeed: 'normal', // 'normal' | 'quick' | 'turbo'
    lastBjBet: 25,
    lastBjPP: 0,
    lastBj21p3: 0,
    lastRlBets: [],
    rlHistory: [],
    stats: defaultStats(),
  };

  function loadState() {
    try {
      let raw = '';
      if (window.AndroidBridge && typeof window.AndroidBridge.loadState === 'function') {
        raw = window.AndroidBridge.loadState();
      } else {
        raw = localStorage.getItem(STORAGE_KEY) || '';
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.bankroll === 'number' && !isNaN(parsed.bankroll)) {
          state.bankroll = parsed.bankroll;
        }
        state.soundEnabled = parsed.soundEnabled !== false;
        state.showHint = !!parsed.showHint;
        state.laPartage = !!parsed.laPartage;
        if (parsed.sbSpeed === 'normal' || parsed.sbSpeed === 'quick' || parsed.sbSpeed === 'turbo') {
          state.sbSpeed = parsed.sbSpeed;
        } else {
          state.sbSpeed = parsed.sbTurbo ? 'turbo' : 'normal';
        }
        if (parsed.mtSpeed === 'normal' || parsed.mtSpeed === 'quick' || parsed.mtSpeed === 'turbo') {
          state.mtSpeed = parsed.mtSpeed;
        }
        state.lastBjBet = Number(parsed.lastBjBet) || 25;
        state.lastBjPP = Number(parsed.lastBjPP) || 0;
        state.lastBj21p3 = Number(parsed.lastBj21p3) || 0;
        state.lastRlBets = Array.isArray(parsed.lastRlBets) ? parsed.lastRlBets : [];
        state.rlHistory = Array.isArray(parsed.rlHistory) ? parsed.rlHistory.slice(0, 12) : [];
        state.stats = Object.assign(defaultStats(), parsed.stats || {});
      }
    } catch (_) {
      // Ignore corrupt saved state
    }
    A.setEnabled(state.soundEnabled);
  }

  function saveState() {
    if (state.bankroll > state.stats.peakBankroll) {
      state.stats.peakBankroll = state.bankroll;
    }
    try {
      const raw = JSON.stringify(state);
      if (window.AndroidBridge && typeof window.AndroidBridge.saveState === 'function') {
        window.AndroidBridge.saveState(raw);
      } else {
        localStorage.setItem(STORAGE_KEY, raw);
      }
    } catch (_) {}
  }

  function fmtMoney(num) {
    const rounded = Math.round(num * 100) / 100;
    const isInt = Math.abs(rounded - Math.round(rounded)) < 0.001;
    const abs = Math.abs(rounded);
    const formatted = isInt
      ? Math.round(abs).toLocaleString('en-US')
      : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (rounded < 0 ? '-$' : '$') + formatted;
  }

  function fmtChipShort(val) {
    if (val >= 1000) {
      const k = val / 1000;
      return Number.isInteger(k) ? k + 'K' : k.toFixed(1) + 'K';
    }
    return String(val);
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function updateBankrollUI() {
    document.getElementById('bankroll-value').textContent = fmtMoney(state.bankroll);
  }

  function checkAutoRefill(isRoundActive) {
    if (isRoundActive) return;
    if (state.bankroll < MIN_BET) {
      state.bankroll = STARTING_BANKROLL;
      state.stats.refills += 1;
      saveState();
      updateBankrollUI();
      A.refill();
      showToast('Free $1,000 chip refill!');
    }
  }

  // =========================================================================
  // NAVIGATION & HEADER
  // =========================================================================
  let currentView = 'blackjack';
  function switchView(target) {
    currentView = target;
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.getElementById('view-' + target).classList.add('active');
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.target === target);
    });
    if (target === 'stats') {
      renderStats();
    } else if (target === 'roulette') {
      drawRouletteWheel(wheelAngle);
    }
  }

  window.__handleBack = function () {
    if (currentView !== 'blackjack') {
      switchView('blackjack');
      return true;
    }
    return false;
  };

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.target));
  });

  const soundBtn = document.getElementById('sound-toggle');
  function updateSoundIcon() {
    soundBtn.textContent = state.soundEnabled ? '🔊' : '🔇';
  }
  soundBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    A.setEnabled(state.soundEnabled);
    updateSoundIcon();
    saveState();
  });

  // =========================================================================
  // BLACKJACK CONTROLLER
  // =========================================================================
  let bj = {
    shoe: E.createShoe(E.NUM_DECKS),
    phase: 'betting', // 'betting' | 'insurance' | 'playing' | 'dealer' | 'done'
    selectedChip: 5,
    pendingBet: 0,
    pendingPP: 0,
    pending21p3: 0,
    dealerCards: [],
    dealerHoleHidden: true,
    playerHands: [], // [{ cards, bet, isSplit, isSplitAce, surrendered, outcome, profit }]
    activeHandIdx: 0,
    insuranceBet: 0,
    bannerText: '',
    bannerClass: '',
    sideBannerText: '',
  };

  function bjUpdateShoeMeta() {
    const decksLeft = (bj.shoe.length / 52).toFixed(1);
    document.getElementById('bj-shoe-info').textContent =
      `6-Deck • S17 • 3:2 • ${bj.shoe.length} left (${decksLeft}d)`;
  }

  function createCardEl(card, hidden = false, compact = false) {
    const el = document.createElement('div');
    if (hidden) {
      el.className = 'playing-card back' + (compact ? ' compact' : '');
      return el;
    }
    const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
    const sym = SUIT_SYMBOL[card.suit];
    el.className = 'playing-card ' + (isRed ? 'red' : 'black') + (compact ? ' compact' : '');
    el.innerHTML =
      `<div class="card-corner"><span class="card-rank">${card.rank}</span><span class="card-suit-sm">${sym}</span></div>` +
      `<div class="card-suit-center">${sym}</div>` +
      `<div class="card-corner bottom"><span class="card-rank">${card.rank}</span><span class="card-suit-sm">${sym}</span></div>`;
    return el;
  }

  function renderBlackjack() {
    bjUpdateShoeMeta();
    updateBankrollUI();

    const hintBtn = document.getElementById('bj-hint-toggle');
    hintBtn.textContent = state.showHint ? 'Hint: ON' : 'Hint: OFF';
    hintBtn.classList.toggle('on', state.showHint);

    // Dealer cards
    const dRow = document.getElementById('bj-dealer-cards');
    dRow.innerHTML = '';
    const dScore = document.getElementById('bj-dealer-score');
    const dBust = document.getElementById('bj-dealer-bust');
    dScore.className = 'score-badge';
    dBust.textContent = '';

    if (bj.dealerCards.length === 0) {
      dScore.textContent = '—';
    } else if (bj.dealerHoleHidden && bj.dealerCards.length >= 2) {
      dRow.appendChild(createCardEl(bj.dealerCards[0], false));
      dRow.appendChild(createCardEl(bj.dealerCards[1], true));
      const upVal = E.cardPoint(bj.dealerCards[0]);
      dScore.textContent = bj.dealerCards[0].rank === 'A' ? 'A' : String(upVal);
      if (bj.phase === 'playing' || bj.phase === 'insurance') {
        const bp = E.DEALER_BUST_PROB[upVal];
        if (bp !== undefined) {
          dBust.textContent = `Bust ~${bp}%`;
        }
      }
    } else {
      bj.dealerCards.forEach((c) => dRow.appendChild(createCardEl(c, false)));
      const dVal = E.handValue(bj.dealerCards);
      dScore.textContent = dVal.isBlackjack ? 'BJ' : String(dVal.total);
      if (dVal.isBust) dScore.classList.add('bust');
      else if (dVal.isBlackjack) dScore.classList.add('bj');
    }

    // Center banner
    const banner = document.getElementById('bj-banner');
    if (bj.bannerText) {
      banner.textContent = bj.bannerText;
      banner.className = 'result-banner ' + bj.bannerClass;
    } else {
      banner.className = 'result-banner hidden';
    }

    const sideBanner = document.getElementById('bj-side-banner');
    if (bj.sideBannerText) {
      sideBanner.textContent = bj.sideBannerText;
      sideBanner.classList.remove('hidden');
    } else {
      sideBanner.classList.add('hidden');
    }

    // Player hands
    const pContainer = document.getElementById('bj-player-hands');
    pContainer.innerHTML = '';
    if (bj.playerHands.length === 0) {
      const spot = document.createElement('div');
      spot.className = 'empty-spot';
      spot.textContent = bj.pendingBet > 0 ? fmtMoney(bj.pendingBet) : 'BET';
      pContainer.appendChild(spot);
    } else {
      const compact = bj.playerHands.length >= 3;
      bj.playerHands.forEach((hand, idx) => {
        const box = document.createElement('div');
        box.className =
          'player-hand-box' +
          (bj.phase === 'playing' && idx === bj.activeHandIdx ? ' active-hand' : '');

        const row = document.createElement('div');
        row.className = 'card-row';
        hand.cards.forEach((c) => row.appendChild(createCardEl(c, false, compact)));
        box.appendChild(row);

        const meta = document.createElement('div');
        meta.className = 'hand-meta';
        const val = E.handValue(hand.cards);
        const sb = document.createElement('span');
        sb.className = 'score-badge';
        if (val.isBust) sb.classList.add('bust');
        else if (val.isBlackjack && !hand.isSplit) sb.classList.add('bj');
        sb.textContent = val.isBlackjack && !hand.isSplit ? 'BJ' : (val.soft ? `S${val.total}` : String(val.total));
        meta.appendChild(sb);

        const bt = document.createElement('span');
        bt.className = 'hand-bet-tag';
        bt.textContent = fmtMoney(hand.bet);
        meta.appendChild(bt);

        if (hand.outcome) {
          const ot = document.createElement('span');
          ot.className = 'hand-outcome-tag ' + hand.outcome;
          ot.textContent = hand.outcome === 'blackjack' ? 'BJ 3:2' : hand.outcome;
          meta.appendChild(ot);
        }
        box.appendChild(meta);
        pContainer.appendChild(box);
      });
    }

    // Strategy hint pill
    const hintPill = document.getElementById('bj-hint-pill');
    if (state.showHint && bj.phase === 'playing' && bj.playerHands[bj.activeHandIdx]) {
      const h = bj.playerHands[bj.activeHandIdx];
      const canDbl = h.cards.length === 2 && state.bankroll >= h.bet;
      const canSpl =
        E.canSplitCards(h.cards) && bj.playerHands.length < 4 && state.bankroll >= h.bet;
      const canSur = h.cards.length === 2 && !h.isSplit;
      const rec = E.getBasicStrategyHint(h.cards, bj.dealerCards[0], {
        canDouble: canDbl,
        canSplit: canSpl,
        canSurrender: canSur,
        isSplitHand: h.isSplit,
      });
      if (rec) {
        hintPill.textContent = `Basic Strategy: ${rec.label} (${rec.reason})`;
        hintPill.classList.remove('hidden');
      } else {
        hintPill.classList.add('hidden');
      }
    } else {
      hintPill.classList.add('hidden');
    }

    // Insurance / Even Money bar
    const insBar = document.getElementById('bj-insurance-bar');
    if (bj.phase === 'insurance') {
      const pIsBJ = bj.playerHands[0] && E.handValue(bj.playerHands[0].cards).isBlackjack;
      const insCost = Math.floor((bj.playerHands[0].bet / 2) * 100) / 100;
      const insTitle = document.getElementById('bj-ins-title');
      const insYes = document.getElementById('bj-ins-yes');
      if (pIsBJ) {
        insTitle.textContent = 'Even Money?';
        document.getElementById('bj-ins-detail').textContent =
          `Take guaranteed 1:1 (${fmtMoney(bj.playerHands[0].bet)}) • Same math as Insurance`;
        insYes.textContent = 'Take 1:1';
        insYes.disabled = false;
      } else {
        insTitle.textContent = 'Insurance?';
        document.getElementById('bj-ins-detail').textContent =
          `Cost ${fmtMoney(insCost)} • Pays 2:1 (6-deck ~7.4% edge)`;
        insYes.textContent = 'Buy';
        insYes.disabled = state.bankroll < insCost;
      }
      insBar.classList.remove('hidden');
    } else {
      insBar.classList.add('hidden');
    }

    // Control docks
    const betDock = document.getElementById('bj-bet-controls');
    const playDock = document.getElementById('bj-play-controls');
    if (bj.phase === 'betting' || bj.phase === 'done') {
      betDock.classList.remove('hidden');
      playDock.classList.add('hidden');
      document.getElementById('bj-bet-amount').textContent = fmtMoney(bj.pendingBet);
      document.getElementById('bj-pp-val').textContent = fmtMoney(bj.pendingPP);
      document.getElementById('bj-21p3-val').textContent = fmtMoney(bj.pending21p3);
      document.getElementById('bj-pp-btn').classList.toggle('active', bj.pendingPP > 0);
      document.getElementById('bj-21p3-btn').classList.toggle('active', bj.pending21p3 > 0);
      const totalPending = bj.pendingBet + bj.pendingPP + bj.pending21p3;
      document.getElementById('bj-deal-btn').disabled =
        bj.pendingBet < MIN_BET || totalPending > state.bankroll;
      const rebetCost = state.lastBjBet + state.lastBjPP + state.lastBj21p3;
      document.getElementById('bj-rebet').disabled =
        state.lastBjBet < MIN_BET || state.bankroll < rebetCost || totalPending > 0;
    } else {
      betDock.classList.add('hidden');
      playDock.classList.remove('hidden');
      const h = bj.playerHands[bj.activeHandIdx];
      const playing = bj.phase === 'playing' && !!h;
      document.getElementById('bj-hit-btn').disabled = !playing;
      document.getElementById('bj-stand-btn').disabled = !playing;
      document.getElementById('bj-double-btn').disabled =
        !playing || h.cards.length !== 2 || state.bankroll < h.bet;
      document.getElementById('bj-split-btn').disabled =
        !playing || !E.canSplitCards(h.cards) || bj.playerHands.length >= 4 || state.bankroll < h.bet;
      document.getElementById('bj-surrender-btn').disabled =
        !playing || h.cards.length !== 2 || h.isSplit;
    }
  }

  function bjCheckReshuffle() {
    if (bj.shoe.length <= E.CUT_CARD_REMAINING) {
      bj.shoe = E.createShoe(E.NUM_DECKS);
      showToast('Cut card reached — shoe reshuffled');
    }
  }

  function bjStartDeal() {
    const totalPending = bj.pendingBet + bj.pendingPP + bj.pending21p3;
    if (bj.pendingBet < MIN_BET || totalPending > state.bankroll) return;
    bjCheckReshuffle();

    const bet = bj.pendingBet;
    const ppBet = bj.pendingPP;
    const p3Bet = bj.pending21p3;
    state.lastBjBet = bet;
    state.lastBjPP = ppBet;
    state.lastBj21p3 = p3Bet;
    state.bankroll -= totalPending;
    bj.pendingBet = 0;
    bj.pendingPP = 0;
    bj.pending21p3 = 0;
    bj.insuranceBet = 0;
    bj.bannerText = '';
    bj.bannerClass = '';
    bj.sideBannerText = '';
    bj.dealerHoleHidden = true;

    const pCards = [bj.shoe.pop(), bj.shoe.pop()];
    bj.dealerCards = [bj.shoe.pop(), bj.shoe.pop()];
    bj.playerHands = [
      { cards: pCards, bet, isSplit: false, isSplitAce: false, surrendered: false, outcome: null, profit: 0 },
    ];
    bj.activeHandIdx = 0;
    A.card();

    const dUp = bj.dealerCards[0];

    // Evaluate optional side bets immediately on deal (like real tables)
    const sideMsgs = [];
    if (ppBet > 0) {
      const ppRes = E.evaluatePerfectPairs(pCards, ppBet);
      state.stats.totalWagered += ppBet;
      state.stats.bjSideWagered += ppBet;
      if (ppRes.won) {
        state.bankroll += ppRes.returned;
        state.stats.totalReturned += ppRes.returned;
        state.stats.bjSideReturned += ppRes.returned;
        state.stats.bjSideHits += 1;
        sideMsgs.push(`${ppRes.label} ${ppRes.mult}:1 (+${fmtMoney(ppRes.profit)})`);
      }
    }
    if (p3Bet > 0) {
      const p3Res = E.evaluate21Plus3(pCards, dUp, p3Bet);
      state.stats.totalWagered += p3Bet;
      state.stats.bjSideWagered += p3Bet;
      if (p3Res.won) {
        state.bankroll += p3Res.returned;
        state.stats.totalReturned += p3Res.returned;
        state.stats.bjSideReturned += p3Res.returned;
        state.stats.bjSideHits += 1;
        sideMsgs.push(`21+3 ${p3Res.label} ${p3Res.mult}:1 (+${fmtMoney(p3Res.profit)})`);
      }
    }
    if (sideMsgs.length > 0) {
      bj.sideBannerText = sideMsgs.join(' • ');
      A.sideBetWin();
    }

    const pVal = E.handValue(pCards);

    // If dealer shows Ace, offer Insurance / Even Money before peeking
    if (dUp.rank === 'A') {
      bj.phase = 'insurance';
      renderBlackjack();
      return;
    }

    // Dealer peeks on 10-value up-card
    if (E.cardPoint(dUp) === 10 && E.handValue(bj.dealerCards).isBlackjack) {
      bj.dealerHoleHidden = false;
      bjSettleAll();
      return;
    }

    if (pVal.isBlackjack) {
      bj.dealerHoleHidden = false;
      bjSettleAll();
      return;
    }

    bj.phase = 'playing';
    renderBlackjack();
  }

  function bjResolveInsurance(buy) {
    if (bj.phase !== 'insurance') return;
    const pHand = bj.playerHands[0];
    const pIsBJ = E.handValue(pHand.cards).isBlackjack;

    // Even Money: player has natural BJ vs dealer Ace and accepts guaranteed 1:1
    if (buy && pIsBJ) {
      bj.dealerHoleHidden = false;
      const ret = pHand.bet * 2;
      state.bankroll += ret;
      state.stats.bjHands += 1;
      state.stats.bjWins += 1;
      state.stats.bjBlackjacks += 1;
      state.stats.totalWagered += pHand.bet;
      state.stats.totalReturned += ret;
      state.stats.currentStreak += 1;
      if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
      }
      pHand.outcome = 'win';
      pHand.profit = pHand.bet;
      bj.bannerText = `EVEN MONEY +${fmtMoney(pHand.bet)}`;
      bj.bannerClass = 'win';
      bj.phase = 'done';
      A.win();
      saveState();
      renderBlackjack();
      checkAutoRefill(false);
      return;
    }

    if (buy) {
      const cost = Math.floor((pHand.bet / 2) * 100) / 100;
      if (state.bankroll >= cost) {
        state.bankroll -= cost;
        bj.insuranceBet = cost;
        state.stats.totalWagered += cost;
        A.chip();
      }
    }

    const dVal = E.handValue(bj.dealerCards);
    if (dVal.isBlackjack) {
      bj.dealerHoleHidden = false;
      let insNote = '';
      if (bj.insuranceBet > 0) {
        const insReturn = bj.insuranceBet * 3;
        state.bankroll += insReturn;
        state.stats.totalReturned += insReturn;
        insNote = ` (Ins. +${fmtMoney(bj.insuranceBet * 2)})`;
      }
      bjSettleAll(insNote);
      return;
    }

    if (bj.insuranceBet > 0) {
      showToast('No dealer Blackjack — insurance lost');
    }

    if (pIsBJ) {
      bj.dealerHoleHidden = false;
      bjSettleAll();
      return;
    }

    bj.phase = 'playing';
    renderBlackjack();
  }

  function bjAdvanceHand() {
    bj.activeHandIdx++;
    while (bj.activeHandIdx < bj.playerHands.length) {
      const h = bj.playerHands[bj.activeHandIdx];
      if (h.isSplitAce || E.handValue(h.cards).total >= 21 || h.surrendered) {
        bj.activeHandIdx++;
      } else {
        break;
      }
    }

    if (bj.activeHandIdx >= bj.playerHands.length) {
      bjDealerTurn();
    } else {
      renderBlackjack();
    }
  }

  function bjHit() {
    if (bj.phase !== 'playing') return;
    const h = bj.playerHands[bj.activeHandIdx];
    h.cards.push(bj.shoe.pop());
    A.card();
    const val = E.handValue(h.cards);
    if (val.isBust || val.total === 21) {
      if (val.isBust) A.bust();
      bjAdvanceHand();
    } else {
      renderBlackjack();
    }
  }

  function bjStand() {
    if (bj.phase !== 'playing') return;
    bjAdvanceHand();
  }

  function bjDouble() {
    if (bj.phase !== 'playing') return;
    const h = bj.playerHands[bj.activeHandIdx];
    if (h.cards.length !== 2 || state.bankroll < h.bet) return;
    state.bankroll -= h.bet;
    h.bet *= 2;
    h.cards.push(bj.shoe.pop());
    A.chip();
    A.card();
    if (E.handValue(h.cards).isBust) {
      A.bust();
    }
    bjAdvanceHand();
  }

  function bjSplit() {
    if (bj.phase !== 'playing') return;
    const h = bj.playerHands[bj.activeHandIdx];
    if (!E.canSplitCards(h.cards) || bj.playerHands.length >= 4 || state.bankroll < h.bet) return;

    state.bankroll -= h.bet;
    A.chip();
    const isAce = h.cards[0].rank === 'A';
    const secondCard = h.cards.pop();
    h.isSplit = true;
    h.isSplitAce = isAce;
    h.cards.push(bj.shoe.pop());

    const newHand = {
      cards: [secondCard, bj.shoe.pop()],
      bet: h.bet,
      isSplit: true,
      isSplitAce: isAce,
      surrendered: false,
      outcome: null,
      profit: 0,
    };
    bj.playerHands.splice(bj.activeHandIdx + 1, 0, newHand);
    A.card();

    if (isAce) {
      // Split Aces receive one card each and automatically stand
      bjAdvanceHand();
    } else {
      renderBlackjack();
    }
  }

  function bjSurrender() {
    if (bj.phase !== 'playing') return;
    const h = bj.playerHands[bj.activeHandIdx];
    if (h.cards.length !== 2 || h.isSplit) return;
    h.surrendered = true;
    bjAdvanceHand();
  }

  async function bjDealerTurn() {
    bj.phase = 'dealer';
    bj.dealerHoleHidden = false;
    A.card();
    renderBlackjack();

    const anyLive = bj.playerHands.some(
      (h) => !h.surrendered && !E.handValue(h.cards).isBust
    );
    if (anyLive) {
      await sbSleep(280);
      while (E.handValue(bj.dealerCards).total < 17) {
        bj.dealerCards.push(bj.shoe.pop());
        A.card();
        renderBlackjack();
        await sbSleep(300);
      }
    }
    bjSettleAll();
  }

  function bjSettleAll(extraNote = '') {
    const dVal = E.handValue(bj.dealerCards);
    let totalWagered = 0;
    let totalReturned = 0;
    let anyBJ = false;

    bj.playerHands.forEach((h) => {
      totalWagered += h.bet;
      const res = E.settleBlackjackHand(h, dVal);
      h.outcome = res.outcome;
      h.profit = res.profit;
      totalReturned += res.returned;
      state.bankroll += res.returned;

      state.stats.bjHands += 1;
      state.stats.totalWagered += h.bet;
      state.stats.totalReturned += res.returned;

      if (res.outcome === 'blackjack') {
        anyBJ = true;
        state.stats.bjBlackjacks += 1;
        state.stats.bjWins += 1;
        state.stats.currentStreak += 1;
      } else if (res.outcome === 'win') {
        state.stats.bjWins += 1;
        state.stats.currentStreak += 1;
      } else if (res.outcome === 'push') {
        state.stats.bjPushes += 1;
      } else if (res.outcome === 'surrender') {
        state.stats.bjSurrenders += 1;
        state.stats.currentStreak = 0;
      } else {
        state.stats.bjLosses += 1;
        state.stats.currentStreak = 0;
      }

      if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
      }
    });

    const net = totalReturned - totalWagered;
    if (anyBJ && net > 0) {
      bj.bannerText = `BLACKJACK! +${fmtMoney(net)}${extraNote}`;
      bj.bannerClass = 'win';
      A.blackjack();
    } else if (net > 0) {
      bj.bannerText = `WIN +${fmtMoney(net)}${extraNote}`;
      bj.bannerClass = 'win';
      A.win();
    } else if (net === 0) {
      bj.bannerText = `PUSH${extraNote}`;
      bj.bannerClass = 'push';
      A.push();
    } else {
      const label = bj.playerHands.every((h) => h.surrendered)
        ? 'SURRENDER'
        : bj.playerHands.every((h) => h.outcome === 'bust')
          ? 'BUST'
          : 'DEALER WINS';
      bj.bannerText = `${label} ${fmtMoney(net)}${extraNote}`;
      bj.bannerClass = 'lose';
      A.bust();
    }

    bj.phase = 'done';
    saveState();
    renderBlackjack();
    checkAutoRefill(false);
  }

  // Blackjack listeners
  document.getElementById('bj-hint-toggle').addEventListener('click', () => {
    state.showHint = !state.showHint;
    saveState();
    renderBlackjack();
  });

  function bjResetIfDone() {
    if (bj.phase === 'done') {
      bj.phase = 'betting';
      bj.dealerCards = [];
      bj.playerHands = [];
      bj.bannerText = '';
      bj.sideBannerText = '';
    }
  }

  document.querySelectorAll('#bj-chip-rack .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (bj.phase !== 'betting' && bj.phase !== 'done') return;
      bjResetIfDone();
      const val = Number(chip.dataset.val);
      bj.selectedChip = val;
      document.querySelectorAll('#bj-chip-rack .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      if (bj.pendingBet + bj.pendingPP + bj.pending21p3 + val > state.bankroll) {
        showToast('Not enough chips for that chip value');
        return;
      }
      bj.pendingBet += val;
      A.chip();
      renderBlackjack();
    });
  });

  document.getElementById('bj-pp-btn').addEventListener('click', () => {
    if (bj.phase !== 'betting' && bj.phase !== 'done') return;
    bjResetIfDone();
    const val = bj.selectedChip || MIN_BET;
    if (bj.pendingBet + bj.pendingPP + bj.pending21p3 + val > state.bankroll) {
      showToast('Not enough chips for side bet');
      return;
    }
    bj.pendingPP += val;
    A.chip();
    renderBlackjack();
  });

  document.getElementById('bj-21p3-btn').addEventListener('click', () => {
    if (bj.phase !== 'betting' && bj.phase !== 'done') return;
    bjResetIfDone();
    const val = bj.selectedChip || MIN_BET;
    if (bj.pendingBet + bj.pendingPP + bj.pending21p3 + val > state.bankroll) {
      showToast('Not enough chips for side bet');
      return;
    }
    bj.pending21p3 += val;
    A.chip();
    renderBlackjack();
  });

  document.getElementById('bj-clear-bet').addEventListener('click', () => {
    if (bj.phase !== 'betting' && bj.phase !== 'done') return;
    bj.pendingBet = 0;
    bj.pendingPP = 0;
    bj.pending21p3 = 0;
    bj.sideBannerText = '';
    renderBlackjack();
  });

  document.getElementById('bj-rebet').addEventListener('click', () => {
    if (bj.phase !== 'betting' && bj.phase !== 'done') return;
    const needed = state.lastBjBet + state.lastBjPP + state.lastBj21p3;
    if (state.lastBjBet < MIN_BET || state.bankroll < needed) return;
    bj.phase = 'betting';
    bj.dealerCards = [];
    bj.playerHands = [];
    bj.bannerText = '';
    bj.sideBannerText = '';
    bj.pendingBet = state.lastBjBet;
    bj.pendingPP = state.lastBjPP;
    bj.pending21p3 = state.lastBj21p3;
    A.chip();
    renderBlackjack();
  });

  document.getElementById('bj-deal-btn').addEventListener('click', bjStartDeal);
  document.getElementById('bj-hit-btn').addEventListener('click', bjHit);
  document.getElementById('bj-stand-btn').addEventListener('click', bjStand);
  document.getElementById('bj-double-btn').addEventListener('click', bjDouble);
  document.getElementById('bj-split-btn').addEventListener('click', bjSplit);
  document.getElementById('bj-surrender-btn').addEventListener('click', bjSurrender);
  document.getElementById('bj-ins-yes').addEventListener('click', () => bjResolveInsurance(true));
  document.getElementById('bj-ins-no').addEventListener('click', () => bjResolveInsurance(false));

  // =========================================================================
  // EUROPEAN ROULETTE CONTROLLER
  // =========================================================================
  let rl = {
    selectedChip: 5,
    bets: [], // [{ type, value, amount }]
    spinning: false,
    lastResult: null,
  };

  let wheelAngle = 0;
  let ballAngle = -Math.PI / 2;
  let ballRadiusRatio = 0.86;
  const wheelCanvas = document.getElementById('rl-wheel');
  const wheelCtx = wheelCanvas.getContext('2d');

  function buildRouletteBoard() {
    const grid = document.getElementById('rl-numbers-grid');
    grid.innerHTML = '';
    for (let n = 1; n <= 36; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const color = E.rouletteColor(n);
      btn.className = 'rl-cell ' + (color === 'red' ? 'rl-red-bg' : 'rl-black-bg');
      btn.dataset.type = 'straight';
      btn.dataset.val = String(n);
      btn.innerHTML = `<span>${n}</span>`;
      grid.appendChild(btn);
    }

    document.querySelectorAll('#rl-board .rl-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (rl.spinning) return;
        const type = cell.dataset.type;
        const rawVal = cell.dataset.val;
        const value = type === 'straight' || type === 'dozen' || type === 'column' ? Number(rawVal) : rawVal;
        rlPlaceBet(type, value);
      });
    });
  }

  function rlTotalBet() {
    return rl.bets.reduce((sum, b) => sum + b.amount, 0);
  }

  function rlPlaceBet(type, value) {
    if (rl.selectedChip > state.bankroll) {
      showToast('Not enough chips remaining');
      return;
    }
    state.bankroll -= rl.selectedChip;
    rl.bets.push({ type, value, amount: rl.selectedChip });
    A.chip();
    renderRoulette();
  }

  function rlUndo() {
    if (rl.spinning || rl.bets.length === 0) return;
    const last = rl.bets.pop();
    state.bankroll += last.amount;
    renderRoulette();
  }

  function rlClear() {
    if (rl.spinning || rl.bets.length === 0) return;
    state.bankroll += rlTotalBet();
    rl.bets = [];
    renderRoulette();
  }

  function rlRebet() {
    if (rl.spinning || state.lastRlBets.length === 0) return;
    const needed = state.lastRlBets.reduce((s, b) => s + b.amount, 0);
    if (needed > state.bankroll) {
      showToast('Not enough chips to rebet');
      return;
    }
    state.bankroll -= needed;
    rl.bets = state.lastRlBets.map((b) => ({ ...b }));
    A.chip();
    renderRoulette();
  }

  function drawRouletteWheel(angle) {
    const w = wheelCanvas.width;
    const h = wheelCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const outerR = w / 2 - 4;
    const slotR = outerR - 12;
    const innerR = outerR - 50;
    const slice = (Math.PI * 2) / 37;

    wheelCtx.clearRect(0, 0, w, h);

    // Outer mahogany/gold rim
    wheelCtx.beginPath();
    wheelCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
    wheelCtx.fillStyle = '#2B1B10';
    wheelCtx.fill();
    wheelCtx.lineWidth = 3;
    wheelCtx.strokeStyle = '#D4AF37';
    wheelCtx.stroke();

    // Pockets
    for (let i = 0; i < 37; i++) {
      const num = E.ROULETTE_WHEEL[i];
      const start = angle + i * slice - slice / 2 - Math.PI / 2;
      const end = start + slice;

      wheelCtx.beginPath();
      wheelCtx.moveTo(cx, cy);
      wheelCtx.arc(cx, cy, slotR, start, end);
      wheelCtx.closePath();

      const col = E.rouletteColor(num);
      wheelCtx.fillStyle = col === 'green' ? '#15803D' : col === 'red' ? '#B91C1C' : '#16191D';
      wheelCtx.fill();
      wheelCtx.lineWidth = 1;
      wheelCtx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
      wheelCtx.stroke();

      // Number label
      const mid = start + slice / 2;
      wheelCtx.save();
      wheelCtx.translate(cx + Math.cos(mid) * (slotR - 16), cy + Math.sin(mid) * (slotR - 16));
      wheelCtx.rotate(mid + Math.PI / 2);
      wheelCtx.fillStyle = '#FFFFFF';
      wheelCtx.font = 'bold 9.5px sans-serif';
      wheelCtx.textAlign = 'center';
      wheelCtx.textBaseline = 'middle';
      wheelCtx.fillText(String(num), 0, 0);
      wheelCtx.restore();
    }

    // Inner brass hub
    wheelCtx.beginPath();
    wheelCtx.arc(cx, cy, innerR, 0, Math.PI * 2);
    wheelCtx.fillStyle = '#0D261B';
    wheelCtx.fill();
    wheelCtx.lineWidth = 2;
    wheelCtx.strokeStyle = '#D4AF37';
    wheelCtx.stroke();

    // Spinning ball
    const bx = cx + Math.cos(ballAngle) * (slotR * ballRadiusRatio);
    const by = cy + Math.sin(ballAngle) * (slotR * ballRadiusRatio);
    wheelCtx.beginPath();
    wheelCtx.arc(bx, by, 5.5, 0, Math.PI * 2);
    wheelCtx.fillStyle = '#FAF9F6';
    wheelCtx.fill();
    wheelCtx.strokeStyle = 'rgba(0,0,0,0.45)';
    wheelCtx.lineWidth = 1;
    wheelCtx.stroke();
  }

  function rlSpin() {
    if (rl.spinning || rl.bets.length === 0) return;
    rl.spinning = true;
    state.lastRlBets = rl.bets.map((b) => ({ ...b }));
    document.getElementById('rl-status').textContent = 'Spinning...';
    renderRoulette();

    // Determine fair CSPRNG result FIRST — animation deterministically lands on it
    const result = E.spinRoulette();
    const targetIdx = E.ROULETTE_WHEEL.indexOf(result);
    const slice = (Math.PI * 2) / 37;

    // Align target pocket under top pointer (-PI/2)
    const startWheelAngle = wheelAngle;
    const baseTargetAngle = -targetIdx * slice;
    const spins = 5;
    let delta = (baseTargetAngle - startWheelAngle) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;
    const endWheelAngle = startWheelAngle + spins * Math.PI * 2 + delta;

    const duration = 2700;
    const startTime = performance.now();
    let lastTickBucket = -1;

    function frame(now) {
      const t = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      wheelAngle = startWheelAngle + (endWheelAngle - startWheelAngle) * ease;

      // Ball travels opposite direction, drops into pocket ring with a realistic fret bounce
      ballAngle = -Math.PI / 2 - (1 - ease) * Math.PI * 10;
      if (t < 0.68) {
        ballRadiusRatio = 0.91;
      } else if (t < 0.93) {
        const dropT = (t - 0.68) / 0.25;
        const bounce = Math.abs(Math.sin(dropT * Math.PI * 2.5)) * (1 - dropT) * 0.08;
        ballRadiusRatio = 0.91 - dropT * 0.21 + bounce;
      } else {
        ballRadiusRatio = 0.7;
      }

      const tickBucket = Math.floor((wheelAngle / slice) % 37);
      if (tickBucket !== lastTickBucket && t < 0.94) {
        lastTickBucket = tickBucket;
        A.tick();
      }

      drawRouletteWheel(wheelAngle);

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        ballAngle = -Math.PI / 2;
        ballRadiusRatio = 0.7;
        drawRouletteWheel(wheelAngle);
        A.ballDrop();
        rlFinishSpin(result);
      }
    }

    requestAnimationFrame(frame);
  }

  function rlFinishSpin(result) {
    const settlement = E.settleRouletteBets(rl.bets, result, state.laPartage);
    state.bankroll += settlement.totalReturned;
    state.stats.totalWagered += settlement.totalWagered;
    state.stats.totalReturned += settlement.totalReturned;
    state.stats.rlSpins += 1;
    state.stats.rlWagered += settlement.totalWagered;
    state.stats.rlReturned += settlement.totalReturned;
    state.stats.rlLaPartageSaves += settlement.laPartageCount;

    if (settlement.netProfit > 0) {
      state.stats.currentStreak += 1;
      if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
      }
      A.win();
      document.getElementById('rl-status').textContent =
        `${result} ${settlement.color.toUpperCase()} — WIN +${fmtMoney(settlement.netProfit)}`;
    } else if (settlement.netProfit === 0) {
      A.push();
      document.getElementById('rl-status').textContent =
        `${result} ${settlement.color.toUpperCase()} — EVEN`;
    } else {
      state.stats.currentStreak = 0;
      const lpNote = settlement.laPartageCount > 0 ? ' (La Partage ½ back)' : '';
      document.getElementById('rl-status').textContent =
        `${result} ${settlement.color.toUpperCase()} — ${fmtMoney(settlement.netProfit)}${lpNote}`;
    }

    state.rlHistory.unshift({ num: result, color: settlement.color });
    if (state.rlHistory.length > 12) state.rlHistory.pop();

    rl.lastResult = { num: result, color: settlement.color };
    rl.bets = [];
    rl.spinning = false;
    saveState();
    renderRoulette();

    // Flash winning cell on the board
    const winCell = document.querySelector(`#rl-board .rl-cell[data-type="straight"][data-val="${result}"]`);
    if (winCell) {
      winCell.classList.add('win-flash');
      setTimeout(() => winCell.classList.remove('win-flash'), 1600);
    }

    checkAutoRefill(false);
  }

  function renderRoulette() {
    updateBankrollUI();

    const lpToggle = document.getElementById('rl-lapartage-toggle');
    lpToggle.textContent = state.laPartage ? 'La Partage: ON' : 'La Partage: OFF';
    lpToggle.classList.toggle('on', state.laPartage);
    document.getElementById('rl-edge-info').textContent = state.laPartage
      ? 'Single Zero • Even-money 1.35% edge'
      : 'Single Zero • 2.70% edge';

    // Result badge inside wheel center
    const badge = document.getElementById('rl-result-badge');
    if (rl.lastResult) {
      badge.textContent = String(rl.lastResult.num);
      badge.className = 'wheel-center-result ' + rl.lastResult.color;
    } else {
      badge.textContent = '—';
      badge.className = 'wheel-center-result';
    }

    // History strip
    const histEl = document.getElementById('rl-history');
    histEl.innerHTML = '';
    state.rlHistory.forEach((item) => {
      const dot = document.createElement('span');
      dot.className = 'hist-dot ' + item.color;
      dot.textContent = String(item.num);
      histEl.appendChild(dot);
    });

    // Aggregate bets per board cell for chip badge display
    const totals = {};
    rl.bets.forEach((b) => {
      const key = b.type + ':' + b.value;
      totals[key] = (totals[key] || 0) + b.amount;
    });

    document.querySelectorAll('#rl-board .rl-cell').forEach((cell) => {
      const old = cell.querySelector('.cell-chip');
      if (old) old.remove();
      const key = cell.dataset.type + ':' + cell.dataset.val;
      if (totals[key]) {
        const chip = document.createElement('span');
        chip.className = 'cell-chip';
        chip.textContent = fmtChipShort(totals[key]);
        cell.appendChild(chip);
      }
    });

    const insideNote = document.getElementById('rl-inside-note');
    const insideBets = rl.bets.filter(
      (b) => b.type === 'split' || b.type === 'street' || b.type === 'corner' || b.type === 'line'
    );
    if (insideBets.length > 0) {
      const sumInside = insideBets.reduce((s, b) => s + b.amount, 0);
      insideNote.textContent = `${insideBets.length} inside bet${insideBets.length > 1 ? 's' : ''} active (${fmtMoney(sumInside)}): splits/streets/corners`;
      insideNote.classList.remove('hidden');
    } else {
      insideNote.classList.add('hidden');
    }

    const total = rlTotalBet();
    document.getElementById('rl-bet-amount').textContent = fmtMoney(total);
    document.getElementById('rl-spin-btn').disabled = rl.spinning || total === 0;
    document.getElementById('rl-undo-btn').disabled = rl.spinning || rl.bets.length === 0;
    document.getElementById('rl-clear-btn').disabled = rl.spinning || rl.bets.length === 0;
    document.getElementById('rl-rebet-btn').disabled =
      rl.spinning || state.lastRlBets.length === 0 || rl.bets.length > 0;
  }

  // Roulette listeners
  document.querySelectorAll('#rl-call-row .rl-call-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (rl.spinning) return;
      const callKey = btn.dataset.call;
      const def = E.ROULETTE_CALL_BETS && E.ROULETTE_CALL_BETS[callKey];
      if (!def) return;
      const unit = rl.selectedChip;
      const totalCost = unit * def.units;
      if (totalCost > state.bankroll) {
        showToast(`Need ${fmtMoney(totalCost)} for ${def.label}`);
        return;
      }
      state.bankroll -= totalCost;
      def.bets.forEach((b) => {
        rl.bets.push({
          type: b.type,
          value: Array.isArray(b.value) ? [...b.value] : b.value,
          amount: unit * b.mult,
        });
      });
      A.chip();
      showToast(`${def.label}: ${fmtMoney(totalCost)} placed`);
      renderRoulette();
    });
  });

  document.getElementById('rl-lapartage-toggle').addEventListener('click', () => {
    state.laPartage = !state.laPartage;
    saveState();
    renderRoulette();
  });

  document.querySelectorAll('#rl-chip-rack .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#rl-chip-rack .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      rl.selectedChip = Number(chip.dataset.val);
      A.chip();
    });
  });

  document.getElementById('rl-undo-btn').addEventListener('click', rlUndo);
  document.getElementById('rl-clear-btn').addEventListener('click', rlClear);
  document.getElementById('rl-rebet-btn').addEventListener('click', rlRebet);
  document.getElementById('rl-spin-btn').addEventListener('click', rlSpin);

  // =========================================================================
  // SWEET BONANZA CONTROLLER (built on slot-framework)
  // =========================================================================
  const SB = window.SweetBonanza;
  const SB_BETS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  let sbGame = SB.createSweetBonanza();

  let sb = {
    betIdx: 2, // default $1.00
    ante: false,
    busy: false,
    slamStop: false,
    inFreeSpins: false,
    fsLeft: 0,
    roundWin: 0,
    grid: null,
  };

  function sbSleep(ms, allowSlam = true) {
    const actual = allowSlam && sb.slamStop ? Math.min(ms, 45) : ms;
    return new Promise((resolve) => setTimeout(resolve, actual));
  }

  function sbBaseBet() {
    return SB_BETS[sb.betIdx];
  }

  function sbEffectiveSpinCost() {
    return sb.ante ? sbBaseBet() * 1.25 : sbBaseBet();
  }

  function sbTiming() {
    if (state.sbSpeed === 'turbo') {
      return {
        exitDur: 90,
        exitStagger: 6,
        reelDropDur: 120,
        reelStagger: 8,
        rowStagger: 3,
        settleInitial: 145,
        winHighlight: 145,
        popDur: 80,
        fallDur: 110,
        fallStagger: 8,
        settleAfterFall: 130,
        noWinPause: 55,
        bombStep: 180,
        bombReveal: 440,
        fsTrigger: 620,
        fsBetween: 110,
        fsRetrigger: 520,
        bonusComplete: 380,
      };
    }
    if (state.sbSpeed === 'quick') {
      return {
        exitDur: 125,
        exitStagger: 12,
        reelDropDur: 190,
        reelStagger: 18,
        rowStagger: 6,
        settleInitial: 250,
        winHighlight: 230,
        popDur: 120,
        fallDur: 170,
        fallStagger: 14,
        settleAfterFall: 210,
        noWinPause: 110,
        bombStep: 260,
        bombReveal: 680,
        fsTrigger: 900,
        fsBetween: 200,
        fsRetrigger: 780,
        bonusComplete: 520,
      };
    }
    // Authentic Sweet Bonanza Normal speed: snappy drops & crisp tumbles
    return {
      exitDur: 165,
      exitStagger: 18,
      reelDropDur: 270,
      reelStagger: 28,
      rowStagger: 10,
      settleInitial: 380,
      winHighlight: 340,
      popDur: 170,
      fallDur: 240,
      fallStagger: 20,
      settleAfterFall: 310,
      noWinPause: 150,
      bombStep: 360,
      bombReveal: 980,
      fsTrigger: 1150,
      fsBetween: 320,
      fsRetrigger: 1050,
      bonusComplete: 680,
    };
  }

  /**
   * Compute how many rows each cell in the NEW grid fell after `prevWinPositions` popped.
   * Matches the exact tumble refill logic in sweet-bonanza.js:
   * surviving cells drop down to fill popped slots; new cells enter from above the top.
   */
  function sbComputeDropDistances(prevWinPositions) {
    const dropMap = Array.from({ length: 6 }, () => new Array(5).fill(0));
    const newSet = new Set();
    if (!prevWinPositions || prevWinPositions.length === 0) return { dropMap, newSet };

    const removed = new Set(prevWinPositions.map((p) => `${p.reel}:${p.row}`));
    for (let reel = 0; reel < 6; reel++) {
      const survivors = [];
      for (let row = 0; row < 5; row++) {
        if (!removed.has(`${reel}:${row}`)) {
          survivors.push(row);
        }
      }
      const newCount = 5 - survivors.length;
      for (let newRow = 0; newRow < 5; newRow++) {
        if (newRow < newCount) {
          dropMap[reel][newRow] = newCount;
          newSet.add(`${reel}:${newRow}`);
        } else {
          const oldRow = survivors[newRow - newCount];
          dropMap[reel][newRow] = newRow - oldRow;
        }
      }
    }
    return { dropMap, newSet };
  }

  function sbCountScattersInGrid(grid) {
    let c = 0;
    for (let r = 0; r < 6; r++) {
      for (let row = 0; row < 5; row++) {
        if (grid[r]?.[row]?.sym === 'SCATTER') c++;
      }
    }
    return c;
  }

  function sbRenderGrid(grid, opts = {}) {
    const {
      mode = 'static', // 'static' | 'exit' | 'initial' | 'tumble' | 'bomb'
      prevWinPositions = null,
      teaseScatters = false,
    } = Array.isArray(opts) ? {} : opts;

    const T = sbTiming();
    const container = document.getElementById('sb-grid');
    container.innerHTML = '';
    const { dropMap, newSet } =
      mode === 'tumble' ? sbComputeDropDistances(prevWinPositions) : { dropMap: null, newSet: new Set() };

    // Render row-major (5 rows × 6 columns) for CSS Grid
    for (let row = 0; row < 5; row++) {
      for (let reel = 0; reel < 6; reel++) {
        const cell = grid[reel]?.[row] || { sym: 'BANANA', mult: 0 };
        const meta = SB.SYMBOLS[cell.sym] || SB.SYMBOLS.BANANA;
        const el = document.createElement('div');
        const key = `${reel}:${row}`;
        let cls = 'sb-cell';

        if (mode === 'exit') {
          cls += ' reel-exit';
          el.style.setProperty('--sb-dur', `${T.exitDur}ms`);
          el.style.setProperty('--sb-delay', `${reel * T.exitStagger}ms`);
        } else if (mode === 'initial') {
          cls += ' reel-drop';
          el.style.setProperty('--sb-dur', `${T.reelDropDur}ms`);
          const delay = reel * T.reelStagger + (4 - row) * T.rowStagger;
          el.style.setProperty('--sb-delay', `${delay}ms`);
        } else if (mode === 'tumble' && dropMap && dropMap[reel][row] > 0) {
          const dist = dropMap[reel][row];
          cls += ' gravity-fall';
          el.style.setProperty('--drop-dist', String(dist));
          el.style.setProperty('--drop-opacity', newSet.has(key) ? '0' : '1');
          el.style.setProperty('--sb-dur', `${Math.min(360, T.fallDur + dist * 22)}ms`);
          el.style.setProperty('--sb-delay', `${reel * T.fallStagger}ms`);
        }

        if (cell.sym === 'SCATTER') {
          cls += ' scatter-cell';
          if (teaseScatters) cls += ' scatter-tease';
        }
        if (cell.sym === 'BOMB') {
          cls += ' bomb-cell';
          if (mode === 'bomb') cls += ' bomb-activate';
        }

        el.className = cls;
        el.dataset.reel = String(reel);
        el.dataset.row = String(row);
        el.innerHTML = `<span>${meta.icon}</span>`;
        if (cell.sym === 'BOMB' && cell.mult > 0) {
          const badge = document.createElement('span');
          badge.className = 'sb-bomb-badge';
          badge.textContent = `${cell.mult}×`;
          el.appendChild(badge);
        }
        container.appendChild(el);
      }
    }
  }

  // Zero-flicker in-place class updates so non-winning symbols stay rock steady
  function sbMarkCells(positions, className, durationMs = null) {
    const container = document.getElementById('sb-grid');
    positions.forEach((p) => {
      const el = container.querySelector(`.sb-cell[data-reel="${p.reel}"][data-row="${p.row}"]`);
      if (!el) return;
      el.classList.remove('reel-drop', 'gravity-fall', 'win-hit', 'win-pop');
      if (durationMs !== null) {
        el.style.setProperty('--sb-dur', `${durationMs}ms`);
      }
      void el.offsetWidth;
      el.classList.add(className);
    });
  }

  function sbShowFloatWin(text, durationMs = 460) {
    const el = document.getElementById('sb-float-win');
    el.textContent = text;
    el.style.setProperty('--float-dur', `${durationMs}ms`);
    el.classList.remove('hidden');
    // Restart animation cleanly
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    setTimeout(() => el.classList.add('hidden'), durationMs + 40);
  }

  function sbShowBanner(text, durationMs = 1100) {
    const el = document.getElementById('sb-banner');
    el.textContent = text;
    el.classList.remove('hidden');
    if (durationMs > 0) {
      setTimeout(() => el.classList.add('hidden'), durationMs);
    }
  }

  function renderBonanzaControls() {
    const base = sbBaseBet();
    const cost = sbEffectiveSpinCost();
    const buyCost = base * 100;

    document.getElementById('sb-bet-label').textContent = sb.ante ? 'ANTE BET' : 'BET';
    document.getElementById('sb-bet-value').textContent = fmtMoney(cost);
    document.getElementById('sb-buy-cost').textContent = fmtMoney(buyCost);

    const speedBtn = document.getElementById('sb-turbo-toggle');
    if (state.sbSpeed === 'turbo') {
      speedBtn.textContent = '⚡⚡ Turbo';
      speedBtn.classList.add('on');
    } else if (state.sbSpeed === 'quick') {
      speedBtn.textContent = '⚡ Quick';
      speedBtn.classList.add('on');
    } else {
      speedBtn.textContent = 'Speed: Normal';
      speedBtn.classList.remove('on');
    }

    const anteBtn = document.getElementById('sb-ante-toggle');
    anteBtn.textContent = sb.ante ? 'Ante +25%: ON' : 'Ante +25%: OFF';
    anteBtn.classList.toggle('on', sb.ante);
    anteBtn.disabled = sb.busy || sb.inFreeSpins;

    document.getElementById('sb-bet-minus').disabled = sb.busy || sb.inFreeSpins || sb.betIdx === 0;
    document.getElementById('sb-bet-plus').disabled =
      sb.busy || sb.inFreeSpins || sb.betIdx === SB_BETS.length - 1;
    document.getElementById('sb-buy-btn').disabled =
      sb.busy || sb.inFreeSpins || sb.ante || state.bankroll < buyCost;
    document.getElementById('sb-spin-btn').disabled =
      sb.busy || sb.inFreeSpins || state.bankroll < cost;

    const fsPill = document.getElementById('sb-fs-pill');
    if (sb.inFreeSpins) {
      fsPill.classList.remove('hidden');
      document.getElementById('sb-fs-left').textContent = String(sb.fsLeft);
    } else {
      fsPill.classList.add('hidden');
    }
  }

  async function sbPlaySpinResult(res, statusPrefix = '') {
    const multBadge = document.getElementById('sb-mult-badge');
    const tumblePill = document.getElementById('sb-tumble-pill');
    const tumbleInfo = document.getElementById('sb-tumble-info');
    multBadge.classList.add('hidden');
    tumblePill.classList.add('hidden');

    let runningMultWin = 0;
    let prevWinPos = null;
    let teasedScatters = false;
    sb.slamStop = false;

    // 0) Rapidly drop old symbols out the bottom on new spin
    if (sb.grid && state.sbSpeed !== 'turbo') {
      sbRenderGrid(sb.grid, { mode: 'exit' });
      await sbSleep(sbTiming().exitDur + 20);
    }

    for (let i = 0; i < res.steps.length; i++) {
      const T = sbTiming();
      const step = res.steps[i];
      const winPos = [];
      step.wins.forEach((w) => winPos.push(...w.positions));

      const scatterCount = sbCountScattersInGrid(step.grid);
      const shouldTease = scatterCount >= 3;

      if (i === 0) {
        sbRenderGrid(step.grid, { mode: 'initial', teaseScatters: shouldTease });
        A.reelLand(0);
        setTimeout(() => A.reelLand(3), Math.min(T.reelStagger * 3, 90));
        await sbSleep(T.settleInitial);
      } else {
        sbRenderGrid(step.grid, { mode: 'tumble', prevWinPositions: prevWinPos, teaseScatters: shouldTease });
        A.reelLand(Math.min(5, i));
        await sbSleep(T.settleAfterFall);
      }

      if (shouldTease && !teasedScatters) {
        teasedScatters = true;
        A.scatterTease();
      }

      if (step.stepWin <= 0) {
        if (i === 0) {
          document.getElementById('sb-status').textContent = statusPrefix || 'No match — spin again';
          await sbSleep(T.noWinPause);
        }
        break;
      }

      // 1) Highlight winning cluster IN-PLACE (no DOM rebuild flicker!)
      sbMarkCells(winPos, 'win-hit');
      runningMultWin += step.stepWin;
      const stepAmt = step.stepWin * res.baseBet;

      tumblePill.textContent = `TUMBLE ${i + 1}`;
      tumblePill.classList.remove('hidden');

      const summary = step.wins
        .map((w) => `${w.count}× ${SB.SYMBOLS[w.symbol].icon}`)
        .join('  ');
      tumbleInfo.textContent = `${summary} (+${fmtMoney(stepAmt)})`;
      document.getElementById('sb-status').textContent =
        `Tumble win: ${fmtMoney(runningMultWin * res.baseBet)}`;

      sbShowFloatWin(`+${fmtMoney(stepAmt)}`, Math.max(240, T.winHighlight + T.popDur));
      A.tumblePop(i);
      await sbSleep(T.winHighlight);

      // 2) Pop/burst ONLY winning cells while surviving symbols hold rock steady
      sbMarkCells(winPos, 'win-pop', T.popDur);
      A.candyBurst();
      await sbSleep(T.popDur);

      prevWinPos = winPos;
    }

    const T = sbTiming();
    sb.grid = res.finalGrid;

    if (res.bombMult > 0 && res.rawWinMult > 0) {
      // Sequential bomb collect animation just like real Sweet Bonanza!
      sbRenderGrid(res.finalGrid, { mode: 'static' });
      const bombs = [];
      for (let r = 0; r < 6; r++) {
        for (let row = 0; row < 5; row++) {
          const c = res.finalGrid[r]?.[row];
          if (c && c.sym === 'BOMB' && c.mult > 0) {
            bombs.push({ reel: r, row, mult: c.mult });
          }
        }
      }
      let runningBombSum = 0;
      multBadge.classList.remove('hidden');
      for (const b of bombs) {
        runningBombSum += b.mult;
        sbMarkCells([b], 'bomb-activate');
        multBadge.textContent = `×${runningBombSum}`;
        A.bombPop(b.mult);
        await sbSleep(T.bombStep);
      }

      A.blackjack();
      sbShowBanner(`BOMBS ×${res.bombMult}! +${fmtMoney(res.payout)}`, T.bombReveal);
      document.getElementById('sb-status').textContent =
        `${fmtMoney(res.rawWinMult * res.baseBet)} × ${res.bombMult} = ${fmtMoney(res.payout)}`;
      await sbSleep(T.bombReveal);
      sbRenderGrid(res.finalGrid, { mode: 'static' });
    } else if (res.payout > 0) {
      sbRenderGrid(res.finalGrid, { mode: 'static', teaseScatters: res.scatterCount >= 4 });
      if (res.multiplierWin >= 10) A.blackjack();
      else A.win();
      document.getElementById('sb-status').textContent = `WIN ${fmtMoney(res.payout)}`;
    } else {
      sbRenderGrid(res.finalGrid, { mode: 'static', teaseScatters: res.scatterCount >= 4 });
      tumbleInfo.textContent = '4+ 🍭 = 10 Free Spins (3+ retriggers +5)';
    }

    if (res.scatterWinMult > 0) {
      tumbleInfo.textContent = `${res.scatterCount}× 🍭 Scatter pay +${fmtMoney(res.scatterWinMult * res.baseBet)}`;
    }
    tumblePill.classList.add('hidden');
  }

  async function sbStartRound(buyBonus = false) {
    if (sb.busy) return;
    const baseBet = sbBaseBet();
    const cost = buyBonus ? baseBet * 100 : sbEffectiveSpinCost();
    if (state.bankroll < cost) {
      showToast('Not enough chips');
      return;
    }

    sb.busy = true;
    sb.slamStop = false;
    sb.roundWin = 0;
    state.bankroll -= cost;
    state.stats.totalWagered += cost;
    state.stats.sbWagered += cost;
    state.stats.sbSpins += 1;
    updateBankrollUI();
    renderBonanzaControls();

    const first = sbGame.spin({ bet: baseBet, ante: sb.ante, buyBonus });
    await sbPlaySpinResult(first);

    state.bankroll += first.payout;
    state.stats.totalReturned += first.payout;
    state.stats.sbReturned += first.payout;
    sb.roundWin += first.payout;
    updateBankrollUI();

    if (first.triggeredBonus) {
      state.stats.sbBonuses += 1;
      sb.inFreeSpins = true;
      sb.fsLeft = first.freeSpinsAwarded;
      renderBonanzaControls();
      A.blackjack();
      const tStart = sbTiming().fsTrigger;
      sbShowBanner(`🎉 ${sb.fsLeft} FREE SPINS!`, tStart);
      await sbSleep(tStart + 50, false);

      let capped = first.capped;
      while (sb.fsLeft > 0 && !capped) {
        sb.fsLeft -= 1;
        renderBonanzaControls();
        const fs = sbGame.spin({ bet: baseBet, isFreeSpin: true });
        await sbPlaySpinResult(fs, `Free Spin • Bonus total: ${fmtMoney(sb.roundWin)}`);

        state.bankroll += fs.payout;
        state.stats.totalReturned += fs.payout;
        state.stats.sbReturned += fs.payout;
        sb.roundWin += fs.payout;
        if (fs.capped) capped = true;
        updateBankrollUI();

        if (fs.retriggered) {
          sb.fsLeft += fs.freeSpinsAwarded;
          renderBonanzaControls();
          A.blackjack();
          const tRetrig = sbTiming().fsRetrigger;
          sbShowBanner(`🍭 +${fs.freeSpinsAwarded} FREE SPINS!`, tRetrig);
          await sbSleep(tRetrig + 50, false);
        } else {
          await sbSleep(sbTiming().fsBetween);
        }
      }

      sb.inFreeSpins = false;
      const tDone = sbTiming().bonusComplete;
      sbShowBanner(`BONUS WIN: ${fmtMoney(sb.roundWin)}`, tDone + 700);
      document.getElementById('sb-status').textContent = `Bonus complete: +${fmtMoney(sb.roundWin)}`;
      await sbSleep(tDone, false);
    }

    if (sb.roundWin > 0) {
      state.stats.currentStreak += 1;
      if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
      }
    } else {
      state.stats.currentStreak = 0;
    }

    sb.busy = false;
    sb.slamStop = false;
    saveState();
    renderBonanzaControls();
    checkAutoRefill(false);
  }

  // Tap grid while spinning to fast-stop (authentic slam-stop feel)
  document.getElementById('sb-grid-frame').addEventListener('click', () => {
    if (sb.busy && !sb.slamStop) {
      sb.slamStop = true;
    }
  });

  document.getElementById('sb-turbo-toggle').addEventListener('click', () => {
    const order = ['normal', 'quick', 'turbo'];
    const idx = order.indexOf(state.sbSpeed);
    state.sbSpeed = order[(idx + 1) % order.length];
    A.chip();
    saveState();
    renderBonanzaControls();
    const labels = {
      normal: 'Normal speed (authentic tumble)',
      quick: '⚡ Quick spin speed',
      turbo: '⚡⚡ Turbo spin speed',
    };
    showToast(labels[state.sbSpeed]);
  });
  document.getElementById('sb-ante-toggle').addEventListener('click', () => {
    if (sb.busy || sb.inFreeSpins) return;
    sb.ante = !sb.ante;
    A.chip();
    renderBonanzaControls();
  });
  document.getElementById('sb-bet-minus').addEventListener('click', () => {
    if (sb.busy || sb.inFreeSpins || sb.betIdx === 0) return;
    sb.betIdx--;
    A.chip();
    renderBonanzaControls();
  });
  document.getElementById('sb-bet-plus').addEventListener('click', () => {
    if (sb.busy || sb.inFreeSpins || sb.betIdx >= SB_BETS.length - 1) return;
    sb.betIdx++;
    A.chip();
    renderBonanzaControls();
  });
  document.getElementById('sb-spin-btn').addEventListener('click', () => sbStartRound(false));
  document.getElementById('sb-buy-btn').addEventListener('click', () => sbStartRound(true));

  // =========================================================================
  // MENTAL (NOLIMIT CITY) CONTROLLER
  // =========================================================================
  const MT = window.MentalSlot;
  const MT_BETS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  let mtGame = MT.createMentalSlot();

  let mt = {
    betIdx: 2, // default $1.00
    busy: false,
    slamStop: false,
    bonusState: null,
    grid: null,
  };

  function mtBaseBet() {
    return MT_BETS[mt.betIdx];
  }

  function mtSleep(ms, allowSlam = true) {
    const actual = allowSlam && mt.slamStop ? Math.min(ms, 40) : ms;
    return new Promise((resolve) => setTimeout(resolve, actual));
  }

  function mtTiming() {
    if (state.mtSpeed === 'turbo') {
      return {
        exitDur: 75,
        reelDur: 115,
        reelStagger: 12,
        firePause: 110,
        spiderPause: 130,
        xSplitPause: 150,
        enhancerPause: 130,
        deadPause: 180,
        winPause: 220,
        noWinPause: 60,
        bannerDur: 600,
      };
    }
    if (state.mtSpeed === 'quick') {
      return {
        exitDur: 105,
        reelDur: 175,
        reelStagger: 26,
        firePause: 180,
        spiderPause: 220,
        xSplitPause: 260,
        enhancerPause: 220,
        deadPause: 300,
        winPause: 380,
        noWinPause: 110,
        bannerDur: 900,
      };
    }
    // Authentic Nolimit City heavy mechanical staggered column slam
    return {
      exitDur: 140,
      reelDur: 245,
      reelStagger: 52,
      firePause: 280,
      spiderPause: 340,
      xSplitPause: 400,
      enhancerPause: 340,
      deadPause: 460,
      winPause: 560,
      noWinPause: 160,
      bannerDur: 1250,
    };
  }

  function mtComputeMaxWays(grid) {
    if (!grid || grid.length === 0) return 108;
    let total = 1;
    for (let r = 0; r < grid.length; r++) {
      let colWays = 0;
      for (let row = 0; row < grid[r].length; row++) {
        colWays += grid[r][row].size || 1;
      }
      total *= Math.max(1, colWays);
    }
    return total;
  }

  function mtMakeCellEl(cell, reel, row, extraCls = '', animStyle = null) {
    const meta = MT.SYMBOLS[cell.sym] || MT.SYMBOLS.EYE;
    const el = document.createElement('div');
    let cls = 'mt-cell';
    if (meta.tier === 'high') cls += ' patient-cell';
    else if (cell.sym === 'WILD') cls += ' wild-cell';
    else if (cell.sym === 'SCORPION' || cell.sym === 'SPIDER') cls += ' scatter-cell';
    else if (cell.sym === 'DEAD') cls += ' dead-cell';
    if (cell.fireFrame) cls += ' fire-frame';
    if (extraCls) cls += ' ' + extraCls;

    el.className = cls;
    el.dataset.reel = String(reel);
    el.dataset.row = String(row);
    if (animStyle) {
      if (animStyle.dur) el.style.setProperty('--mt-dur', `${animStyle.dur}ms`);
      if (animStyle.delay !== undefined) el.style.setProperty('--mt-delay', `${animStyle.delay}ms`);
    }

    const iconSpan = document.createElement('span');
    iconSpan.textContent = meta.icon;
    el.appendChild(iconSpan);

    if ((cell.size || 1) > 1) {
      const sbBadge = document.createElement('span');
      sbBadge.className = 'mt-split-badge';
      sbBadge.textContent = `×${cell.size}`;
      el.appendChild(sbBadge);
    }

    if ((cell.mult || 1) > 1) {
      const mBadge = document.createElement('span');
      mBadge.className = 'mt-mult-badge';
      mBadge.textContent = `${cell.mult.toLocaleString()}×`;
      el.appendChild(mBadge);
    }

    return el;
  }

  function mtRenderEnhancers(grid, unlockedReels = []) {
    for (const r of [1, 3]) {
      const drawer = document.getElementById(`mt-enhancer-${r}`);
      const req = r === 1 ? 4 : 6;
      const enhCell = grid[r]?.[2];
      if (enhCell && unlockedReels.includes(r)) {
        const meta = MT.SYMBOLS[enhCell.sym] || MT.SYMBOLS.EYE;
        drawer.className = 'mt-enhancer-drawer unlocked';
        drawer.innerHTML = `<span>${meta.icon}</span>`;
        if ((enhCell.size || 1) > 1) {
          drawer.innerHTML += `<span class="mt-split-badge">×${enhCell.size}</span>`;
        }
        if ((enhCell.mult || 1) > 1) {
          drawer.innerHTML += `<span class="mt-mult-badge">${enhCell.mult.toLocaleString()}×</span>`;
        }
      } else {
        drawer.className = 'mt-enhancer-drawer';
        drawer.innerHTML = `<span class="mt-enh-lock">🔒 ${req}🔥</span>`;
      }
    }
  }

  function mtRenderGrid(grid, opts = {}) {
    const { mode = 'static', showFireFrames = true, unlockedEnhancers = [] } = opts;
    const T = mtTiming();
    const reelsEl = document.getElementById('mt-reels');

    for (let r = 0; r < 5; r++) {
      const colHost =
        r === 1 || r === 3
          ? document.getElementById(`mt-col-${r}`)
          : reelsEl.querySelector(`.mt-col[data-reel="${r}"]`);
      colHost.innerHTML = '';

      const baseHeight = MT.REEL_HEIGHTS[r];
      for (let row = 0; row < baseHeight; row++) {
        const rawCell = grid[r]?.[row] || { sym: 'EYE', size: 1, mult: 1, fireFrame: false };
        const cell = showFireFrames ? rawCell : { ...rawCell, fireFrame: false, size: 1 };
        let extra = '';
        let anim = null;
        if (mode === 'exit') {
          extra = 'reel-exit';
          anim = { dur: T.exitDur, delay: r * 14 };
        } else if (mode === 'slam') {
          extra = 'reel-slam';
          anim = { dur: T.reelDur, delay: r * T.reelStagger + row * 12 };
        }
        colHost.appendChild(mtMakeCellEl(cell, r, row, extra, anim));
      }
    }

    mtRenderEnhancers(grid, unlockedEnhancers);
    document.getElementById('mt-ways-pill').textContent = `${mtComputeMaxWays(grid).toLocaleString()} WAYS`;
  }

  function mtRenderPatientBar() {
    const bar = document.getElementById('mt-patient-bar');
    if (
      mt.bonusState &&
      (mt.bonusState.mode === 'lobotomy' || mt.bonusState.mode === 'mental')
    ) {
      bar.classList.remove('hidden');
      for (const p of MT.PATIENTS) {
        const val = mt.bonusState.patientMults[p] || 0;
        const el = document.getElementById(`mt-pat-${p}`);
        const pill = bar.querySelector(`.mt-pat-pill[data-pat="${p}"]`);
        el.textContent = val > 0 ? `${val}×` : '—';
        pill.classList.toggle('active', val > 0);
      }
    } else {
      bar.classList.add('hidden');
    }
  }

  function mtShowFloatWin(text, durationMs = 620) {
    const el = document.getElementById('mt-float-win');
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    setTimeout(() => el.classList.add('hidden'), durationMs + 40);
  }

  function mtShowBanner(text, durationMs = 1200) {
    const el = document.getElementById('mt-banner');
    el.textContent = text;
    el.classList.remove('hidden');
    if (durationMs > 0) {
      setTimeout(() => el.classList.add('hidden'), durationMs);
    }
  }

  function mtTriggerSlash() {
    const el = document.getElementById('mt-slash-overlay');
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    setTimeout(() => el.classList.add('hidden'), 300);
  }

  function renderMentalControls() {
    const base = mtBaseBet();
    document.getElementById('mt-bet-value').textContent = fmtMoney(base);
    document.getElementById('mt-modal-bet').textContent = fmtMoney(base);

    for (const modeId of ['autopsy', 'lobotomy', 'luckyDraw', 'mental']) {
      const cost = base * MT.BONUS_MODES[modeId].buyCost;
      const priceEl = document.getElementById(`mt-buy-price-${modeId}`);
      const cardEl = document.querySelector(`.mt-buy-card[data-buy="${modeId}"]`);
      if (priceEl) priceEl.textContent = fmtMoney(cost);
      if (cardEl) cardEl.disabled = mt.busy || !!mt.bonusState || state.bankroll < cost;
    }

    const speedBtn = document.getElementById('mt-speed-toggle');
    if (state.mtSpeed === 'turbo') {
      speedBtn.textContent = '⚡⚡ Turbo';
      speedBtn.classList.add('on');
    } else if (state.mtSpeed === 'quick') {
      speedBtn.textContent = '⚡ Quick';
      speedBtn.classList.add('on');
    } else {
      speedBtn.textContent = 'Speed: Normal';
      speedBtn.classList.remove('on');
    }

    const inFS = !!mt.bonusState;
    document.getElementById('mt-bet-minus').disabled = mt.busy || inFS || mt.betIdx === 0;
    document.getElementById('mt-bet-plus').disabled = mt.busy || inFS || mt.betIdx === MT_BETS.length - 1;
    document.getElementById('mt-buy-btn').disabled = mt.busy || inFS;
    document.getElementById('mt-spin-btn').disabled = mt.busy || inFS || state.bankroll < base;

    const fsPill = document.getElementById('mt-fs-pill');
    if (inFS) {
      fsPill.classList.remove('hidden');
      document.getElementById('mt-mode-label').textContent = mt.bonusState.mode.toUpperCase();
      document.getElementById('mt-fs-left').textContent = String(mt.bonusState.spinsLeft);
    } else {
      fsPill.classList.add('hidden');
    }
    mtRenderPatientBar();
  }

  async function mtPlaySpinResult(res, statusPrefix = '') {
    const T = mtTiming();
    mt.slamStop = false;
    const statusEl = document.getElementById('mt-status');
    const infoEl = document.getElementById('mt-info-text');

    // 0) Exit old board
    if (mt.grid && state.mtSpeed !== 'turbo') {
      mtRenderGrid(mt.grid, { mode: 'exit' });
      await mtSleep(T.exitDur + 20);
    }

    // 1) Heavy mechanical staggered column slam
    const workGrid = res.initialGrid.map((col) => col.map((c) => ({ ...c, fireFrame: false, size: 1 })));
    mtRenderGrid(workGrid, { mode: 'slam', showFireFrames: false, unlockedEnhancers: [] });
    for (let r = 0; r < 5; r++) {
      setTimeout(() => A.mentalSlam(r), mt.slamStop ? r * 12 : r * T.reelStagger);
    }
    await mtSleep(T.reelDur + 4 * T.reelStagger + 30);

    // 2) Fire Frames ignite
    if (res.fireFrameCount > 0) {
      const ffEvt = res.events.find((e) => e.type === 'fireFrames');
      if (ffEvt) {
        for (const key of ffEvt.positions) {
          const [rStr, rowStr] = key.split(':');
          const c = workGrid[Number(rStr)][Number(rowStr)];
          c.fireFrame = true;
          c.size = 2;
        }
      }
      mtRenderGrid(workGrid, { mode: 'static', showFireFrames: true, unlockedEnhancers: [] });
      A.fireIgnite();
      infoEl.textContent = `🔥 ${res.fireFrameCount} Fire Frame${res.fireFrameCount > 1 ? 's' : ''} active`;
      await mtSleep(T.firePause);
    }

    // 3) Mental Transform (Spiders)
    const spiderEvt = res.events.find((e) => e.type === 'spiderTransform');
    if (spiderEvt) {
      const reelsEl = document.getElementById('mt-reels');
      for (const t of spiderEvt.transforms) {
        const el = reelsEl.querySelector(`.mt-cell[data-reel="${t.reel}"][data-row="${t.row}"]`);
        if (el) el.classList.add('spider-pulse');
      }
      A.spiderFlip();
      await mtSleep(T.spiderPause);
      for (const t of spiderEvt.transforms) {
        workGrid[t.reel][t.row].sym = t.reveal;
        workGrid[t.reel][t.row].size = t.size;
      }
      mtRenderGrid(workGrid, { mode: 'static', unlockedEnhancers: [] });
    }

    // 4) xSplit Slash
    const xSplitEvt = res.events.find((e) => e.type === 'xSplit');
    if (xSplitEvt) {
      mtTriggerSlash();
      A.xSplitSlash();
      for (const sp of xSplitEvt.splits) {
        workGrid[sp.source.reel][sp.source.row].sym = 'WILD';
        workGrid[sp.source.reel][sp.source.row].size = sp.wildSize;
        for (const tgt of sp.targets) {
          workGrid[tgt.reel][tgt.row].size = tgt.newSize;
        }
      }
      mtRenderGrid(workGrid, { mode: 'static', unlockedEnhancers: [] });
      infoEl.textContent = `⚔️ xSplit slashed symbols & spawned 2× Wilds!`;
      await mtSleep(T.xSplitPause);
    }

    // 5) Enhancer Cells
    const enhEvt = res.events.find((e) => e.type === 'enhancers');
    if (enhEvt) {
      for (const ec of enhEvt.cells) {
        workGrid[ec.reel][ec.row] = {
          sym: ec.reveal,
          size: ec.size || 1,
          mult: 1,
          fireFrame: false,
          isEnhancer: true,
        };
        if (ec.xSplitTargets) {
          mtTriggerSlash();
          A.xSplitSlash();
          for (const tgt of ec.xSplitTargets) {
            workGrid[tgt.reel][tgt.row].size = tgt.newSize;
          }
        }
      }
      mtRenderGrid(workGrid, { mode: 'static', unlockedEnhancers: res.enhancerReels });
      A.chip();
      await mtSleep(T.enhancerPause);
    }

    // 6) Dead Patient Reveal
    const deadEvt = res.events.find((e) => e.type === 'deadPatient');
    if (deadEvt) {
      let maxDeadMult = 5;
      for (const d of deadEvt.reveals) {
        workGrid[d.reel][d.row].sym = d.patient;
        workGrid[d.reel][d.row].mult = d.mult;
        if (d.mult > maxDeadMult) maxDeadMult = d.mult;
      }
      mtRenderGrid(workGrid, { mode: 'static', unlockedEnhancers: res.enhancerReels });
      const reelsEl = document.getElementById('mt-reels');
      for (const d of deadEvt.reveals) {
        const el = reelsEl.querySelector(`.mt-cell[data-reel="${d.reel}"][data-row="${d.row}"]`);
        if (el) el.classList.add('dead-flip');
      }
      A.deadReveal(maxDeadMult);
      infoEl.textContent = `🪦 Dead Patient revealed up to ${maxDeadMult.toLocaleString()}×!`;
      mtRenderPatientBar();
      await mtSleep(T.deadPause);
    }

    // 7) Final grid & Ways Evaluation
    mt.grid = res.finalGrid;
    mtRenderGrid(res.finalGrid, { mode: 'static', unlockedEnhancers: res.enhancerReels });

    if (res.payout > 0) {
      const reelsEl = document.getElementById('mt-reels');
      for (const w of res.wins) {
        for (const p of w.positions) {
          const el = reelsEl.querySelector(`.mt-cell[data-reel="${p.reel}"][data-row="${p.row}"]`);
          if (el) el.classList.add('win-hit');
        }
      }
      mtShowFloatWin(`+${fmtMoney(res.payout)}`, T.winPause + 180);
      statusEl.textContent = `WIN ${fmtMoney(res.payout)} (${res.multiplierWin.toFixed(2)}×)`;

      if (res.multiplierWin >= 66666 || res.capped) {
        A.blackjack();
        mtShowBanner(`💀 THAT'S INSANE! 66,666×\n+${fmtMoney(res.payout)}`, T.bannerDur + 500);
        await mtSleep(T.bannerDur + 400, false);
      } else if (res.multiplierWin >= 250) {
        A.blackjack();
        mtShowBanner(`🔥 INSANE WIN ${res.multiplierWin.toFixed(0)}×!\n+${fmtMoney(res.payout)}`, T.bannerDur);
        await mtSleep(T.bannerDur, false);
      } else if (res.multiplierWin >= 50) {
        A.blackjack();
        mtShowBanner(`⚔️ MEGA WIN ${res.multiplierWin.toFixed(0)}×!\n+${fmtMoney(res.payout)}`, T.bannerDur - 150);
        await mtSleep(T.bannerDur - 150, false);
      } else if (res.multiplierWin >= 15) {
        A.win();
        mtShowBanner(`BIG WIN ${res.multiplierWin.toFixed(1)}×!\n+${fmtMoney(res.payout)}`, T.bannerDur - 300);
        await mtSleep(T.winPause);
      } else {
        A.win();
        await mtSleep(T.winPause);
      }
    } else {
      statusEl.textContent = statusPrefix || 'No connection — spin again';
      await mtSleep(T.noWinPause);
    }
  }

  async function mtStartRound(buyMode = null) {
    if (mt.busy) return;
    const baseBet = mtBaseBet();
    const cost = buyMode ? baseBet * MT.BONUS_MODES[buyMode].buyCost : baseBet;
    if (state.bankroll < cost) {
      showToast('Not enough chips');
      return;
    }

    document.getElementById('mt-buy-modal').classList.add('hidden');
    mt.busy = true;
    mt.slamStop = false;
    state.bankroll -= cost;
    state.stats.totalWagered += cost;
    state.stats.mtWagered += cost;
    state.stats.mtSpins += 1;
    updateBankrollUI();
    renderMentalControls();

    const first = mtGame.spin({ bet: baseBet, buyBonus: buyMode });
    await mtPlaySpinResult(first);

    let roundWin = first.payout;
    state.bankroll += first.payout;
    state.stats.totalReturned += first.payout;
    state.stats.mtReturned += first.payout;
    updateBankrollUI();

    if (first.triggeredBonus) {
      state.stats.mtBonuses += 1;
      const trig = first.triggeredBonus;
      mt.bonusState = mtGame.createBonusState(trig.mode, trig.extraSpins);
      mt.bonusState.roundWinMult = first.multiplierWin;
      renderMentalControls();

      A.blackjack();
      const T = mtTiming();
      mtShowBanner(`🦂 ${trig.mode.toUpperCase()} FREE SPINS!\n${mt.bonusState.spinsLeft} SPINS`, T.bannerDur);
      await mtSleep(T.bannerDur + 50, false);

      while (mt.bonusState.spinsLeft > 0 && mt.bonusState.roundWinMult < MT.MAX_WIN_CAP) {
        mt.bonusState.spinsLeft -= 1;
        renderMentalControls();
        const fs = mtGame.spin({ bet: baseBet, bonusState: mt.bonusState });
        await mtPlaySpinResult(fs, `${mt.bonusState.mode.toUpperCase()} • Bonus: ${fmtMoney(roundWin)}`);

        roundWin += fs.payout;
        state.bankroll += fs.payout;
        state.stats.totalReturned += fs.payout;
        state.stats.mtReturned += fs.payout;
        updateBankrollUI();

        if (fs.upgradedBonus) {
          renderMentalControls();
          A.blackjack();
          mtShowBanner(`🕷️ UPGRADED TO ${fs.upgradedBonus.to.toUpperCase()}!\n+1 SPIN`, T.bannerDur - 200);
          await mtSleep(T.bannerDur - 150, false);
        }
      }

      mtShowBanner(`BONUS COMPLETE\n+${fmtMoney(roundWin)}`, T.bannerDur + 200);
      document.getElementById('mt-status').textContent = `Bonus complete: +${fmtMoney(roundWin)}`;
      mt.bonusState = null;
      await mtSleep(T.bannerDur, false);
    }

    if (roundWin > state.stats.mtBestWin) {
      state.stats.mtBestWin = roundWin;
    }
    if (roundWin > 0) {
      state.stats.currentStreak += 1;
      if (state.stats.currentStreak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.currentStreak;
      }
    } else {
      state.stats.currentStreak = 0;
    }

    mt.busy = false;
    mt.slamStop = false;
    saveState();
    renderMentalControls();
    checkAutoRefill(false);
  }

  document.getElementById('mt-grid-frame').addEventListener('click', () => {
    if (mt.busy && !mt.slamStop) {
      mt.slamStop = true;
    }
  });

  document.getElementById('mt-speed-toggle').addEventListener('click', () => {
    const order = ['normal', 'quick', 'turbo'];
    const idx = order.indexOf(state.mtSpeed);
    state.mtSpeed = order[(idx + 1) % order.length];
    A.chip();
    saveState();
    renderMentalControls();
  });

  document.getElementById('mt-bet-minus').addEventListener('click', () => {
    if (mt.busy || mt.bonusState || mt.betIdx === 0) return;
    mt.betIdx--;
    A.chip();
    renderMentalControls();
  });

  document.getElementById('mt-bet-plus').addEventListener('click', () => {
    if (mt.busy || mt.bonusState || mt.betIdx >= MT_BETS.length - 1) return;
    mt.betIdx++;
    A.chip();
    renderMentalControls();
  });

  document.getElementById('mt-spin-btn').addEventListener('click', () => mtStartRound(null));
  document.getElementById('mt-buy-btn').addEventListener('click', () => {
    if (mt.busy || mt.bonusState) return;
    renderMentalControls();
    document.getElementById('mt-buy-modal').classList.remove('hidden');
  });
  document.getElementById('mt-modal-close').addEventListener('click', () => {
    document.getElementById('mt-buy-modal').classList.add('hidden');
  });
  document.querySelectorAll('.mt-buy-card').forEach((card) => {
    card.addEventListener('click', () => {
      mtStartRound(card.dataset.buy);
    });
  });

  // =========================================================================
  // STATS & ODDS CONTROLLER
  // =========================================================================
  function renderStats() {
    const s = state.stats;
    const net = s.totalReturned - s.totalWagered;
    const netEl = document.getElementById('st-net');
    netEl.textContent = (net > 0 ? '+' : '') + fmtMoney(net);
    netEl.className = 'stat-value ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');

    document.getElementById('st-rtp').textContent =
      s.totalWagered > 0 ? ((s.totalReturned / s.totalWagered) * 100).toFixed(2) + '%' : '—';
    document.getElementById('st-wagered').textContent = fmtMoney(s.totalWagered);
    document.getElementById('st-peak').textContent = fmtMoney(s.peakBankroll);
    document.getElementById('st-refills').textContent = String(s.refills);
    document.getElementById('st-streak').textContent = String(s.bestStreak);

    document.getElementById('st-bj-hands').textContent = String(s.bjHands);
    document.getElementById('st-bj-wins').textContent = String(s.bjWins);
    document.getElementById('st-bj-bjs').textContent = String(s.bjBlackjacks);
    document.getElementById('st-bj-pushes').textContent = String(s.bjPushes);
    document.getElementById('st-bj-losses').textContent = String(s.bjLosses);
    document.getElementById('st-bj-surr').textContent = String(s.bjSurrenders);
    document.getElementById('st-bj-side-wag').textContent = fmtMoney(s.bjSideWagered);
    document.getElementById('st-bj-side-rtp').textContent =
      s.bjSideWagered > 0 ? ((s.bjSideReturned / s.bjSideWagered) * 100).toFixed(1) + '%' : '—';
    document.getElementById('st-bj-side-hits').textContent = String(s.bjSideHits);

    document.getElementById('st-rl-spins').textContent = String(s.rlSpins);
    document.getElementById('st-rl-rtp').textContent =
      s.rlWagered > 0 ? ((s.rlReturned / s.rlWagered) * 100).toFixed(2) + '%' : '—';
    document.getElementById('st-rl-lp').textContent = String(s.rlLaPartageSaves);

    document.getElementById('st-sb-spins').textContent = String(s.sbSpins);
    document.getElementById('st-sb-rtp').textContent =
      s.sbWagered > 0 ? ((s.sbReturned / s.sbWagered) * 100).toFixed(2) + '%' : '—';
    document.getElementById('st-sb-bonuses').textContent = String(s.sbBonuses);

    document.getElementById('st-mt-spins').textContent = String(s.mtSpins);
    document.getElementById('st-mt-rtp').textContent =
      s.mtWagered > 0 ? ((s.mtReturned / s.mtWagered) * 100).toFixed(2) + '%' : '—';
    document.getElementById('st-mt-bonuses').textContent = String(s.mtBonuses);
  }

  document.getElementById('st-refill-btn').addEventListener('click', () => {
    if (bj.phase === 'playing' || bj.phase === 'insurance' || rl.spinning || sb.busy || mt.busy) {
      showToast('Finish your current round first');
      return;
    }
    state.bankroll = STARTING_BANKROLL;
    bj.pendingBet = 0;
    bj.pendingPP = 0;
    bj.pending21p3 = 0;
    bj.sideBannerText = '';
    rl.bets = [];
    saveState();
    updateBankrollUI();
    renderBlackjack();
    renderRoulette();
    renderBonanzaControls();
    renderMentalControls();
    renderStats();
    A.refill();
    showToast('Bankroll reset to $1,000');
  });

  document.getElementById('st-reset-all-btn').addEventListener('click', () => {
    if (bj.phase === 'playing' || bj.phase === 'insurance' || rl.spinning || sb.busy || mt.busy) {
      showToast('Finish your current round first');
      return;
    }
    state.bankroll = STARTING_BANKROLL;
    state.rlHistory = [];
    state.lastRlBets = [];
    state.lastBjPP = 0;
    state.lastBj21p3 = 0;
    state.stats = defaultStats();
    bj.pendingBet = 0;
    bj.pendingPP = 0;
    bj.pending21p3 = 0;
    bj.sideBannerText = '';
    rl.bets = [];
    saveState();
    updateBankrollUI();
    renderBlackjack();
    renderRoulette();
    renderBonanzaControls();
    renderMentalControls();
    renderStats();
    showToast('All stats cleared');
  });

  // =========================================================================
  // INIT
  // =========================================================================
  loadState();
  updateSoundIcon();
  buildRouletteBoard();
  renderBlackjack();
  renderRoulette();
  drawRouletteWheel(wheelAngle);
  // Seed initial pretty Bonanza board
  sb.grid = sbGame.spin({ bet: 1 }).finalGrid;
  sbRenderGrid(sb.grid, { mode: 'static' });
  renderBonanzaControls();
  // Seed initial Mental board
  const mtInit = mtGame.spin({ bet: 1 });
  mt.grid = mtInit.finalGrid;
  mtRenderGrid(mt.grid, { mode: 'static', unlockedEnhancers: mtInit.enhancerReels });
  renderMentalControls();
  renderStats();
  checkAutoRefill(false);
})();
