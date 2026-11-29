// The display's view of the service. It listens to the event stream and asks for
// fresh study values when something changes. It holds no truth of its own.
import { useEffect, useState } from "preact/hooks";
import type { Assumption, Context, LoggedActivity, LogEntry, StudyView, Usage } from "@transit-agents/contracts";
import { api, bearer, eventsUrl } from "./api.ts";
import { hear, NOTHING_HEARD, type Heard } from "./notify.ts";
import { track, type Runs } from "./runs.ts";
import { wantsMap, type ToolStep } from "./steps.ts";

// replay is true for the scripted replay's work, which no model did. It's kept for
// each message and sub-agent, so a study's chat says so whatever comes after.
export type Message = { seq: number; studyId: string | null; from: "agent" | "planner"; text: string; replay: boolean };

// seq is the log entry that started it, so the chat can show it among the messages.
// ok is false for one that stopped before answering.
export type Subagent = { seq: number; id: string; studyId: string | null; question: string; summary?: string; ok?: boolean; replay: boolean };

// A PDF an agent made of a study, which the chat shows where the log has it.
export type DocumentItem = { seq: number; studyId: string | null; title: string; kind: "report" | "slides"; url: string; replay: boolean };

// A planner's ping to the executive about an answer's decision: the answer's seq,
// who it went to and when, so every viewer's chat says it was sent.
export type EscalationItem = { seq: number; studyId: string | null; message?: number; text: string; to: string; at: string };

// A map layer an agent added: the GIS service lists it, and the chat names it.
export type LayerItem = { seq: number; studyId: string | null; layerId: string; title: string };

// A new entry that brings the map into view: a layer added, or a planner asking
// about the map. Only what arrives once the display is open.
export type MapAsk = { seq: number; studyId: string };

export const REPLAY = "agent:replay";

export type Store = {
  connected: boolean;
  contexts: Context[];
  studies: StudyView[];
  // The list of studies has come at least once, so an empty one means there are none.
  loaded: boolean;
  // The rules and values planners set, so a figure can say whether it has a page.
  assumptions: Assumption[];
  // The log's last entry when the display connected: anything after it is new.
  since: number | null;
  messages: Message[];
  subagents: Subagent[];
  tools: ToolStep[];
  layers: LayerItem[];
  mapAsk: MapAsk | null;
  documents: DocumentItem[];
  escalations: EscalationItem[];
  reading: string | null;
  // Each study's, since the chat shows the open study's spend. Calls reported
  // without a cost are counted, so no dollar sum shows while one is missing.
  usage: Record<string, Usage>;
  // Each study's open run: the seq of its run.started, until run.finished.
  openRuns: Record<string, number>;
  focus: string | null;
  // The notices new entries raise, and what they need from earlier ones.
  heard: Heard;
  // Each study's latest agent run, for the agents panel.
  runs: Runs;
};

export const EMPTY_USAGE: Usage = { inputTokens: 0, outputTokens: 0, costUsd: 0, computeSeconds: 0, calls: 0 };

export const initial: Store = {
  connected: false,
  contexts: [],
  studies: [],
  loaded: false,
  assumptions: [],
  since: null,
  messages: [],
  subagents: [],
  tools: [],
  layers: [],
  mapAsk: null,
  documents: [],
  escalations: [],
  reading: null,
  usage: {},
  openRuns: {},
  focus: null,
  heard: NOTHING_HEARD,
  runs: {},
};

// How long a folder stays lit after the agent reads from it.
const READING_MS = 1600;

// The person's own side of the chat: a planner's words, or a visitor's.
const PERSON = /^(planner|guest):/;

// Only new work moves the focus: a study opening, or activity on one. What the log
// already held when the display opened fills the view, but leaves the camera where
// it is, and so does a planner's rating or decision.
export function reduce(store: Store, entry: LogEntry, live = true): Store {
  const next = apply(store, entry, live);
  const runs = track(next.runs, entry, live);
  return runs === next.runs ? next : { ...next, runs };
}

function apply(store: Store, entry: LogEntry, live: boolean): Store {
  if (entry.type === "context.added") {
    const context = { ...(entry.data as Context), addedAt: entry.at, addedBy: entry.actor };
    return { ...store, contexts: [...store.contexts.filter((c) => c.id !== context.id), context] };
  }
  if (entry.type === "document.created") {
    const data = entry.data as Partial<Omit<DocumentItem, "seq" | "studyId" | "replay">>;
    if (typeof data.url !== "string" || typeof data.title !== "string") return store;
    const document: DocumentItem = { seq: entry.seq, studyId: entry.studyId, title: data.title, kind: data.kind === "slides" ? "slides" : "report", url: data.url, replay: entry.actor === REPLAY };
    return { ...store, documents: [...store.documents, document] };
  }
  const moves = entry.type === "study.opened" || entry.type === "activity";
  const focus = live && moves && entry.studyId ? entry.studyId : store.focus;
  if (entry.type !== "activity") return focus === store.focus ? store : { ...store, focus };

  const activity = entry.data as LoggedActivity;
  const next = { ...store, focus };
  const replay = entry.actor === REPLAY;
  // The GIS service's, which the contracts don't name yet.
  const added = entry.data as { kind?: string; layerId?: unknown; title?: unknown };
  if (added.kind === "layer.added") {
    if (typeof added.layerId !== "string") return next;
    const layer: LayerItem = { seq: entry.seq, studyId: entry.studyId, layerId: added.layerId, title: typeof added.title === "string" ? added.title : added.layerId };
    const mapAsk = live && entry.studyId ? { seq: entry.seq, studyId: entry.studyId } : store.mapAsk;
    return { ...next, layers: [...store.layers, layer], mapAsk };
  }
  switch (activity.kind) {
    case "message": {
      const from = PERSON.test(entry.actor) ? "planner" : "agent";
      const asks = live && from === "planner" && entry.studyId && wantsMap(activity.text);
      return {
        ...next,
        messages: [...store.messages, { seq: entry.seq, studyId: entry.studyId, from, text: activity.text, replay }],
        mapAsk: asks ? { seq: entry.seq, studyId: entry.studyId as string } : store.mapAsk,
      };
    }
    case "tool.called": {
      const step: ToolStep = { seq: entry.seq, id: activity.id, studyId: entry.studyId, name: activity.name, replay };
      if (activity.subagentId) step.subagentId = activity.subagentId;
      if (activity.summary) step.summary = activity.summary;
      return { ...next, tools: [...store.tools.filter((t) => !(t.id === activity.id && t.studyId === entry.studyId)), step] };
    }
    case "tool.finished":
      return {
        ...next,
        tools: store.tools.map((t) =>
          t.id === activity.id && t.studyId === entry.studyId
            ? { ...t, ok: activity.ok, ...(activity.ms !== undefined ? { ms: activity.ms } : {}), ...(activity.summary ? { result: activity.summary } : {}) }
            : t,
        ),
      };
    case "reading":
      return { ...next, reading: activity.contextId };
    case "escalation.sent": {
      const sent: EscalationItem = { seq: entry.seq, studyId: entry.studyId, text: activity.text, to: activity.to, at: entry.at };
      if (activity.message !== undefined) sent.message = activity.message;
      return { ...next, escalations: [...store.escalations, sent] };
    }
    case "subagent.started":
      return {
        ...next,
        subagents: [
          ...store.subagents.filter((s) => !(s.id === activity.id && s.studyId === entry.studyId)),
          { seq: entry.seq, id: activity.id, studyId: entry.studyId, question: activity.question, replay },
        ],
      };
    case "subagent.finished":
      return {
        ...next,
        subagents: store.subagents.map((s) =>
          s.id === activity.id && s.studyId === entry.studyId ? { ...s, summary: activity.summary, ok: activity.ok !== false } : s,
        ),
      };
    case "run.started":
      return {
        ...next,
        subagents: store.subagents.filter((s) => s.studyId !== entry.studyId),
        tools: store.tools.filter((t) => t.studyId !== entry.studyId),
        openRuns: entry.studyId ? { ...store.openRuns, [entry.studyId]: entry.seq } : store.openRuns,
      };
    case "run.finished": {
      if (!entry.studyId || !(entry.studyId in store.openRuns)) return next;
      const { [entry.studyId]: _, ...openRuns } = store.openRuns;
      return { ...next, openRuns };
    }
    case "usage": {
      if (!entry.studyId) return next;
      const usage = store.usage[entry.studyId] ?? EMPTY_USAGE;
      return {
        ...next,
        usage: {
          ...store.usage,
          [entry.studyId]: {
            inputTokens: usage.inputTokens + activity.inputTokens,
            outputTokens: usage.outputTokens + activity.outputTokens,
            costUsd: usage.costUsd + (activity.costUsd ?? 0),
            computeSeconds: usage.computeSeconds + (activity.computeSeconds ?? 0),
            calls: usage.calls + 1,
            unpricedCalls: (usage.unpricedCalls ?? 0) + (activity.costUsd === undefined ? 1 : 0),
          },
        },
      };
    }
    default:
      return next;
  }
}

// How long to wait before asking the log's head again, doubling each time.
const HEAD_RETRY_MS = 500;
const HEAD_RETRY_MAX_MS = 10_000;

// Asks for the log's last entry until the service answers, a little later each
// time, and passes it on. A failed read is never taken for an empty log, which
// would make all of it new. `first` settles after the first try, whatever its
// answer. Returns a way to stop asking.
export function readHead(found: (seq: number) => void): { first: Promise<void>; stop: () => void } {
  let stopped = false;
  let timer = 0;
  const ask = async (wait: number): Promise<void> => {
    const seq = await api("/v1/log/head")
      .then(async (r) => (r.ok ? ((await r.json()) as { seq: number }).seq : undefined))
      .catch(() => undefined);
    if (stopped) return;
    if (typeof seq === "number") return found(seq);
    timer = window.setTimeout(() => void ask(Math.min(wait * 2, HEAD_RETRY_MAX_MS)), wait);
  };
  return {
    first: ask(HEAD_RETRY_MS),
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

const REFRESHES = /^(study|figure|check|finding|assumption|decision|need|media)\./;

const EVENT_TYPES = [
  "context.added",
  "study.opened",
  "figure.recorded",
  "figure.rejected",
  "check.recorded",
  "finding.recorded",
  "assumption.set",
  "decision.recorded",
  "need.added",
  "need.create.requested",
  "need.create.failed",
  "media.added",
  "document.created",
  "activity",
];

// Connects once the display knows who it is, and so which token to send.
export function useStore(ready: boolean): Store {
  const [store, setStore] = useState(initial);

  useEffect(() => {
    if (!ready) return;
    let refresh = 0;
    let idle = 0;
    let last = 0;
    // The log's last entry when the display connected. Anything after it is new.
    // Until a read of it works, nothing is: the stream still opens after the
    // first try, so the display fills in either way.
    let opened: number | undefined;
    let stopped = false;
    let source: EventSource | undefined;
    const head = readHead((seq) => {
      opened = seq;
      setStore((s) => (s.since === seq ? s : { ...s, since: seq }));
    });
    const loadStudies = () => {
      clearTimeout(refresh);
      refresh = window.setTimeout(async () => {
        const [response, rules] = await Promise.all([api("/v1/studies"), api("/v1/assumptions").catch(() => undefined)]);
        if (!response.ok) return;
        const studies = (await response.json()) as StudyView[];
        const assumptions = rules?.ok ? ((await rules.json()) as Assumption[]) : undefined;
        setStore((s) => ({ ...s, studies, loaded: true, assumptions: assumptions ?? s.assumptions }));
      }, 120);
    };

    const onEntry = (event: MessageEvent<string>) => {
      const entry = JSON.parse(event.data) as LogEntry;
      last = entry.seq;
      const live = entry.seq > (opened ?? Infinity);
      setStore((s) => {
        const next = reduce(s, entry, live);
        const heard = hear(next.heard, entry, live);
        return heard === next.heard ? next : { ...next, heard };
      });
      if (REFRESHES.test(entry.type)) loadStudies();
      if (entry.type === "activity" && (entry.data as LoggedActivity).kind === "reading") {
        clearTimeout(idle);
        idle = window.setTimeout(() => setStore((s) => ({ ...s, reading: null })), READING_MS);
      }
    };

    const connect = async () => {
      const token = await bearer();
      await head.first;
      if (stopped) return;
      const stream = new EventSource(eventsUrl(token, last));
      source = stream;
      stream.onopen = () => {
        setStore((s) => ({ ...s, connected: true }));
        // A log with no studies sends no entry to load them for.
        loadStudies();
      };
      stream.onerror = () => {
        setStore((s) => ({ ...s, connected: false }));
        // The browser reconnects by itself, unless the service refused the token.
        // A signed-in person's token expires, so try again only with a new one.
        if (stream.readyState !== EventSource.CLOSED) return;
        void bearer().then((next) => {
          if (next !== token && !stopped) void connect();
        });
      };
      for (const type of EVENT_TYPES) stream.addEventListener(type, onEntry as EventListener);
    };
    void connect();

    return () => {
      stopped = true;
      head.stop();
      source?.close();
      clearTimeout(refresh);
      clearTimeout(idle);
    };
  }, [ready]);

  return store;
}
