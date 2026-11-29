import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { CheckView, Context, FindingView, StudyView, Timeline } from "@transit-agents/contracts";
import { Chat } from "./components/Chat.tsx";
import { DEMOS, Demos, DemoWindow, type OpenDemo } from "./components/Demos.tsx";
import { Files } from "./components/Files.tsx";
import { LineIcon } from "./components/icons.tsx";
import { MapView } from "./components/MapView.tsx";
import { NewStudy } from "./components/NewStudy.tsx";
import { Notices } from "./components/Notices.tsx";
import { QuickLook, type Opened } from "./components/QuickLook.tsx";
import { Intro } from "./components/Intro.tsx";
import { Rail } from "./components/Rail.tsx";
import { Start } from "./components/Start.tsx";
import { StudyMenu } from "./components/StudyMenu.tsx";
import { StudyPage } from "./components/StudyPage.tsx";
import { spatialLayer } from "./spatial.ts";
import { TimeBar } from "./components/TimeBar.tsx";
import { api } from "./api.ts";
import { isTestBuild } from "./host.ts";
import type { Notice } from "./notify.ts";
import { shownStudy } from "./preview.ts";
import { reveal } from "./reveal.ts";
import { canAdd, canCreate, canDecide, canOpen, canPost, isGuest, useSession } from "./session.ts";
import { Simulator } from "./simulator.ts";
import { isSample, ownStudies } from "./studies.ts";
import { useStore } from "./store.ts";
import { nextTab, TABS, tabFor, type Tab } from "./tabs.ts";
import { dateToMs } from "./time.ts";

type TraceNode = {
  id: string;
  label: string;
  value: number;
  unit: string;
  basis: { kind: string; citation?: { contextId: string; page: number; quote: string }; formula?: string; inputs?: Record<string, unknown> };
  entry?: { actor: string };
  inputs: (
    | TraceNode
    | { assumption: { key: string; label: string; value: number; unit: string; reason?: string; owner?: string; citation?: { contextId: string; page: number; quote: string } } }
  )[];
};

const decimal = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 });
const OPERATORS: Record<string, string> = { "*": "×", "/": "÷", "-": "−" };

// A derived figure's formula, with each input's value in place of its name, and
// an input that is itself worked out written out in brackets, so every step shows.
function written(node: TraceNode): string | undefined {
  const { formula, inputs } = node.basis;
  if (!formula || !inputs) return undefined;
  const values = new Map(
    Object.keys(inputs).map((name, i) => {
      const input = node.inputs?.[i];
      if (!input) return [name, undefined];
      if ("assumption" in input) return [name, number(input.assumption.value)];
      const inner = written(input);
      return [name, inner ? `(${inner})` : number(input.value)];
    }),
  );
  return formula.replace(/[A-Za-z_]\w*|[*/-]/g, (token) => values.get(token) ?? OPERATORS[token] ?? token);
}

const number = (value: number) => (value < 0 ? `(−${decimal.format(-value)})` : decimal.format(value));

const FIRST_REVIEW_DAYS = 365;
const DEMO_SRC = Object.fromEntries(DEMOS.map((demo) => [demo.id, demo.src]));
const TEST_BUILD = isTestBuild(location.hostname);

// A phone, as styles.css lays it out: the chat is a tab of the workspace.
const PHONE = "(max-width: 860px)";
const TAB_KEY = "workspace.tab";

function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const follow = () => setPhone(query.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  return phone;
}

function readTab(): Tab {
  try {
    const kept = sessionStorage.getItem(TAB_KEY);
    return TABS.some((t) => t.id === kept) ? (kept as Tab) : "study";
  } catch {
    return "study";
  }
}

export function App() {
  const session = useSession();
  // Reads start once the service takes the display's token, or lets anyone read.
  const reads = session?.reads ?? false;
  const store = useStore(reads);
  const [selected, setSelected] = useState<string | null>(() => location.hash.slice(1) || null);
  const [preview, setPreview] = useState<StudyView | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  // The engagement viewer is open, which hides the rest of the page as a source page does.
  const [viewing, setViewing] = useState(false);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [tab, setTabState] = useState<Tab>(readTab);
  // The demo open in its window, the simulator's to replay a run. Each opening loads it afresh.
  const [simulator, setSimulator] = useState<OpenDemo | null>(null);
  const loads = useRef(0);
  // A layer a figure was measured on, to show on the map; n counts each ask.
  const [focusLayer, setFocusLayer] = useState<{ id: string; n: number } | null>(null);
  // New study is open, and what focus goes back to after it.
  const [creating, setCreating] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  // The study just opened, until the log's list has it.
  const [created, setCreated] = useState<StudyView | null>(null);
  const phone = usePhone();
  const tabs = useRef<HTMLDivElement>(null);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // Kept for the page only.
    }
  }, []);
  // On a phone the chat is a tab. Wider, it's beside the workspace, and its tab is
  // the chat on its own, filling the workspace, a button on the chat away.
  const current: Tab = tab;
  const latest = useRef({ current, phone });
  latest.current = { current, phone };
  // The tab the chat on its own goes back to.
  const back = useRef<Tab>("study");
  useEffect(() => {
    if (current !== "chat") back.current = current;
  }, [current]);
  // Wider than a phone, the chat grows into the workspace or shrinks back to its
  // place as one view becomes the other, where the browser can and motion is wanted.
  const moveTo = useCallback(
    (next: Tab) => {
      const { current: from, phone: narrow } = latest.current;
      const grows = !narrow && (from === "chat") !== (next === "chat");
      if (!grows || !("startViewTransition" in document) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setTab(next);
      const root = document.documentElement;
      root.classList.add("chat-moving");
      // The new view is taken once the display has drawn it.
      const transition = document.startViewTransition(() => {
        setTab(next);
        return new Promise<void>((resolve) => setTimeout(resolve));
      });
      void transition.finished.finally(() => root.classList.remove("chat-moving"));
    },
    [setTab],
  );
  // Off the Map tab the map is the backdrop, blurred and still, so time stops too.
  const ambient = current !== "map";

  const studies = useMemo(
    () => (created && !store.studies.some((s) => s.id === created.id) ? [...store.studies, created] : store.studies),
    [store.studies, created],
  );
  // The study picked, else one of the viewer's own: where new work is, or the newest.
  // A sample shows only when picked: with none of their own, the viewer starts with
  // New study and the samples.
  const focused = studies.find((s) => s.id === store.focus);
  const studyId = selected ?? (focused && !isSample(focused) ? focused.id : null) ?? ownStudies(studies)[0]?.id ?? null;
  const study = studies.find((s) => s.id === studyId) ?? null;
  const shown = useMemo(() => shownStudy(study, preview), [study, preview]);

  const clock = useMemo(() => new Simulator(), []);

  useEffect(() => {
    const end = study?.trial?.reviewOn ? dateToMs(study.trial.reviewOn) : Date.now() + FIRST_REVIEW_DAYS * 86_400_000;
    clock.setEnd(end);
  }, [clock, study?.trial?.reviewOn]);

  // Only a study with a trial has the time bar. Any other holds the map at the
  // present, so time can't be left playing or rewound out of sight.
  const trial = study?.trial ?? null;
  useEffect(() => {
    if (!trial) clock.backToNow();
  }, [clock, studyId, Boolean(trial)]);
  useEffect(() => {
    if (ambient) clock.pause();
  }, [clock, ambient]);

  useEffect(() => {
    if (!studyId || !reads) return;
    let live = true;
    const load = async () => {
      const response = await api(`/v1/studies/${studyId}/timeline`);
      if (live && response.ok) setTimeline((await response.json()) as Timeline);
    };
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [studyId, store.studies, reads]);

  // An agent adding a layer, or the planner asking about the map, brings the map into view.
  useEffect(() => {
    if (store.mapAsk && store.mapAsk.studyId === studyId) setTab("map");
  }, [store.mapAsk?.seq]);

  const select = useCallback((id: string) => {
    setSelected(id);
    setPreview(null);
    history.replaceState(null, "", `#${id}`);
  }, []);

  const openFigure = useCallback(
    async (figureId: string) => {
      if (!studyId) return;
      // A figure measured on a map layer has no page: it opens the layer on the map.
      const figure = study?.figures.find((f) => f.id === figureId);
      const layer = figure ? spatialLayer(figure) : null;
      if (layer) {
        setFocusLayer((now) => ({ id: layer, n: (now?.n ?? 0) + 1 }));
        return moveTo("map");
      }
      const response = await api(`/v1/studies/${studyId}/figures/${figureId}/trace`);
      if (!response.ok) return;
      const trace = (await response.json()) as TraceNode;
      const leaves: Opened["sources"] = [];
      const steps: Opened["steps"] = [];
      const walk = (node: TraceNode) => {
        if (node.basis.citation) leaves.push({ label: node.label, value: node.value, unit: node.unit, ...node.basis.citation });
        // In the order the formula names them, so the sources read like it.
        const names = Object.keys(node.basis.inputs ?? {});
        const at = (i: number) => node.basis.formula?.search(new RegExp(`\\b${names[i]}\\b`)) ?? i;
        const inputs = (node.inputs ?? []).map((input, i) => ({ input, at: at(i) })).sort((a, b) => a.at - b.at);
        for (const { input } of inputs) {
          if ("assumption" in input) {
            const { label, value, unit, citation, reason, owner } = input.assumption;
            // A rule with a page opens as a source. A value a planner set has none, so it shows beside the formula, with why and who set it.
            if (citation) leaves.push({ label, value, unit, ...citation });
            else if (!steps.some((s) => s.label === label)) steps.push({ label, value, unit, reason, owner });
          } else walk(input);
        }
      };
      walk(trace);
      setOpened({ title: trace.label, value: trace.value, unit: trace.unit, by: trace.entry?.actor, formula: written(trace), sources: leaves, steps });
    },
    [studyId, study, moveTo],
  );

  const openCitation = useCallback((item: CheckView | FindingView) => {
    const citation = "citation" in item ? item.citation : item.rule;
    if (!citation) return;
    setOpened({ title: item.label, sources: [{ label: item.label, ...citation }], steps: [] });
  }, []);

  // A page an agent cited in the chat. It has no quote to mark, so the whole page shows.
  const openPage = useCallback(
    (contextId: string, page: number) => {
      const title = store.contexts.find((c) => c.id === contextId)?.title ?? contextId;
      setOpened({ title: `${title}, page ${page}`, sources: [{ label: title, contextId, page, quote: "" }], steps: [] });
    },
    [store.contexts],
  );

  // A file's first page, from the Files tab.
  const openFile = useCallback((context: Context) => {
    setOpened({ title: context.title, sources: [{ label: context.title, contextId: context.id, page: 1, quote: "" }], steps: [] });
  }, []);

  // An engagement need's reason and pages, with what a planner can do about it.
  const openNeed = useCallback((need: Opened) => setOpened(need), []);

  // Review: the notice's study, then the tab it's on, then what it's about. A
  // document opens in a tab of its own.
  const review = useCallback(
    (notice: Notice) => {
      if (notice.target.kind === "document") return void window.open(notice.target.url, "_blank", "noopener");
      select(notice.studyId);
      const to = tabFor(notice.target.kind, phone);
      if (to) moveTo(to);
      void reveal(notice.target, notice.studyId);
    },
    [select, phone, moveTo],
  );

  const closeQuickLook = useCallback(() => setOpened(null), []);

  const openDemo = useCallback((id: string, src?: string) => {
    loads.current += 1;
    setSimulator({ id, src: src ?? DEMO_SRC[id] ?? "/", key: loads.current });
  }, []);
  const closeDemo = useCallback(() => setSimulator(null), []);

  const newStudy = useCallback((from: HTMLElement) => {
    opener.current = from;
    setCreating(true);
  }, []);
  const closeNewStudy = useCallback(() => {
    setCreating(false);
    const back = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>("#study-title button");
    back?.focus();
  }, []);
  const openedStudy = useCallback(
    (made: StudyView) => {
      setCreated(made);
      select(made.id);
      moveTo("study");
      // Focus comes back to the study's name, which is now the new study's.
      opener.current = null;
      setCreating(false);
    },
    [select, moveTo],
  );

  // The Files tab shows drafts made since this tab first loaded the log, so a new
  // tab starts clean; a reload keeps them. The chat still has every document.
  const [draftsSince, setDraftsSince] = useState<number | null>(() => {
    try {
      const kept = sessionStorage.getItem("drafts.since");
      return kept === null ? null : Number(kept);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (draftsSince !== null || store.since === null) return;
    setDraftsSince(store.since);
    try {
      sessionStorage.setItem("drafts.since", String(store.since));
    } catch {
      // Kept for the page only.
    }
  }, [store.since, draftsSince]);

  const layerCount = store.layers.filter((layer) => layer.studyId === studyId).length;
  const layerVersion = `${layerCount}`;
  // Layers agents added since the page opened, which open the Layers panel.
  const since = store.since;
  const freshLayers = since === null ? "" : store.layers.flatMap((layer) => (layer.studyId === studyId && layer.seq > since ? [layer.layerId] : [])).join(",");
  const visible = TABS.filter((t) => phone || !t.phoneOnly);
  // Arrows, Home and End move along the tabs and open the one they reach.
  const onTabKey = (event: KeyboardEvent) => {
    const next = nextTab(visible.map((t) => t.id), current, event.key);
    if (!next) return;
    event.preventDefault();
    moveTo(next);
    tabs.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  };

  return (
    <div class="app" data-tab={current}>
      <Rail
        session={session}
        testBuild={TEST_BUILD}
        notices={<Notices notices={store.heard.notices} studies={studies} covered={opened !== null || viewing || creating || simulator !== null} onScreen={studyId} onReview={review} />}
      />
      <main class="workspace" aria-labelledby="study-title">
        <header class="workspace-head">
          <StudyMenu
            studies={studies}
            studyId={studyId}
            title={shown?.title ?? "Studies"}
            onSelect={select}
            onNew={canOpen(session?.me ?? null) ? newStudy : undefined}
          />
          <div ref={tabs} class="tabs" role="tablist" aria-label="Views" onKeyDown={onTabKey}>
            {visible.map(({ id, label, icon }) => {
              const busy = id === "files" && store.reading !== null;
              const count = id === "map" && layerCount ? layerCount : 0;
              return (
                <button
                  key={id}
                  id={`tab-${id}`}
                  type="button"
                  role="tab"
                  class={id === "chat" ? "tab phone-only" : "tab"}
                  aria-selected={current === id}
                  aria-controls={id === "chat" ? "chat" : `panel-${id}`}
                  tabIndex={(visible.some((t) => t.id === current) ? current : visible[0]?.id) === id ? 0 : -1}
                  onClick={() => moveTo(id)}
                >
                  <LineIcon name={icon} size={18} />
                  {label}
                  {count > 0 && (
                    <span class="count">
                      {count}
                      <span class="sr-only">{count === 1 ? " layer" : " layers"}</span>
                    </span>
                  )}
                  {busy && (
                    <span class="busy-dot">
                      <span class="sr-only">, an agent is reading</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        <section id="panel-study" class="panel study-panel" role="tabpanel" aria-labelledby="tab-study" hidden={current !== "study"}>
          {!shown && store.loaded && (
            <Start samples={studies.filter(isSample)} onNew={canOpen(session?.me ?? null) ? newStudy : undefined} onSelect={select} />
          )}
          {shown && (
            <StudyPage
              study={shown}
              session={session}
              assumptions={store.assumptions}
              contexts={store.contexts}
              since={store.since}
              timeline={timeline}
              onPreview={setPreview}
              onFigure={openFigure}
              onCitation={openCitation}
              onLayer={(id) => {
                setFocusLayer((now) => ({ id, n: (now?.n ?? 0) + 1 }));
                moveTo("map");
              }}
            />
          )}
        </section>

        {/* Always there: the whole app's backdrop, blurred and still behind the other
            tabs, and in front, to use, on this one. */}
        <section
          id="panel-map"
          class="map-panel"
          role="tabpanel"
          aria-labelledby="tab-map"
          data-ambient={ambient || undefined}
          aria-hidden={ambient || undefined}
          inert={ambient}
        >
          <MapView
            study={shown}
            simulator={clock}
            canCreate={canCreate(session?.me ?? null)}
            reads={reads}
            layerVersion={layerVersion}
            freshLayers={freshLayers}
            picked={selected}
            focus={focusLayer}
            ambient={ambient}
            onNeed={openNeed}
            onViewer={setViewing}
          >
            {trial && current === "map" && <TimeBar simulator={clock} timeline={timeline} trialStart={trial.startedOn} />}
          </MapView>
        </section>

        <section id="panel-files" class="panel files-panel" role="tabpanel" aria-labelledby="tab-files" hidden={current !== "files"}>
          <Files
            contexts={store.contexts}
            drafts={store.documents.filter((document) => document.studyId === studyId && draftsSince !== null && document.seq > draftsSince)}
            reading={store.reading}
            canAdd={canAdd(session?.me ?? null)}
            onOpen={openFile}
          />
        </section>

        <section id="panel-demo" class="panel" role="tabpanel" aria-labelledby="tab-demo" hidden={current !== "demo"}>
          <Demos onOpen={openDemo} />
        </section>
      </main>
      <button
        type="button"
        class="chat-size"
        aria-label={current === "chat" ? "Collapse chat" : "Expand chat"}
        title={current === "chat" ? "Collapse chat" : "Expand chat"}
        onClick={() => moveTo(current === "chat" ? back.current : "chat")}
      >
        <LineIcon name={current === "chat" ? "collapse" : "expand"} size={18} />
      </button>
      <Chat
        store={store}
        studyId={studyId}
        canPost={canPost(session?.me ?? null)}
        canAdd={canAdd(session?.me ?? null)}
        ping={{ to: session?.config ? (session.config.executive ?? null) : undefined, can: canDecide(session?.me ?? null) }}
        onPage={openPage}
        models={session?.config?.models}
        onSimulator={() => openDemo("simulator", "/simulator/#replay")}
      />
      <QuickLook opened={opened} contexts={store.contexts} onClose={closeQuickLook} />
      <DemoWindow opened={simulator} onClose={closeDemo} />
      <NewStudy open={creating} taken={studies.map((s) => s.id)} visitor={isGuest(session?.me ?? null)} onClose={closeNewStudy} onOpened={openedStudy} />
      <Intro />
    </div>
  );
}
