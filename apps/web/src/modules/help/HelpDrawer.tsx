/**
 * Help assistant drawer (HL1-HL5, ADR-030): a right-hand drawer on every page with Ask (journeys, guided questions,
 * free text) and Browse (the whole knowledge base as a tree down to each workflow step), topic pages with links and
 * live sample-data examples. Everything comes from GET /api/help/index, generated from the docs.
 * @feature HL1 HL3 HL4 HL5
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { HelpAnswer, HelpIndex, HelpTopic, ShowcaseKind } from '@bridge/shared';
import { api, useModule } from '../../api';
import { ErrorNote, ICONS, Icon } from '../../components/ui';

// ── State ───────────────────────────────────────────────────────────────────

type View = { tab: 'ask' } | { tab: 'browse' } | { tab: 'topic'; id: string };
type Message = { id: number; question: string; topic?: string; answer?: HelpAnswer; error?: unknown };

interface HelpState {
  open: boolean;
  view: View;
  openHelp: (topicId?: string) => void;
  close: () => void;
  setView: (v: View) => void;
  messages: Message[];
  setMessages: (fn: (m: Message[]) => Message[]) => void;
}
const HelpContext = createContext<HelpState | null>(null);
export const useHelp = () => useContext(HelpContext);

export function HelpProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ tab: 'ask' });
  const [messages, setMessages] = useState<Message[]>([]);
  const [params, setParams] = useSearchParams();
  const openHelp = useCallback((topicId?: string) => {
    setView(topicId ? { tab: 'topic', id: topicId } : { tab: 'ask' });
    setOpen(true);
  }, []);
  // Deep link: ?help=<topic id> (or ?help=1) opens the drawer.
  useEffect(() => {
    const h = params.get('help');
    if (!h) return;
    openHelp(h === '1' ? undefined : h);
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.delete('help');
      return next;
    }, { replace: true });
  }, [params, setParams, openHelp]);
  const value = useMemo(() => ({ open, view, openHelp, close: () => setOpen(false), setView, messages, setMessages }), [open, view, openHelp, messages]);
  return <HelpContext.Provider value={value}>{children}</HelpContext.Provider>;
}

function useHelpIndex(enabled: boolean) {
  return useQuery({ queryKey: ['help', 'index'], queryFn: () => api.helpIndex(), enabled, staleTime: 30 * 60_000 });
}

// ── Button ──────────────────────────────────────────────────────────────────

export function HelpButton() {
  const on = useModule('help');
  const h = useHelp();
  if (!on || !h) return null;
  return (
    <button className="btn-subtle h-8 gap-1.5 px-2 text-sm" onClick={() => (h.open ? h.close() : h.openHelp())} aria-expanded={h.open} aria-controls="help-drawer">
      <Icon d={ICONS.help} />
      <span className="hidden sm:inline">Help</span>
    </button>
  );
}

// ── Drawer ──────────────────────────────────────────────────────────────────

export function HelpDrawer() {
  const on = useModule('help');
  const h = useHelp();
  const index = useHelpIndex(!!h?.open && on);
  useEffect(() => {
    if (!h?.open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && h.close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [h]);
  if (!on || !h?.open) return null;
  const tab = h.view.tab === 'topic' ? null : h.view.tab;
  return (
    <>
      <div className="fixed inset-0 z-40 bg-[#091e427a] md:hidden" onClick={h.close} aria-hidden="true" />
      <aside id="help-drawer" role="dialog" aria-label="Help" className="animate-slide-left fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-line bg-card shadow-2xl md:w-[440px]">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Icon d={ICONS.help} className="h-5 w-5 text-brand-700" />
          <h2 className="text-[16px] font-semibold text-ink">Help</h2>
          <div className="ml-3 flex rounded-lg bg-raised p-0.5 text-sm" role="tablist">
            {(['ask', 'browse'] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={`rounded-md px-3 py-1 font-medium ${tab === t ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'}`} onClick={() => h.setView({ tab: t })}>
                {t === 'ask' ? 'Ask' : 'Browse'}
              </button>
            ))}
          </div>
          <button className="btn-subtle ml-auto h-8 w-8 px-0" onClick={h.close} aria-label="Close help">✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {index.isLoading ? <p className="p-4 text-sm text-subtle">Loading help…</p> : !index.data ? <div className="p-4"><ErrorNote error={index.error} /></div> : (
            h.view.tab === 'ask' ? <AskView index={index.data} /> : h.view.tab === 'browse' ? <BrowseView index={index.data} /> : <TopicView index={index.data} id={h.view.id} />
          )}
        </div>
      </aside>
    </>
  );
}

// ── Rendering helpers ───────────────────────────────────────────────────────

/** Plain text with "- " list lines and [#topic-id] citations turned into links. */
function RichText({ text, index }: { text: string; index: HelpIndex }) {
  const h = useHelp()!;
  const inline = (line: string, key: number) => {
    const parts = line.split(/(\[#[a-z0-9-]+\])/g);
    return (
      <span key={key}>
        {parts.map((p, i) => {
          const m = p.match(/^\[#([a-z0-9-]+)\]$/);
          const t = m ? index.topics[m[1]!] : undefined;
          return t ? (
            <button key={i} className="mx-0.5 rounded bg-brand-50 px-1 text-xs font-semibold text-brand-800 hover:underline" onClick={() => h.setView({ tab: 'topic', id: t.id })}>{t.title}</button>
          ) : m ? null : <span key={i}>{p}</span>;
        })}
      </span>
    );
  };
  const lines = text.split('\n').filter((l) => l.trim());
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  lines.forEach((l, i) => {
    if (/^\s*[-*]\s+/.test(l)) list.push(<li key={i}>{inline(l.replace(/^\s*[-*]\s+/, ''), i)}</li>);
    else {
      if (list.length) blocks.push(<ul key={`u${i}`} className="list-disc space-y-1 pl-5">{list}</ul>);
      list = [];
      blocks.push(<p key={i}>{inline(l, i)}</p>);
    }
  });
  if (list.length) blocks.push(<ul key="u-end" className="list-disc space-y-1 pl-5">{list}</ul>);
  return <div className="space-y-2 text-sm leading-relaxed text-ink">{blocks}</div>;
}

function Showcase({ kind }: { kind: ShowcaseKind }) {
  const q = useQuery({ queryKey: ['help', 'showcase', kind], queryFn: () => api.helpShowcase(kind).then((r) => r.items), staleTime: 5 * 60_000 });
  if (q.isLoading) return <p className="text-xs text-subtle">Loading examples…</p>;
  if (!q.data?.length) return <p className="text-xs text-subtle">No examples yet.</p>;
  return (
    <ul className="space-y-2">
      {q.data.map((it, i) => {
        const inner = (
          <>
            <span className="block text-sm font-semibold text-ink">{it.title}</span>
            {it.subtitle && <span className="block text-xs text-subtle">{it.subtitle}</span>}
            {it.text && <span className="mt-1 line-clamp-3 block text-xs text-muted">{it.text}</span>}
          </>
        );
        return (
          <li key={i}>
            {it.link ? <Link to={it.link} className="block rounded-lg border border-line p-2.5 hover:border-brand-600">{inner}</Link> : <div className="rounded-lg border border-line p-2.5">{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** A topic: text, where to find it, examples, and what is inside it. */
function TopicBody({ topic: t, index }: { topic: HelpTopic; index: HelpIndex }) {
  const h = useHelp()!;
  const children = t.children.map((id) => index.topics[id]).filter((x): x is HelpTopic => !!x);
  const examples = [t.showcase, ...children.filter((c) => c.kind === 'showcase').map((c) => c.showcase)].filter((k): k is ShowcaseKind => !!k);
  const more = children.filter((c) => c.kind !== 'showcase');
  return (
    <div className="space-y-4">
      {t.status === 'Planned' && <p className="rounded-md bg-raised px-2 py-1 text-xs font-semibold text-muted">Coming later</p>}
      <RichText text={t.text} index={index} />
      {t.links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {t.links.map((l) => <Link key={l.to + l.label} to={l.to} className="btn-subtle btn-sm">Open: {l.label}</Link>)}
        </div>
      )}
      {examples.length > 0 && (
        <div className="space-y-2">
          <p className="overline">See it in the sample data</p>
          {[...new Set(examples)].map((k) => <Showcase key={k} kind={k} />)}
        </div>
      )}
      {more.length > 0 && (
        <div className="space-y-1.5">
          <p className="overline">{t.kind === 'flow' ? 'Each step' : 'More about this'}</p>
          <div className="flex flex-col gap-1">
            {more.map((c) => (
              <button key={c.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-ink hover:bg-raised" onClick={() => h.setView({ tab: 'topic', id: c.id })}>
                <span className="text-brand-700">›</span>
                <span className="flex-1">{c.title}</span>
                {c.status === 'Planned' && <span className="text-[10px] text-subtle">later</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Ask ─────────────────────────────────────────────────────────────────────

let seq = 0;

function AskView({ index }: { index: HelpIndex }) {
  const h = useHelp()!;
  const [journey, setJourney] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const ask = useMutation({
    mutationFn: (question: string) => api.helpAsk(question),
    onMutate: (question) => {
      const id = ++seq;
      h.setMessages((m) => [...m, { id, question }]);
      return { id };
    },
    onSuccess: (answer, _q, ctx) => h.setMessages((m) => m.map((x) => (x.id === ctx?.id ? { ...x, answer } : x))),
    onError: (error, _q, ctx) => h.setMessages((m) => m.map((x) => (x.id === ctx?.id ? { ...x, error } : x))),
  });
  // Braces matter: scrollIntoView returns a Promise in current browsers, and an effect must not return one.
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [h.messages.length, ask.isPending]);

  const journeys = index.topics.journeys?.children.map((id) => index.topics[id]).filter((x): x is HelpTopic => !!x) ?? [];
  const guided = (question: string, topic: string) => h.setMessages((m) => [...m, { id: ++seq, question, topic }]);
  const j = journey ? index.topics[journey] : null;

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1 space-y-4 p-4">
        {h.messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-ink">Hi! Ask me anything about Bridge, or start with what you want to do.</p>
            <div className="grid gap-2">
              {journeys.map((t) => (
                <button key={t.id} className={`rounded-lg border px-3 py-2 text-left text-sm font-medium ${journey === t.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line text-ink hover:border-brand-600'}`} onClick={() => setJourney(journey === t.id ? null : t.id)}>
                  {t.title}
                </button>
              ))}
            </div>
            {j ? (
              <Suggestions items={j.questions.map((qq, i) => ({ q: qq, topic: i === 0 ? j.id : (j.children[i - 1] ?? j.id) }))} onPick={guided} />
            ) : (
              <Suggestions items={index.starters} onPick={guided} />
            )}
          </div>
        )}
        {h.messages.map((m) => (
          <div key={m.id} className="space-y-2">
            <p className="ml-8 rounded-xl rounded-br-sm bg-brand-700 px-3 py-2 text-sm text-white">{m.question}</p>
            <div className="mr-4 rounded-xl rounded-bl-sm border border-line bg-raised/40 p-3">
              {m.topic && index.topics[m.topic] ? (
                <>
                  <p className="mb-2 text-sm font-semibold text-ink">{index.topics[m.topic]!.title}</p>
                  <TopicBody topic={index.topics[m.topic]!} index={index} />
                </>
              ) : m.answer ? (
                <div className="space-y-2">
                  <RichText text={m.answer.answer} index={index} />
                  <p className="text-[11px] text-subtle">
                    {m.answer.source === 'ai' ? 'Written by AI from the help topics; check the linked topics.' : m.answer.source === 'cache' ? 'Answered before; from the help topics.' : 'Matched from the help topics.'}
                    {m.answer.remainingToday !== null && ` ${m.answer.remainingToday} written answers left today.`}
                  </p>
                </div>
              ) : m.error ? <ErrorNote error={m.error} /> : <p className="text-sm text-subtle">Thinking…</p>}
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form className="sticky bottom-0 space-y-2 border-t border-line bg-card p-3" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 3) { ask.mutate(q.trim()); setQ(''); } }}>
        {h.messages.length > 0 && (
          <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => { h.setMessages(() => []); setJourney(null); }}>Start again</button>
        )}
        <div className="flex gap-2">
          <input className="input flex-1" placeholder={index.aiEnabled ? 'Ask in your own words…' : 'Search the help…'} maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Your question" />
          <button className="btn-primary" disabled={ask.isPending || q.trim().length < 3}>Ask</button>
        </div>
      </form>
    </div>
  );
}

function Suggestions({ items, onPick }: { items: { q: string; topic: string }[]; onPick: (q: string, topic: string) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="overline">Try asking</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((s) => (
          <button key={s.q} className="rounded-full border border-line px-3 py-1 text-left text-xs text-ink hover:border-brand-600 hover:text-brand-800" onClick={() => onPick(s.q, s.topic)}>{s.q}</button>
        ))}
      </div>
    </div>
  );
}

// ── Browse ──────────────────────────────────────────────────────────────────

function BrowseView({ index }: { index: HelpIndex }) {
  const h = useHelp()!;
  const [filter, setFilter] = useState('');
  const matches = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (f.length < 2) return null;
    return Object.values(index.topics).filter((t) => t.title.toLowerCase().includes(f) || t.text.toLowerCase().includes(f)).slice(0, 40);
  }, [filter, index]);
  return (
    <div className="space-y-3 p-4">
      <input className="input" placeholder="Filter topics, e.g. referral" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter topics" />
      {matches ? (
        <ul className="space-y-1">
          {matches.map((t) => (
            <li key={t.id}>
              <button className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-raised" onClick={() => h.setView({ tab: 'topic', id: t.id })}>
                <span className="font-medium text-ink">{t.title}</span>
                <span className="block truncate text-xs text-subtle">{t.text.split('\n')[0]}</span>
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="text-sm text-subtle">Nothing matches.</li>}
        </ul>
      ) : (
        <Tree index={index} id={index.root} depth={0} />
      )}
    </div>
  );
}

function Tree({ index, id, depth }: { index: HelpIndex; id: string; depth: number }) {
  const h = useHelp()!;
  const t = index.topics[id];
  const [open, setOpen] = useState(depth === 0);
  if (!t) return null;
  const kids = t.children.filter((c) => index.topics[c]);
  return (
    <div style={{ paddingLeft: depth ? 10 : 0 }}>
      <div className="flex items-center gap-1">
        {kids.length > 0 ? (
          <button className="h-6 w-6 shrink-0 rounded text-subtle hover:bg-raised" onClick={() => setOpen(!open)} aria-label={open ? `Collapse ${t.title}` : `Expand ${t.title}`} aria-expanded={open}>{open ? '▾' : '▸'}</button>
        ) : <span className="w-6 shrink-0" />}
        <button className="min-w-0 flex-1 truncate rounded px-1 py-1 text-left text-sm text-ink hover:bg-raised" onClick={() => h.setView({ tab: 'topic', id: t.id })}>
          {t.title}{t.status === 'Planned' && <span className="ml-1 text-[10px] text-subtle">later</span>}
        </button>
      </div>
      {open && kids.map((c) => <Tree key={c} index={index} id={c} depth={depth + 1} />)}
    </div>
  );
}

// ── Topic page ──────────────────────────────────────────────────────────────

function TopicView({ index, id }: { index: HelpIndex; id: string }) {
  const h = useHelp()!;
  const t = index.topics[id];
  if (!t) return <p className="p-4 text-sm text-subtle">That help topic no longer exists. <button className="text-brand-700" onClick={() => h.setView({ tab: 'browse' })}>Browse all topics</button></p>;
  const parent = Object.values(index.topics).find((p) => p.children.includes(id) && p.kind !== 'journey');
  return (
    <div className="space-y-3 p-4">
      <button className="text-xs text-brand-700 hover:underline" onClick={() => h.setView(parent ? { tab: 'topic', id: parent.id } : { tab: 'browse' })}>‹ {parent ? parent.title : 'All topics'}</button>
      <h3 className="text-lg font-semibold text-ink">{t.title}</h3>
      <TopicBody topic={t} index={index} />
      {t.questions[0] && (
        <button className="text-xs text-brand-700 hover:underline" onClick={() => { h.setMessages((m) => [...m, { id: ++seq, question: t.questions[0]!, topic: t.id }]); h.setView({ tab: 'ask' }); }}>
          Ask about this in the chat
        </button>
      )}
    </div>
  );
}
