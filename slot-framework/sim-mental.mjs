import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createSeededRng } = require('./core/rng.js');
const { createMentalSlot } = require('./presets/mental.js');

const BASE_SPINS = Number(process.argv[2]) || 100000;
const BUY_TRIALS = Number(process.argv[3]) || 5000;

const game = createMentalSlot();
const rng = createSeededRng(42069);

let totalWagered = 0;
let baseReturned = 0;
let fsReturned = 0;
let hits = 0;
let autopsyCount = 0;
let lobotomyCount = 0;
let mentalCount = 0;
let maxBaseRoundWin = 0;

function runFreeSpins(modeId, extraSpins, startWin = 0) {
  const bState = game.createBonusState(modeId, extraSpins, rng);
  bState.roundWinMult = startWin;
  let bonusWin = 0;
  while (bState.spinsLeft > 0 && bState.roundWinMult < game.MAX_WIN_CAP) {
    bState.spinsLeft--;
    const fs = game.spin({ bet: 1, bonusState: bState, rng });
    bonusWin += fs.multiplierWin;
  }
  return bonusWin;
}

for (let i = 0; i < BASE_SPINS; i++) {
  const res = game.spin({ bet: 1, rng });
  totalWagered += res.wager;
  baseReturned += res.multiplierWin;
  if (res.multiplierWin > 0) hits++;

  let roundWin = res.multiplierWin;
  if (res.triggeredBonus) {
    if (res.triggeredBonus.mode === 'autopsy') autopsyCount++;
    else if (res.triggeredBonus.mode === 'lobotomy') lobotomyCount++;
    else if (res.triggeredBonus.mode === 'mental') mentalCount++;

    const fsWin = runFreeSpins(res.triggeredBonus.mode, res.triggeredBonus.extraSpins, roundWin);
    fsReturned += fsWin;
    roundWin += fsWin;
  }
  if (roundWin > maxBaseRoundWin) maxBaseRoundWin = roundWin;
}

const totalTriggers = autopsyCount + lobotomyCount + mentalCount;
const baseRtp = (baseReturned / totalWagered) * 100;
const fsRtp = (fsReturned / totalWagered) * 100;

console.log(`=== Mental Base Game Simulation (${BASE_SPINS.toLocaleString()} spins) ===`);
console.log(`  Base Game RTP:   ${baseRtp.toFixed(2)}%`);
console.log(`  Free Spins RTP:  ${fsRtp.toFixed(2)}%`);
console.log(`  TOTAL RTP:       ${(baseRtp + fsRtp).toFixed(2)}%  (Real Mental target: ~96.08%)`);
console.log(`  Hit Rate:        ${((hits / BASE_SPINS) * 100).toFixed(2)}%`);
console.log(`  Any Bonus Freq:  ${totalTriggers > 0 ? `1 in ${Math.round(BASE_SPINS / totalTriggers)}` : 'none'}`);
console.log(`    Autopsy:       ${autopsyCount} | Lobotomy: ${lobotomyCount} | Mental: ${mentalCount}`);
console.log(`  Max Round Win:   ${maxBaseRoundWin.toFixed(2)}x\n`);

console.log(`=== Bonus Buy RTP (${BUY_TRIALS.toLocaleString()} trials each) ===`);
for (const [modeId, target] of [
  ['autopsy', '96.26%'],
  ['lobotomy', '96.17%'],
  ['mental', '96.68%'],
  ['luckyDraw', '96.42%'],
]) {
  const cost = game.BONUS_MODES[modeId].buyCost;
  let wagered = 0;
  let returned = 0;
  let maxBuy = 0;
  let caps = 0;
  for (let i = 0; i < BUY_TRIALS; i++) {
    const res = game.spin({ bet: 1, buyBonus: modeId, rng });
    wagered += res.wager;
    let roundWin = res.multiplierWin;
    if (res.triggeredBonus) {
      roundWin += runFreeSpins(res.triggeredBonus.mode, res.triggeredBonus.extraSpins, roundWin);
    }
    returned += roundWin;
    if (roundWin > maxBuy) maxBuy = roundWin;
    if (roundWin >= game.MAX_WIN_CAP) caps++;
  }
  const rtp = (returned / wagered) * 100;
  console.log(
    `  ${modeId.padEnd(10)} (${String(cost).padStart(4)}x): RTP ${rtp.toFixed(2)}% (target ~${target}) | Max ${maxBuy.toFixed(0)}x | Caps ${caps}`
  );
}
