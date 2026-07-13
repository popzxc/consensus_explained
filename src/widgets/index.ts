// Widget registry. A chapter drops <W kind="..." /> into its MDX; the chapter
// layout calls hydrateWidgets() once and every placeholder comes alive.
//
// Entries are dynamic imports so each chapter's page only downloads the
// widgets it embeds — the BLS cryptography bundle (chapter 5) in particular
// should never ride along on a chapter about message passing.

const REGISTRY: Record<string, () => Promise<(host: HTMLElement) => void>> = {
  'promise-machine': () => import('./promiseMachine').then((m) => m.initPromiseMachine),
  generals: () => import('./generals').then((m) => m.initGenerals),
  lineage: () => import('./lineage').then((m) => m.initLineage),
  'bft-designer': () => import('./bftDesigner').then((m) => m.initBftDesigner),
  quorum: () => import('./quorum').then((m) => m.initQuorum),
  'fork-puzzle': () => import('./forkPuzzle').then((m) => m.initForkPuzzle),
  simplex: () => import('./simplex/widget').then((m) => m.initSimplex),
  'bls-playground': () => import('./blsPlayground').then((m) => m.initBlsPlayground),
  'crate-map': () => import('./crateMap').then((m) => m.initCrateMap),
  'bug-sorter': () => import('./bugSorter').then((m) => m.initBugSorter),
  'chaos-anatomy': () => import('./chaosAnatomy').then((m) => m.initChaosAnatomy),
  'epoch-stepper': () => import('./epochStepper').then((m) => m.initEpochStepper),
  'registry-modes': () => import('./registryModes').then((m) => m.initRegistryModes),
  'stuck-chain': () => import('./stuckChain').then((m) => m.initStuckChain),
  'test-ladder': () => import('./testLadder').then((m) => m.initTestLadder),
  'overlay-tree': () => import('./overlayTree').then((m) => m.initOverlayTree),
  'triage-deck': () => import('./triageDeck').then((m) => m.initTriageDeck),
  'fork-drill': () => import('./forkDrill').then((m) => m.initForkDrill),
  'trust-ladder': () => import('./trustLadder').then((m) => m.initTrustLadder),
  'verify-stepper': () => import('./verifyStepper').then((m) => m.initVerifyStepper),
  'seam-stack': () => import('./seamStack').then((m) => m.initSeamStack),
  determinism: () => import('./determinism').then((m) => m.initDeterminism),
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
