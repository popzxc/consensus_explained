// Widget registry. A chapter drops <W kind="..." /> into its MDX; the chapter
// layout calls hydrateWidgets() once and every placeholder comes alive.
//
// Entries are dynamic imports so each chapter's page only downloads the
// widgets it embeds — the BLS cryptography bundle (chapter 5) in particular
// should never ride along on a chapter about message passing.

const REGISTRY: Record<string, () => Promise<(host: HTMLElement) => void>> = {
  generals: () => import('./generals').then((m) => m.initGenerals),
  quorum: () => import('./quorum').then((m) => m.initQuorum),
  'fork-puzzle': () => import('./forkPuzzle').then((m) => m.initForkPuzzle),
  simplex: () => import('./simplex/widget').then((m) => m.initSimplex),
  'bls-playground': () => import('./blsPlayground').then((m) => m.initBlsPlayground),
  certificate: () => import('./certificate').then((m) => m.initCertificate),
  threshold: () => import('./threshold').then((m) => m.initThreshold),
};

export function hydrateWidgets(): void {
  for (const host of document.querySelectorAll<HTMLElement>('[data-widget]')) {
    const kind = host.dataset['widget']!;
    const load = REGISTRY[kind];
    if (!load) {
      host.textContent = `unknown widget: ${kind}`;
      continue;
    }
    load()
      .then((init) => init(host))
      .catch((err) => {
        host.textContent = `widget "${kind}" failed to start — see console`;
        console.error(`widget ${kind}:`, err);
      });
  }
}
