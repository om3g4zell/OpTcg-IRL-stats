import { animateRing } from '../shared/ring.js';
import { getResults, onResultsChange, setScope } from '../lib/drops.js';
import { bestStores, byStore, formatPlacement, tally, TYPE_LABEL, winRate, formatPct, formatRecord } from '../lib/stats.js';
import { season } from './model.js';
import { drawMap } from './map.js';

const $ = (selector) => document.querySelector(selector);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const num = (n, label, plural = label + 's') => n + ' ' + (n === 1 ? label : plural);
function graphic(width, height, label) {
  const canvas = el('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  return canvas;
}
let stopRing;
function ring(results, value, caption) {
  const wrap = el('div', null, 'ring');
  const canvas = graphic(1000, 1000, value + ' ' + caption);
  stopRing = animateRing(wrap, canvas, results);
  const center = el('div');
  center.append(el('b', value), el('span', caption));
  wrap.append(canvas, center);
  return wrap;
}
function cityMap(cities) {
  const wrap = el('div');
  const terrain = el('div', null, 'terrain');
  const canvas = graphic(1800, 1220, 'Tournament cities');
  terrain.append(canvas);
  drawMap(canvas, cities).forEach(([x, y], i) => {
    const ping = el('span', null, 'ping');
    ping.style.left = x + '%';
    ping.style.top = y + '%';
    ping.style.animationDelay = 0.2 + i * Math.min(0.32, 4 / cities.length) + 's';
    terrain.append(ping);
  });
  const details = el('details');
  details.append(
    el('summary', 'All stops'),
    el('p', cities.map((c) => c.city + ' · ' + c.count).join('   /   '))
  );
  wrap.append(terrain, details);
  return wrap;
}
function bars(data) {
  const wrap = el('div');
  const chart = el('div', null, 'chart');
  for (const r of data.rounds) {
    const rate = Math.round((100 * r.wins) / r.games);
    const bar = el('div', null, r === data.strongest ? 'bar best' : 'bar');
    bar.style.height = rate + '%';
    bar.title = num(r.wins, 'win') + ' in ' + num(r.games, 'game');
    bar.setAttribute('aria-label', 'Round ' + r.number + ', ' + bar.title);
    bar.append(el('span', rate + '%'), el('small', 'R' + r.number));
    chart.append(bar);
  }
  wrap.append(chart, el('small', 'Win rate by round · Byes excluded'));
  return wrap;
}
function results(best) {
  const wrap = el('div');
  for (const { event: e, record } of best) {
    const row = el('div', null, 'result');
    const info = el('div', e.city || e.name);
    info.append(el('span', TYPE_LABEL[e.type] || e.type, 'tag ' + e.type));
    row.title = e.name + ' · ' + e.date;
    row.append(el('strong', formatPlacement(e)), info, el('b', record));
    wrap.append(row);
  }
  return wrap;
}

function storeList(stores, showRate) {
  const wrap = el('div');
  for (const store of stores.slice(0, 4)) {
    const row = el('div', null, 'result');
    const info = el('div', store.label);
    info.append(el('span', num(store.count, 'event'), 'tag'));
    if (showRate) row.append(el('strong', formatPct(store.rate)));
    row.append(info, el('b', formatRecord(store)));
    wrap.append(row);
  }
  return wrap;
}
function storesPage(events) {
  const stores = byStore(events);
  const wins = events.filter((e) => e.rank === 1).length;
  let copy = 'You played ' + num(tally(events).games, 'game') + ' at locals.';
  if (stores.length > 1 && stores[0].count > stores[1].count)
    copy += ' Your most visited store was ' + stores[0].label + '.';
  if (wins) copy += ' You finished first ' + (wins === 1 ? 'once' : num(wins, 'time')) + '.';
  return {
    tag: 'Your stores',
    first: num(events.length, 'local') + '.',
    second: num(stores.length, 'store') + '.',
    copy,
    art: () => storeList(stores)
  };
}

function story({ majors, locals }) {
  const label = (pages, name) =>
    majors.length && locals.length ? pages.map((p) => ({ ...p, tag: name + ' · ' + p.tag })) : pages;
  const localPages = locals.length ? [storesPage(locals), ...chapters(locals, 'locals')] : [];
  return [
    ...label(majors.length ? chapters(majors, 'majors') : [], 'Majors'),
    ...label(localPages, 'Locals')
  ];
}

function chapters(events, scope) {
  const d = season(events);
  const { cities, countries, strongest, averageLoss, total, best } = d;
  const pages = [];
  if (cities.length) {
    const top = cities.slice().sort((a, b) => b.count - a.count)[0];
    let copy = 'You played ' + num(total.games, 'game') + ' across ' + num(events.length, 'event') + '.';
    if (top.count > 1) copy += ' ' + top.count + ' events took place in ' + top.city + '.';
    if (d.missing) copy += ' The map omits ' + num(d.missing, 'event') + ' without a verified city.';
    pages.push({
      tag: 'Your season',
      first: num(cities.length, 'city', 'cities') + '.',
      second: num(countries, 'country', 'countries') + '.',
      copy,
      art: () => cityMap(cities),
      map: true
    });
  }
  if (d.rounds.length) {
    const copy = strongest
      ? 'You won ' +
        strongest.wins +
        ' of ' +
        strongest.games +
        ' games in round ' +
        strongest.number +
        '. Only rounds played at least three times qualify.'
      : 'Each bar shows your win rate in the games you played that round.';
    pages.push({
      tag: 'Round by round',
      first: strongest ? 'Round ' + strongest.number : 'Your rounds',
      second: strongest ? 'stood out.' : 'in detail.',
      copy:
        copy +
        (averageLoss === null ? '' : ' Your average loss came in round ' + averageLoss.toFixed(1) + '.'),
      art: () => bars(d),
      accent: true
    });
  }
  const stores = scope === 'locals' ? bestStores(events, 3) : [];
  if (stores.length) {
    pages.push({
      tag: 'Best stores',
      first: formatPct(stores[0].rate) + ' wins',
      second: 'at ' + stores[0].label + '.',
      copy: formatRecord(stores[0]) + ' across ' + num(stores[0].count, 'event') + '.',
      art: () => storeList(stores, true)
    });
  }
  if (scope === 'majors' && best.length) {
    const lead = best[0].event;
    pages.push({
      tag: 'Best results',
      first: lead.rank ? formatPlacement(lead) + (lead.registered > 0 ? '' : ' place') : 'Your best',
      second: lead.rank ? 'in ' + (lead.city || 'the standings') + '.' : 'records.',
      copy: lead.name + ' · ' + best[0].record,
      art: () => results(best)
    });
  }
  if (!total.games) {
    pages.push({
      tag: 'Season in review',
      first: num(events.length, 'event') + '.',
      second: 'No games yet.',
      copy: 'Byes do not count toward your record or win rate.',
      art: () => el('p', 'No completed games to show.')
    });
    return pages;
  }
  pages.push({
    tag: 'Season in review',
    first: num(total.w, 'win') + '.',
    second: num(total.l, 'loss', 'losses') + '.',
    copy:
      formatRecord(total) +
      ' across ' +
      num(events.length, 'event') +
      '. Long marks are wins, short marks are losses.' +
      (total.d ? ' Medium marks are draws.' : ''),
    art: () => ring(d.results, formatPct(winRate(total)), scope === 'locals' ? 'Win rate at locals' : 'Season win rate'),
    cardScope: scope
  });
  return pages;
}
let pages = [],
  index = 0;
function show(i) {
  stopRing?.();
  stopRing = null;
  window.scrollTo(0, 0);
  index = Math.max(0, Math.min(i, pages.length - 1));
  const page = pages[index];
  const section = el('section');
  const h = el('h1');
  h.append(page.first, el('br'), el(page.accent ? 'em' : 'span', page.second));
  section.append(el('span', page.tag, 'tag'), h, el('p', page.copy));
  if (page.cardScope) {
    const link = el('a', 'Make recap card', 'action');
    link.href = '../card/card.html' + location.search;
    link.onclick = async (e) => {
      e.preventDefault();
      await setScope(page.cardScope).catch(() => {});
      location.href = link.href;
    };
    section.append(link);
  }
  const aside = el('aside', null, page.map ? 'map' : '');
  aside.append(page.art());
  $('article').replaceChildren(section, aside);
  $('nav')
    .querySelectorAll('button')
    .forEach((button, j) => {
      button.classList.toggle('filled', j <= index);
      button.setAttribute('aria-current', index === j ? 'step' : 'false');
    });
  $('#back').disabled = index === 0;
  $('#next').textContent = index === pages.length - 1 ? 'Replay ↻' : 'Next →';
  $('#count').textContent = index + 1 + ' / ' + pages.length;
}
function update(recap) {
  $('#season').textContent = [recap.playerName, recap.year].filter(Boolean).join(' · ');
  pages = story(recap);
  $('footer').hidden = !pages.length;
  $('nav').replaceChildren(
    ...pages.map((p, i) => {
      const btn = el('button');
      btn.setAttribute('aria-label', p.tag);
      btn.title = p.tag;
      btn.onclick = () => show(i);
      return btn;
    })
  );
  if (!pages.length) {
    stopRing?.();
    stopRing = null;
    $('article').replaceChildren(
      el('h1', 'No events yet.'),
      el('p', 'Sync your results or restore an event in My stats.')
    );
    return;
  }
  show(index);
}
$('#back').onclick = () => show(index - 1);
$('#next').onclick = () => show((index + 1) % pages.length);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) return $('#exit').click();
  if (!pages.length || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowRight') show(index + 1);
  if (e.key === 'ArrowLeft') show(index - 1);
});
onResultsChange(update);
update(await getResults());
