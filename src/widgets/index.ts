// Widget registry. A chapter drops <W kind="..." /> into its MDX; the chapter
// layout calls hydrateWidgets() once and every placeholder comes alive.

import { initGenerals } from './generals';
import { initQuorum } from './quorum';
import { initForkPuzzle } from './forkPuzzle';
import { initSimplex } from './simplex/widget';

const REGISTRY: Record<string, (host: HTMLElement) => void> = {
  generals: initGenerals,
  quorum: initQuorum,
  'fork-puzzle': initForkPuzzle,
  simplex: initSimplex,
};

export function hydrateWidgets(): void {
  for (const host of document.querySelectorAll<HTMLElement>('[data-widget]')) {
    const kind = host.dataset['widget']!;
    const init = REGISTRY[kind];
    if (!init) {
      host.textContent = `unknown widget: ${kind}`;
      continue;
    }
    try {
      init(host);
    } catch (err) {
      host.textContent = `widget "${kind}" failed to start — see console`;
      console.error(`widget ${kind}:`, err);
    }
  }
}
