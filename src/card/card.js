import { getResults, onResultsChange, selectPeriod } from '../lib/drops.js';
import { cardPdf } from './pdf.js';
import { TYPE_LABEL } from '../lib/stats.js';
import { renderCard, describeCard, cropBackground } from './render-card.js';

const DOWNLOAD_URL_LIFETIME_MS = 10000;

const canvas = document.getElementById('card-canvas');
const nameInput = document.getElementById('card-name');
const downloadButton = document.getElementById('download-png');
const copyButton = document.getElementById('copy-image');
const statusLine = document.getElementById('export-status');

const fileInput = document.getElementById('background-file');
const choose = document.getElementById('choose-background');
const reset = document.getElementById('reset-background');
const pdfButton = document.getElementById('download-pdf');
const picker = document.getElementById('card-scope');
const query = new URLSearchParams(location.search);
const yearPicker = document.getElementById('card-year');
const backLink = document.querySelector('a[href="../stats/stats.html"]');
const filter = query.get('type');
let allResults;
let preferredScope;
let background = null;
let recap = null;
let nameEdited = false;
let latestRender = Promise.resolve();

function cardYear() {
  return recap?.year ?? new Date().getFullYear();
}

function fileName(format) {
  return ['recap', cardYear(), picker.value].join('-') + '.' + format;
}

function render() {
  const scope = picker.value;
  const combined = scope === 'combined';
  const events = combined ? [...recap.majors, ...recap.locals] :
    scope === 'filtered' ? recap.majors.filter(e => e.type === filter) : recap[scope] ?? [];
  const label = combined ? 'Majors + Locals' : scope === 'filtered' ? TYPE_LABEL[filter] :
    scope === 'locals' ? 'Locals' : 'Majors';
  const input = { playerName: nameInput.value, year: cardYear(), events, label, combined, background };
  pdfButton.disabled = copyButton.disabled = downloadButton.disabled = !events.length;
  canvas.setAttribute('aria-label', describeCard(input));
  latestRender = renderCard(canvas, input);
}

function applyRecap(next) {
  allResults = next;
  const years = [...new Set(next.years)].sort((a, b) => b - a);
  const preferredYear = yearPicker.value || query.get('year') || 'all';
  yearPicker.replaceChildren(new Option('All years', 'all'),
    ...years.map(year => new Option(String(year), String(year))));
  if (years.includes(Number(preferredYear))) yearPicker.value = preferredYear;
  applyYear();
}

function applyYear() {
  const period = Number(yearPicker.value) || 'all';
  recap = selectPeriod(allResults, period);
  backLink.search = '?year=' + period;
  const url = new URL(location.href);
  url.searchParams.set('year', period);
  history.replaceState(null, '', url);
  const filtered = recap.majors.filter(e => e.type === filter);
  preferredScope ??= filtered.length ? 'filtered' : recap.scope;
  const options = [
    ['majors', 'Majors', recap.majors.length],
    ['locals', 'Locals', recap.locals.length],
    ['combined', 'Majors + Locals', recap.majors.length + recap.locals.length]
  ];
  if (filtered.length) options.push(['filtered', TYPE_LABEL[filter], filtered.length]);
  picker.replaceChildren(...options.map(([key, title, count]) => {
    const option = new Option(title + ' (' + count + ')', key);
    option.disabled = !count;
    return option;
  }));
  picker.value = options.find(([key,,count]) => key === preferredScope && count)?.[0]
    ?? options.find(([,,count]) => count)?.[0] ?? 'combined';
  clearStatus();
  if (!nameEdited) nameInput.value = recap?.playerName ?? '';
  render();
}

function showStatus(kind, text) {
  const icon = document
    .getElementById(kind === 'done' ? 'icon-done' : 'icon-problem')
    .content.cloneNode(true);
  const message = document.createElement('span');
  message.textContent = text;
  statusLine.dataset.kind = kind;
  statusLine.replaceChildren(icon, message);
}

function clearStatus() {
  delete statusLine.dataset.kind;
  statusLine.replaceChildren();
}

async function cardBlob() {
  await latestRender;
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The card could not be encoded as a PNG.'))),
      'image/png'
    );
  });
}

async function downloadCard(format) {
  clearStatus();
  try {
    await latestRender;
    const filename = fileName(format);
    const url = URL.createObjectURL(format === 'pdf' ? cardPdf(canvas) : await cardBlob());
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
    showStatus('done', `Saved ${filename}`);
  } catch (error) {
    console.warn(error);
    showStatus('problem', 'Couldn’t export the card. Try again.');
  }
}

async function copyCard() {
  clearStatus();
  try {
    const blob = await cardBlob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showStatus('done', 'Copied to clipboard');
  } catch (error) {
    console.warn(error);
    showStatus('problem', 'Couldn’t copy the image. Use Download PNG instead.');
  }
}

function setBackground(next) {
  background?.close();
  background = next;
  reset.disabled = !next;
  choose.textContent = next ? 'Change background' : 'Choose background';
  clearStatus();
  render();
}

choose.addEventListener('click', () => fileInput.click());
reset.addEventListener('click', () => setBackground(null));
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    showStatus('problem', 'Choose a JPG, PNG or WebP image.');
    return;
  }
  choose.disabled = reset.disabled = pdfButton.disabled = copyButton.disabled = downloadButton.disabled = true;
  statusLine.textContent = 'Loading background…';
  let source;
  try {
    source = await createImageBitmap(file);
    setBackground(cropBackground(source));
  } catch {
    showStatus('problem', 'Could not open that image. Try a smaller JPG, PNG or WebP.');
  } finally {
    source?.close();
    choose.disabled = false;
    render();
    reset.disabled = !background;
  }
});

nameInput.addEventListener('input', () => {
  nameEdited = true;
  clearStatus();
  render();
});
yearPicker.addEventListener('change', applyYear);
picker.addEventListener('change', () => { preferredScope = picker.value; clearStatus(); render(); });
pdfButton.addEventListener('click', () => downloadCard('pdf'));
downloadButton.addEventListener('click', () => downloadCard('png'));
copyButton.addEventListener('click', copyCard);
onResultsChange(applyRecap, 'all');
const initial = await getResults('all');
if (!allResults) applyRecap(initial);
