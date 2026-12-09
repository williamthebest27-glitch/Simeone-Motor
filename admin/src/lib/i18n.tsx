/* Lingua del pannello per i componenti: t, tp, L, labels… (da i18n-core.ts)
   più useUiLang e tx, che usano React. */
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { ascoltatori, cerca, uiLang, type UiLang } from './i18n-core';

export * from './i18n-core';

const iscrivi = (f: () => void) => { ascoltatori.add(f); return () => { ascoltatori.delete(f); }; };

/** La lingua del pannello; il componente si aggiorna quando cambia. */
export function useUiLang(): UiLang {
  return useSyncExternalStore(iscrivi, uiLang, uiLang);
}

/**
 * Testo con un po' di formattazione: <b>…</b>, <strong>…</strong>, <em>…</em>,
 * <br/> e {nome} sostituito da un pezzo React (es. un link o un grassetto).
 */
export function tx(it: string, vars: Record<string, ReactNode> = {}): ReactNode {
  return ricco(cerca(it), vars, 'x');
}

function ricco(s: string, vars: Record<string, ReactNode>, chiave: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /<(b|strong|em)>([\s\S]*?)<\/\1>|<br\s*\/?>|\{(\w+)\}/g;
  let ultimo = 0;
  let i = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > ultimo) out.push(s.slice(ultimo, m.index));
    const k = `${chiave}.${i++}`;
    if (m[1]) out.push(createElement(m[1], { key: k }, ...ricco(m[2], vars, k)));
    else if (m[3]) out.push(createElement(Fragment, { key: k }, vars[m[3]] ?? m[0]));
    else out.push(createElement('br', { key: k }));
    ultimo = m.index + m[0].length;
  }
  if (ultimo < s.length) out.push(s.slice(ultimo));
  return out;
}
