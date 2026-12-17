import { artwork } from './art.js';
import { isLocal } from '../lib/classify.js';
import {
  finishCounts,
  tally,
  winRate,
  formatPct,
  formatRecord,
  bestRecords,
  bestStores,
  shortName,
  formatPlacement
} from '../lib/stats.js';

export const CARD_WIDTH = 2400;
export const CARD_HEIGHT = 1350;

const CARD_TYPE = {
  regional: 'Regional',
  large_event: '64+ players',
  treasure_cup: 'Treasure Cup',
  store_championship: 'Store Champ.',
  championship_finals: 'Finals',
  extra_grand_battle: 'Grand Battle',
  lcq: 'LCQ',
  flame_flame: 'Flame-Flame'
};
const headerCache = new WeakMap();
const latestRequest = new WeakMap();

export async function renderCard(canvas, input) {
  const request = {};
  latestRequest.set(canvas, request);
  const card = cardModel(input);
  await document.fonts?.ready;
  if (latestRequest.get(canvas) !== request) return false;
  const cached = headerCache.get(canvas);
  if (cached && cached.events === input.events && cached.year === input.year && cached.background === input.background) {
    cached.drawHeading(card.heading);
    return true;
  }
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const drawHeading = drawCard(canvas.getContext('2d'), card, input.background);
  headerCache.set(canvas, { events: input.events, year: input.year, background: input.background, drawHeading });
  return true;
}

export function describeCard(input) {
  const card = cardModel(input);
  const subject = card.name
    ? `Recap card for ${card.name}, ${card.recapTitle}`
    : `Recap card, ${card.recapTitle}`;
  if (card.games === 0) return `${subject}: no games played yet.`;
  const events = `${card.eventCount} ${card.eventCount === 1 ? 'event' : 'events'}`;
  const best = card.best
    .map((result) => `${result.record} at ${result.name}${result.rank ? ` (${result.rank})` : ''}`)
    .join('; ');
  const bestText = best ? ` ${card.combined ? 'Results by category' : card.isLocals ? 'Best stores' : bestTitle(card.best.length)}: ${best}.` : '';
  const finishes = card.finishes.map(({ label, count }) => `${label}: ${count}`).join(', ');
  return `${subject}: ${card.winRate} win rate, ${card.record} record over ${events}${card.isLocals ? ' at locals' : ''}. ${finishes}.${bestText}`;
}

function cardModel({ playerName, year, events, label, combined }) {
  const played = (events ?? [])
    .filter((event) => event.rounds?.length > 0)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const totals = tally(played);
  const name = (playerName ?? '').trim();
  const cardYear = year ?? (Number((played[0]?.date ?? '').slice(0, 4)) || new Date().getFullYear());
  const period = cardYear === 'all' ? 'All years' : String(cardYear);
  const recapTitle = period + ' Recap';
  const eventCount = played.length;
  const record = formatRecord(totals);
  const isLocals = !combined && played.some(isLocal);
  const breakdown = [false, true].map(local => {
    const group = played.filter(e => isLocal(e) === local);
    const stats = tally(group);
    return { name: group.length + (group.length === 1 ? ' event' : ' events') + ' · ' + stats.games + ' matches',
      tag: local ? 'Locals' : 'Majors', rank: formatPct(winRate(stats)), record: formatRecord(stats) };
  });
  return {
    name,
    recapTitle,
    caption: period + ' · ' + (label || (isLocals ? 'Locals' : 'Majors')),
    combined,
    heading: name || recapTitle,
    winRate: formatPct(winRate(totals)),
    record,
    games: totals.games,
    eventCount,
    isLocals,
    finishes: combined ? [] : finishCounts(played),
    rounds: played.map((event) => event.rounds),
    best: combined ? breakdown : isLocals ? bestStores(played, 3).map(storeResult) : bestRecords(played, 3)
      .filter((result) => result.w + result.l + result.d > 0)
      .map((result) => ({
        city: result.event.city,
        type: result.event.type,
        record: result.record,
        rank: formatPlacement(result.event),
        name: shortName(result.event.name, result.event.city)
      }))
  };
}

function storeResult(store) {
  return {
    tag: `${store.count} ${store.count === 1 ? 'event' : 'events'}`,
    record: formatRecord(store),
    rank: formatPct(store.rate),
    name: store.label
  };
}

function bestTitle(count) {
  return count === 1 ? 'Best result' : 'Best results';
}

export function cropBackground(image) {
  const width = Math.max(1, Math.round(Math.min(CARD_WIDTH, image.width, image.height * 16 / 9)));
  const height = Math.max(1, Math.round(width * CARD_HEIGHT / CARD_WIDTH));
  const surface = new OffscreenCanvas(width, height);
  const ratio = Math.max(width / image.width, height / image.height);
  const w = image.width * ratio;
  const h = image.height * ratio;
  surface.getContext('2d').drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  return surface.transferToImageBitmap();
}

function drawCard(ctx, card, background) {
  ctx.scale(2, 2);
  const ink = '#fafafa',
    muted = '#b5b5b5';
  function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function text(value, x, y, size, width, color = ink, weight = 600, align = 'left') {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.letterSpacing = size > 45 ? '-2px' : '0px';
    let label = String(value);
    if (ctx.measureText(label).width > width) {
      const letters = Array.from(label);
      while (letters.length && ctx.measureText(letters.join('') + '…').width > width) letters.pop();
      label = letters.join('') + '…';
    }
    ctx.fillText(label, x, y);
  }
  box(0, 0, 1200, 675, 0, '#0c0c0c');
  if (background) {
    ctx.drawImage(background, 0, 0, 1200, 675);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, 1200, 675);
  } else {
    ctx.save();
    ctx.font = 'bold 6px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.letterSpacing = '0px';
    ctx.scale(3.05 / ctx.measureText('M').width, 1);
    const artGradient = ctx.createLinearGradient(0, 0, 0, 505);
    artGradient.addColorStop(0, '#404040');
    artGradient.addColorStop(0.42, '#ababab');
    artGradient.addColorStop(0.78, '#787878');
    artGradient.addColorStop(1, '#78787800');
    ctx.fillStyle = artGradient;
    artwork.forEach((row, i) => ctx.fillText(row, -224, -71 + i * 4.8));
    ctx.restore();
  }
  const shade = ctx.createRadialGradient(278, 355, 72, 278, 355, 208);
  shade.addColorStop(0, '#090909df');
  shade.addColorStop(1, '#09090900');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 550, 675);

  for (const [x, y] of [
    [48, 45],
    [65, 45],
    [48, 62],
    [65, 62]
  ])
    box(x, y, 14, 14, 3, ink);
  box(68, 65, 8, 8, 1, '#0c0c0c');
  text('Recap', 92, 72, 34, 180);
  text(card.caption, 206, 71, 24, 700, muted);
  const games = card.rounds.flat().filter((r) => r !== 'B');
  ctx.save();
  ctx.translate(280, 354);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.min(9, 690 / Math.max(1, games.length));
  for (const code of games) {
    ctx.strokeStyle = code === 'W' ? ink : code === 'D' ? '#bcbcbc' : '#777777';
    ctx.beginPath();
    ctx.moveTo(0, -190);
    ctx.lineTo(0, code === 'W' ? -222 : code === 'D' ? -214 : -207);
    ctx.stroke();
    ctx.rotate((2 * Math.PI) / games.length);
  }
  ctx.restore();
  text(card.winRate, 280, 369, 88, 358, ink, 700, 'center');
  text('W I N   R A T E', 280, 416, 18, 260, muted, 600, 'center');
  text(
    card.games + ' ' + (card.games === 1 ? 'game' : 'games') + ' played',
    280,
    627,
    23,
    445,
    muted,
    500,
    'center'
  );
  box(548, 102, 632, 549, 35, '#181818e6');
  const strip = new OffscreenCanvas(1232, 180);
  strip.getContext('2d').drawImage(ctx.canvas, 1120, 222, 1232, 180, 0, 0, 1232, 180);
  function drawHeading(heading) {
    ctx.save();
    ctx.drawImage(strip, 560, 111, 616, 90);
    ctx.beginPath();
    ctx.rect(560, 111, 616, 90);
    ctx.clip();
    text(heading, 579, 175, heading.length > 16 ? 36 : 54, 570, ink, 700);
    ctx.restore();
  }
  drawHeading(card.heading);
  text(
    card.record + ' record   ·   ' + card.eventCount + (card.eventCount === 1 ? ' event' : ' events'),
    580,
    228,
    32,
    565,
    muted,
    500
  );
  box(579, 260, 570, 2, 0, '#383838');
  text(card.combined ? 'RESULTS BY CATEGORY' : card.isLocals ? 'BEST STORES' : 'BEST RESULTS', 580, 305, 24, 400, muted);
  if (!card.best.length) text('No games yet', 580, 380, 28, 560, muted);
  card.best.forEach((e, i) => {
    const y = 370 + i * 104;
    const rank = e.rank || '—';
    const rankWidth = rank.includes('/') ? Math.min(196, 60 + rank.length * 13) : 110;
    box(579, y - 33, rankWidth, 45, 23, '#383838');
    text(rank, 579 + rankWidth / 2, y - 1, rank.length > 8 ? 24 : 29, rankWidth - 10, ink, 700, 'center');
    const type = e.tag || CARD_TYPE[e.type] || 'Event';
    const x = 592 + rankWidth;
    const width = Math.min(980 - x, type.length * 14 + 42);
    box(x, y - 33, width, 45, 23, '#292929');
    text(type, x + width / 2, y - 2, 25, width - 16, ink, 600, 'center');
    text(e.record, 1148, y, e.record.length > 7 ? 29 : 37, card.combined ? 240 : 156, ink, 700, 'right');
    text(e.name, 580, y + 44, 28, 568, muted, 500);
  });
  return drawHeading;
}
