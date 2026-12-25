/** Unavailable values are shown as a dash, never as zero. */
export const fixed = (x: number | null | undefined, digits = 2): string =>
  x == null || !Number.isFinite(x) ? '–' : x.toFixed(digits);
export const percent = (x: number): string => `${(100 * x).toFixed(1)}%`;

export function download(name: string, data: string | Blob, type = 'application/json'): void {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
