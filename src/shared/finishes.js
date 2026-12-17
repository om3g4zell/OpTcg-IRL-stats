import { finishCounts } from '../lib/stats.js';

export function finishSummary(events) {
  const summary = document.createElement('div');
  summary.className = 'finishes card';
  for (const { label, range, count } of finishCounts(events)) {
    const item = document.createElement('div');
    const places = (range.includes('–') ? 'Places ' : 'Place ') + range;
    item.title = places;
    const value = document.createElement('strong');
    value.textContent = String(count);
    const name = document.createElement('span');
    name.textContent = label;
    const detail = document.createElement('small');
    detail.textContent = places;
    item.append(value, name, detail);
    summary.append(item);
  }
  return summary;
}
