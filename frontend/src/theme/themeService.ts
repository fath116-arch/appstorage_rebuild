import { ramps, roles, gradients } from './palette';

type RampMap = Record<string, Record<string, string>>;

const decl = (obj: Record<string, string>): string =>
  Object.entries(obj)
    .map(([k, v]) => `--${k}:${v};`)
    .join('');

const rampVars = (map: RampMap): string =>
  Object.entries(map)
    .map(([name, steps]) =>
      Object.entries(steps)
        .map(([step, v]) => `--${name}-${step}:${v};`)
        .join('')
    )
    .join('');

export function buildPaletteCss(): string {
  return (
    `:root{${rampVars(ramps.light)}${decl(roles.light)}${decl(gradients.light)}}` +
    `.dark,[data-theme="dark"]{${rampVars(ramps.dark)}${decl(roles.dark)}${decl(gradients.dark)}}`
  );
}

export function applyPalette(): void {
  let el = document.getElementById('fieldops-palette') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'fieldops-palette';
    document.head.appendChild(el);
  }
  el.textContent = buildPaletteCss();
}
