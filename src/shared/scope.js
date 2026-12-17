import { setScope } from '../lib/drops.js';
import { RECAP_VERSION } from '../lib/sync.js';

const LABEL = { majors: 'Majors', locals: 'Locals' };

export function scopeSwitch() {
  const node = document.createElement('fieldset');
  node.className = 'scope';
  node.setAttribute('aria-label', 'Results shown');
  const options = Object.keys(LABEL).map((scope) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'scope';
    input.dataset.key = `scope-${scope}`;
    input.addEventListener('change', () => setScope(scope));
    const text = document.createElement('span');
    label.append(input, text);
    node.append(label);
    return { scope, input, text };
  });
  return {
    node,
    update(results) {
      // Results synced before locals were supported.
      const needsSync = results.sync.lastSuccessAt && results.version < RECAP_VERSION;
      for (const { scope, input, text } of options) {
        input.checked = results.scope === scope;
        text.textContent =
          scope === 'locals' && needsSync
            ? 'Locals · sync to load'
            : `${LABEL[scope]} (${results[scope].length})`;
      }
    }
  };
}
