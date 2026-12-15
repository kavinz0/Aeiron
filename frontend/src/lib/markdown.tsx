import { Fragment, type ReactNode } from "react";

/** Small, safe Markdown subset for notebook entries: headings, paragraphs, lists, code blocks, bold, inline code, http(s) links.
 * Builds React elements, never HTML strings, so user text cannot inject markup. */
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/g;

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, i = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const t = m[0], k = `${key}-${i++}`;
    if (t.startsWith("**")) out.push(<strong key={k} className="font-medium text-text">{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k} className="num rounded bg-surface-2 px-1 text-[0.92em]">{t.slice(1, -1)}</code>);
    else out.push(<a key={k} href={m[2]} target="_blank" rel="noreferrer" className="text-accent-ink underline-offset-2 hover:underline">{t.slice(1, t.indexOf("]"))}</a>);
    last = m.index! + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i], k = `b${i}`;
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) body.push(lines[i]);
      i++;
      blocks.push(<pre key={k} className="num overflow-x-auto rounded-[var(--radius-control)] bg-surface-2 p-3 text-[12px] text-text-2">{body.join("\n")}</pre>);
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(l);
    if (h) {
      const cls = ["text-[18px]", "text-[15px]", "text-[13px]"][h[1].length - 1];
      const Tag = (["h2", "h3", "h4"] as const)[h[1].length - 1];
      blocks.push(<Tag key={k} className={`${cls} mt-4 font-medium text-text first:mt-0`}>{inline(h[2], k)}</Tag>);
      i++;
      continue;
    }
    const ordered = /^\d+\.\s/.test(l);
    if (ordered || /^[-*]\s/.test(l)) {
      const items: string[] = [];
      const re = ordered ? /^\d+\.\s+(.*)$/ : /^[-*]\s+(.*)$/;
      for (let m; i < lines.length && (m = re.exec(lines[i])); i++) items.push(m[1]);
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={k} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>{items.map((t, j) => <li key={j}>{inline(t, `${k}-${j}`)}</li>)}</List>);
      continue;
    }
    const para: string[] = [];
    for (; i < lines.length && lines[i].trim() && !/^(#{1,3}\s|[-*]\s|\d+\.\s|```)/.test(lines[i]); i++) para.push(lines[i]);
    blocks.push(<p key={k}>{para.map((t, j) => <Fragment key={j}>{j > 0 && <br />}{inline(t, `${k}-${j}`)}</Fragment>)}</p>);
  }
  return <div className="space-y-3 text-[14px] leading-relaxed text-text-2 [overflow-wrap:anywhere]">{blocks}</div>;
}
