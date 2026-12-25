import { useEffect, useId, useState, type ReactNode } from 'react';
import { PROBE_COLORS } from '../visualization/theme.ts';

/** Slider paired with an exact numeric entry. Values are committed only when in range. */
export function NumberField(p: {
  label: ReactNode; hint?: string; value: number; min: number; max: number; step: number; unit?: string;
  onChange: (x: number) => void; changed?: boolean;
}) {
  const id = useId();
  const digits = Math.max(0, -Math.floor(Math.log10(p.step) + 1e-9));
  const [text, setText] = useState(p.value.toFixed(digits));
  useEffect(() => setText(String(+p.value.toFixed(digits + 2))), [p.value, digits]);
  const x = Number(text);
  const invalid = text.trim() === '' || !Number.isFinite(x) || x < p.min || x > p.max;
  return (
    <div className={`field ${p.changed ? 'changed' : ''}`}>
      <div className="field-head">
        <label htmlFor={id}>{p.label}</label>
        <input
          className="num" type="number" aria-label={typeof p.label === 'string' ? `${p.label}, exact value` : 'exact value'}
          min={p.min} max={p.max} step="any" value={text} aria-invalid={invalid}
          onChange={(e) => {
            setText(e.target.value);
            const y = Number(e.target.value);
            if (e.target.value.trim() !== '' && y >= p.min && y <= p.max) p.onChange(y);
          }}
          onBlur={() => invalid && setText(String(p.value))}
        />
      </div>
      <input id={id} type="range" min={p.min} max={p.max} step={p.step} value={p.value}
        style={{ '--f': `${((p.value - p.min) / (p.max - p.min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => p.onChange(Number(e.target.value))} />
      {invalid ? <p className="hint bad">Enter a value from {p.min} to {p.max}.</p> : p.hint && <p className="hint">{p.hint}</p>}
    </div>
  );
}

export function Segmented<T extends string>(p: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="segmented">
      <legend className="sr">{p.label}</legend>
      {p.options.map(([v, text]) => (
        <label key={v}>
          <input type="radio" name={name} checked={p.value === v} onChange={() => p.onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function ProbeGlyph({ slot, size = 12 }: { slot: number; size?: number }) {
  const c = PROBE_COLORS[slot];
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 12 12" aria-hidden="true">
      {slot === 0 && <circle cx="6" cy="6" r="5" fill={c} />}
      {slot === 1 && <rect x="1.5" y="1.5" width="9" height="9" fill={c} />}
      {slot === 2 && <path d="M6 1 11.5 11H.5Z" fill={c} />}
      {slot === 3 && <path d="M6 0 12 6 6 12 0 6Z" fill={c} />}
    </svg>
  );
}

export function Icon({ d }: { d: string }) {
  return <svg className="icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={d} /></svg>;
}
