import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';

export function NumberField(p: {
  label: string; hint?: string; value: number; min: number; max: number; step: number; unit?: string;
  onChange: (x: number) => void; changed?: boolean;
}) {
  const id = useId();
  const digits = Math.max(0, -Math.floor(Math.log10(p.step) + 1e-9));
  const [text, setText] = useState(String(p.value));
  useEffect(() => setText(String(+p.value.toFixed(digits + 2))), [p.value, digits]);
  const x = Number(text);
  const invalid = text.trim() === '' || !Number.isFinite(x) || x < p.min || x > p.max;
  return (
    <div className={`field ${p.changed ? 'changed' : ''}`} title={p.hint}>
      <label htmlFor={id}>{p.label}</label>
      <span className="value">
        <input
          className="num" type="number" aria-label={`${p.label}, exact value`} style={{ width: `${Math.max(1, text.length) + 0.2}ch` }}
          min={p.min} max={p.max} step="any" value={text} aria-invalid={invalid}
          onChange={(e) => {
            setText(e.target.value);
            const y = Number(e.target.value);
            if (e.target.value.trim() !== '' && y >= p.min && y <= p.max) p.onChange(y);
          }}
          onBlur={() => invalid && setText(String(p.value))}
        />
        {p.unit && <i>{p.unit}</i>}
      </span>
      <input id={id} type="range" min={p.min} max={p.max} step={p.step} value={p.value}
        style={{ '--f': `${((p.value - p.min) / (p.max - p.min)) * 100}%` } as CSSProperties}
        onChange={(e) => p.onChange(Number(e.target.value))} />
      {invalid ? <p className="hint bad">Enter a value from {p.min} to {p.max}.</p> : p.hint && <p className="hint">{p.hint}</p>}
    </div>
  );
}

export function Choice<T extends string>(p: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{p.label}</legend>
      {p.options.map(([v, text]) => (
        <label key={v}>
          <input type="radio" name={name} checked={p.value === v} onChange={() => p.onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Pick<T extends string>(p: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <label className="field">
      <span>{p.label}</span>
      <select value={p.value} onChange={(e) => p.onChange(e.target.value as T)}>
        {p.options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

export const Reading = ({ label, value, note }: { label: string; value: ReactNode; note?: string }) => (
  <div className="field reading" title={note}><span>{label}</span><output>{value}</output></div>
);

export function Readouts({ items }: { items: [string, ReactNode, string?][] }) {
  return <dl className="readouts">{items.map(([name, value, note]) => <div key={name}><dt title={note}>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
