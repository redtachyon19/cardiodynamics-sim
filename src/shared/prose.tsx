import { useMemo, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export function Eq({ tex, label }: { tex: string; label: string }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: true, throwOnError: true }), [tex]);
  return <div className="eq" role="math" aria-label={label} tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />;
}

export const M = ({ children }: { children: string }) =>
  <span dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { throwOnError: true }) }} />;

export function Table({ head, rows, text = 0 }: { head: ReactNode[]; rows: ReactNode[][]; text?: number }) {
  return (
    <div className="table-wrap"><table className="data">
      <thead><tr>{head.map((h, i) => <th key={i} className={i <= text ? 'text' : ''}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} className={j <= text ? 'text' : ''}>{c}</td>))}</tr>)}</tbody>
    </table></div>
  );
}

export function MethodsPage({ title, sections, children }: { title: string; sections: readonly (readonly [string, string])[]; children: ReactNode }) {
  return (
    <div className="methods page">
      <nav className="toc" aria-label="On this page">
        {sections.map(([id, name]) => <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView()}>{name}</button>)}
      </nav>
      <article className="prose"><h1>{title}</h1>{children}</article>
    </div>
  );
}

export const sci = (x: number) => (x === 0 ? '0' : x.toExponential(1).replace('e', ' × 10^').replace(/\^\+?(-?\d+)/, (_, d: string) => [...d].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])).join('')));
export const order = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(2));
export const signedPercent = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(2)}%`;
