import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export type Option<T extends string> = readonly [value: T, name: string, note?: string];

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly Option<T>[]; onChange: (v: T) => void }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: '', at: 0 });
  const current = Math.max(0, options.findIndex(([v]) => v === value));

  const show = () => {
    const { bottom, top } = root.current!.getBoundingClientRect();
    setUp(innerHeight - bottom < 260 && top > innerHeight - bottom);
    setActive(current);
    setOpen(true);
  };
  const choose = (i: number) => { setOpen(false); if (options[i][0] !== value) onChange(options[i][0]); };
  useEffect(() => { if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [open, active, id]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const move: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (open) { e.preventDefault(); setOpen(false); } return; }
    if (e.key === 'Enter' || (e.key === ' ' && !typed.current.text)) { e.preventDefault(); if (open) choose(active); else show(); return; }
    if (e.key in move) { e.preventDefault(); if (open) setActive(move[e.key]); else show(); return; }
    if (e.key.length !== 1) return;
    e.preventDefault();
    typed.current = { text: (e.timeStamp - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: e.timeStamp };
    const hit = options.findIndex(([, name]) => name.toLowerCase().startsWith(typed.current.text));
    if (!open) show();
    if (hit >= 0) setActive(hit);
  };

  return (
    <div className={`select ${open ? 'open' : ''} ${up ? 'up' : ''}`} ref={root}>
      <button type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown}
        onBlur={() => { setOpen(false); typed.current.text = ''; }}>
        <span>{options[current]?.[1]}</span>
      </button>
      {open && (
        <ul id={id} role="listbox" aria-label={label} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
          {options.map(([v, name, note], i) => (
            <li key={v} id={`${id}-${i}`} role="option" aria-selected={i === current} className={i === active ? 'active' : ''}
              onPointerMove={() => setActive(i)} onClick={() => choose(i)}><b>{name}</b>{note && <small>{note}</small>}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
