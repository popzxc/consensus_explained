// Small DOM/SVG helpers shared by all widgets. No framework — widgets build
// their elements directly and mutate them. Verbose, but there is no hidden
// machinery: what you read is exactly what the browser does.

export const SVG_NS = 'http://www.w3.org/2000/svg';

type Attrs = Record<string, string | number | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  applyAttrs(node, attrs);
  node.append(...children);
  return node;
}

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  applyAttrs(node, attrs);
  node.append(...children);
  return node;
}

function applyAttrs(node: Element, attrs: Attrs): void {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(key, String(value));
  }
}

/** The standard widget chrome: title bar, stage, controls row, footnote. */
export interface Frame {
  stage: HTMLDivElement;
  controls: HTMLDivElement;
  note: HTMLDivElement;
}

export function frame(host: HTMLElement, title: string): Frame {
  const stage = el('div', { class: 'widget-stage' });
  const controls = el('div', { class: 'widget-controls' });
  const note = el('div', { class: 'widget-note' });
  host.append(
    el(
      'div',
      { class: 'widget-titlebar' },
      el('span', {}, el('span', { class: 'dot' }, '● '), title),
      el('span', {}, 'interactive'),
    ),
    stage,
    controls,
    note,
  );
  return { stage, controls, note };
}

export function button(
  label: string,
  onClick: () => void,
  variant?: 'primary' | 'danger',
): HTMLButtonElement {
  const b = el('button', { type: 'button', class: variant ?? '' }, label);
  b.addEventListener('click', onClick);
  return b;
}

export function slider(opts: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string;
  onInput: (v: number) => void;
}): HTMLLabelElement {
  const fmt = opts.format ?? ((v: number) => String(v));
  const value = el('span', { class: 'ctl-value' }, fmt(opts.value));
  const input = el('input', {
    type: 'range',
    min: opts.min,
    max: opts.max,
    step: opts.step,
    value: opts.value,
  });
  input.addEventListener('input', () => {
    const v = Number(input.value);
    value.textContent = fmt(v);
    opts.onInput(v);
  });
  return el('label', { class: 'ctl' }, opts.label, input, value);
}

/** Users with reduced-motion preferences get widgets paused by default. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
