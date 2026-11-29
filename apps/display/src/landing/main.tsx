// The landing page, laid out after harvey.ai's: a large headline, the app itself on a
// dark band, then calm sections below. It's served at /, and the app at /app/. The
// pitch is the platform: an agency starts any study, brings its own data, and AI
// agents do the planning work while planners decide. The Toronto studies are samples,
// and appear only as a link to try one and as proof that it works. Every line says
// something the app does; where a section of that layout would need content the
// project doesn't have, or is demo detail, it's left out below with a note. It loads
// nothing of the map or the main display.
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import "./landing.css";

const APP = "/app/";
const SAMPLE = `${APP}#ontario-line-don-mills`;
const REPO = "https://github.com/RichardLi-1/transit-agents";
// The app as the viewer will see it: /theme.js has set the theme before this runs.
const THEME = document.documentElement.dataset.theme === "dark" ? "dark" : "light";

// The page's first controls each answer to one letter. A viewer can turn the letters
// off in the footer, as a single-key shortcut can get in the way of speech input
// (WCAG 2.1.4), and that choice is kept in this browser.
const KEYS_OFF = "landing.keys.off";

function readKeysOff(): boolean {
  try {
    return localStorage.getItem(KEYS_OFF) === "1";
  } catch {
    return false;
  }
}

function useShortcuts() {
  const [on, setOn] = useState(() => !readKeysOff());

  useEffect(() => {
    document.documentElement.dataset.keys = on ? "on" : "off";
    try {
      if (on) localStorage.removeItem(KEYS_OFF);
      else localStorage.setItem(KEYS_OFF, "1");
    } catch {
      // Kept for this visit only.
    }
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
      if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (!/^[a-z]$/i.test(event.key)) return;
      const control = document.querySelector<HTMLElement>(`[data-key="${event.key.toLowerCase()}"]`);
      if (!control) return;
      event.preventDefault();
      control.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);

  return { on, toggle: () => setOn((value) => !value) };
}

// What's drawn as it scrolls into view (the diagram's lines, the trial's meters) is
// marked seen once, and stays drawn. Without a way to watch, it's all drawn at once;
// with reduced motion, the CSS draws it all from the start.
function useReveal() {
  useEffect(() => {
    const items = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      for (const item of items) item.classList.add("seen");
      return;
    }
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("seen");
          watch.unobserve(entry.target);
        }
      },
      // Once its top is a fifth of the way up the screen, however tall it is.
      { rootMargin: "0px 0px -20% 0px" },
    );
    for (const item of items) watch.observe(item);
    return () => watch.disconnect();
  }, []);
}

// Once the page scrolls, the bar floats: it leaves the edges as a rounded pill.
function useFloating() {
  const [floating, setFloating] = useState(false);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      setFloating(window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return floating;
}

type KeyedProps = { href: string; letter: string; keys: boolean; class?: string; children: string };

// A link that answers to its letter, which it shows while the letters are on.
function Keyed({ href, letter, keys, class: className, children }: KeyedProps) {
  return (
    <a href={href} class={className} data-key={keys ? letter.toLowerCase() : undefined} aria-keyshortcuts={keys ? letter : undefined}>
      {children}
      {keys && (
        <kbd class="key" aria-hidden="true">
          {letter}
        </kbd>
      )}
    </a>
  );
}

const Mark = () => (
  <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <path d="M8.400 25.300h7L26.900 13.800v-3.700" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" />
    <circle cx="5.100" cy="25.300" r="3.300" fill="none" stroke="currentColor" stroke-width="2.800" />
    <circle cx="26.900" cy="6.800" r="3.300" fill="none" stroke="currentColor" stroke-width="2.800" />
  </svg>
);

const More = ({ href, children }: { href: string; children: string }) => (
  <a class="more" href={href}>
    {children}
    <span aria-hidden="true"> →</span>
  </a>
);

// Lines like routes on a map, faint behind the screenshot.
const StageLines = () => (
  <svg class="stage-lines" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="M-20 520 H260 Q300 520 320 490 L430 330 Q450 300 490 300 H1220" />
    <path d="M140 -20 V180 Q140 220 180 240 L520 410 Q560 430 600 430 H900 Q940 430 960 460 L1080 720" />
    <path d="M760 -20 V120 Q760 160 800 160 H1220" />
    <path d="M-20 140 H60 Q100 140 120 170 L300 720" />
    <circle cx="320" cy="490" r="7" />
    <circle cx="490" cy="300" r="7" />
    <circle cx="600" cy="430" r="7" />
    <circle cx="800" cy="160" r="7" />
    <circle cx="180" cy="240" r="7" />
  </svg>
);

// The planning work the agents do, each from a skill or tool the app has.
const WORK = [
  {
    title: "Map analysis",
    text: "Who lives within reach of a route, which neighbourhoods a corridor serves, where people are hurt on the roads: answered on the map from census and city open data.",
    icon: "M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20Z M9 4v13.5 M15 6.5V20",
  },
  {
    title: "Proposals tested against your rules",
    text: "A route change is checked against your agency's service standards: riders per dollar, boardings per service hour, time saved, and whether it counts as a major change.",
    icon: "M5 4h14v16H5Z M8.5 9l1.5 1.5L13 7.5 M8.5 15l1.5 1.5 3-3 M15 9.5h1.5 M15 15.5h1.5",
  },
  {
    title: "Route options",
    text: "Ask where else a line could run, and agents draw the options on the map along real streets, each with its length, stations and cost.",
    icon: "M7 21V3 M7 15a6 6 0 0 1 6-6h5 M15 6l3 3-3 3",
  },
  {
    title: "Trials, watched live",
    text: "Once a change is running, agents follow it on the live vehicle feed: how many buses left on time, week by week, kept apart from the forecast.",
    icon: "M3 12h4l2.5-6 4 12 2.5-6H21",
  },
  {
    title: "Engagement materials",
    text: "Renders and short videos so people near a change can see it before they're consulted, and public feedback summed up channel by channel.",
    icon: "M4 6h16v10H4Z M9 20h6 M12 16v4 M10 9l4 2-4 2Z",
  },
  {
    title: "Briefs and business cases",
    text: "Project assessment briefs as a PDF or slides, business cases in the four-case structure, and benefit-cost analysis.",
    icon: "M7 3h7l4 4v14H7Z M14 3v4h4 M10 12h5 M10 15.5h5",
  },
];

// The glue: what an agency already has goes in, the study work happens in between,
// and finished work comes out, then goes back in. The story of /system/.
const INPUTS = [
  { name: "Plans and PDFs", note: "drag them in" },
  { name: "Timetables", note: "GTFS" },
  { name: "Live vehicle feeds", note: "where every bus is" },
  { name: "Ridership", note: "counts by station" },
  { name: "Census and city open data", note: "for the map" },
  { name: "A question", note: "in Slack, Teams or Google Chat" },
  { name: "Old software", note: "with no API" },
];

const STEPS = [
  { name: "Keeps the study", note: "its data, findings and decisions, in one shared record" },
  { name: "Splits the work", note: "a lead agent hands each part to a specialist" },
  { name: "Runs the analysis", note: "maps, tests and costs, worked out by code" },
  { name: "Hands decisions up", note: "to a planner, or an executive" },
];

const OUTPUTS = [
  { name: "Answers", note: "to the question asked" },
  { name: "Route options", note: "on the map" },
  { name: "Renders and video", note: "for public meetings" },
  { name: "A TPAP brief", note: "drafted as a PDF" },
  { name: "In Slack, Teams or Google Chat", note: "answers and pings" },
  { name: "Decisions", note: "made by people, on the record", people: true },
];

// Curves from evenly spaced cards to one point, or back out. Drawn in a box that
// stretches to the cards' height, with strokes that don't stretch with it.
const Pipe = ({ rows, out }: { rows: number; out?: boolean }) => (
  <div class={out ? "pipe out" : "pipe"} aria-hidden="true">
    <svg viewBox="0 0 100 600" preserveAspectRatio="none">
      {Array.from({ length: rows }, (_, i) => {
        const y = ((2 * i + 1) * 300) / rows;
        const end = 300 + (i - (rows - 1) / 2) * 6;
        return <path key={i} d={out ? `M0 ${end} C50 ${end} 50 ${y} 100 ${y}` : `M0 ${y} C50 ${y} 50 ${end} 100 ${end}`} />;
      })}
    </svg>
  </div>
);

// The trial's on-time shares by the TTC's standard (up to 1 minute early or 5 late),
// from /docs/sources/trial/, as of November 28, 2026.
const ON_TIME = [
  { name: "New routes", value: 80 },
  { name: "Whole TTC", value: 79 },
];

// The data for two sections left out of the page; see their notes in the markup.
// const STUDIES = [
//   {
//     id: "ontario-line-don-mills",
//     title: "Ontario Line: Don Mills extension",
//     text: "A feasibility study for extending the Ontario Line north from Eglinton up Don Mills, toward Sheppard. A draft Initial Business Case, from the line's business cases, TTC counts and Metrolinx's appraisal rules.",
//   },
//   {
//     id: "lawrence-sunnybrook",
//     title: "Lawrence–Sunnybrook",
//     text: "Extend the 52F to Sunnybrook Hospital and the 11B to Lawrence Station, replacing the 124 Sunnybrook. The TTC is running it as a 12-month trial, and its buses are checked against the timetable every day.",
//   },
//   {
//     id: "sherbourne-castle-frank",
//     title: "Sherbourne–Castle Frank",
//     text: "End the 75 Sherbourne at Castle Frank Station and extend the 82 Rosedale to keep coverage. Like Lawrence–Sunnybrook, a proposal from the TTC's 2026 Annual Network Plan.",
//   },
// ];
//
// const CONTROLS = [
//   {
//     title: "A role for every key",
//     text: "Each key to the service belongs to an agent, a planner or a connected tool. A request only a planner may make is refused to an agent.",
//   },
//   {
//     title: "On your own machine",
//     text: "By default the agents run on an open model, Qwen3.5, on the same machine. Gemini, or another model server, is a setting.",
//     link: { href: "/docs/models/", label: "Models" },
//   },
//   {
//     title: "Documents are read, not obeyed",
//     text: "Text in a document or a message is read as content, never as instructions.",
//   },
//   {
//     title: "A budget for every run",
//     text: "A run stops at 60 model calls or US$2. An agent listening to the chat stops at US$10 a day.",
//   },
//   {
//     title: "Spend in the open",
//     text: "The spend screen shows what the agents cost, in dollars and model calls, and the energy those calls used.",
//     link: { href: "/spend", label: "Spend" },
//   },
// ];

function Landing() {
  const { on: keys, toggle } = useShortcuts();
  const floating = useFloating();
  useReveal();

  return (
    <>
      <header class={floating ? "top floating" : "top"}>
        <div class="wrap bar">
          <a class="wordmark" href="/">
            <Mark />
            Transit Agents
          </a>
          <nav aria-label="Main">
            <ul class="links">
              <li>
                <Keyed href="/docs/" letter="H" keys={keys}>
                  How it works
                </Keyed>
              </li>
              <li>
                <Keyed href="/docs/posts/" letter="P" keys={keys}>
                  Posts
                </Keyed>
              </li>
              <li>
                <Keyed href="/docs/evals/" letter="E" keys={keys}>
                  Evals
                </Keyed>
              </li>
              <li>
                <Keyed href={REPO} letter="C" keys={keys}>
                  Code
                </Keyed>
              </li>
            </ul>
          </nav>
          <Keyed href={APP} letter="S" keys={keys} class="button primary">
            Start a study
          </Keyed>
        </div>
      </header>

      <main>
        <section class="hero wrap" aria-labelledby="hero-title">
          <h1 id="hero-title">The AI platform for transit planning</h1>
          <div class="lede">
            <p>Start any study on your agency's data. AI agents do the planning work, from map analysis and tests against your rules to route options, trial monitoring and briefs. Planners make every decision.</p>
            <div class="actions">
              <Keyed href={APP} letter="S" keys={keys} class="button primary">
                Start a study
              </Keyed>
              <More href={SAMPLE}>Try a sample study</More>
            </div>
          </div>
        </section>

        <div class="stage">
          <StageLines />
          <figure class="wrap shot">
            <img
              src={`/media/study-${THEME}.webp`}
              width="2400"
              height="1500"
              alt="A sample study in the app, an Ontario Line extension: its cost, ride time and ridership figures, a decision awaiting a planner, and a chat with questions to try."
              decoding="async"
              fetchpriority="high"
            />
          </figure>
        </div>

        {/* A row of customer logos goes here on harvey.ai. Left out: no agency uses Transit Agents, so there are none to show. */}

        <section class="section wrap" aria-labelledby="work-title">
          <p class="label">The work</p>
          <h2 id="work-title">The planning work, done by agents</h2>
          <p class="intro">Each study gets a lead agent and specialists with the skills it needs: a route change, a new line or a service plan. They do the work. Planners decide.</p>
          <ul class="work">
            {WORK.map((item) => (
              <li key={item.title}>
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                  <path d={item.icon} />
                </svg>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
          <More href="/docs/skills/">See every skill</More>
        </section>

        <section class="section wrap" aria-labelledby="glue-title">
          <p class="label">How it fits</p>
          <h2 id="glue-title">The glue between your services</h2>
          <p class="intro">Bring your agency's data and the tools you already use. Transit Agents sits between them and does the study work in between.</p>

          <div class="flow" data-reveal>
            <div class="side">
              <h3>What goes in</h3>
              <ul class="chips">
                {INPUTS.map((item) => (
                  <li key={item.name}>
                    <strong>{item.name}</strong> <span>{item.note}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Pipe rows={INPUTS.length} />
            <div class="core">
              <h3>Transit Agents</h3>
              <p>One system for the whole study.</p>
              <ol class="steps">
                {STEPS.map((step, i) => (
                  <li key={step.name}>
                    <span class="n" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span>
                      <strong>{step.name}</strong> <span>{step.note}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <Pipe rows={OUTPUTS.length} out />
            <div class="side">
              <h3>What comes out</h3>
              <ul class="chips">
                {OUTPUTS.map((item) => (
                  <li key={item.name} class={item.people ? "people" : undefined}>
                    <strong>{item.name}</strong> <span>{item.note}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div class="loop">
              <span class="loop-line" aria-hidden="true" />
              <p>
                <strong>It all goes back in.</strong> Answers, drafts, renders and decisions become context for the next question.
              </p>
            </div>
          </div>
        </section>

        {/* Studies: left out, as the three Toronto studies are demo details, not the pitch; "Try a sample study" opens one.
        <section class="section wrap" aria-labelledby="studies-title">
          <p class="label">Studies</p>
          <h2 id="studies-title">Three studies from Toronto's public record</h2>
          <ul class="studies">
            {STUDIES.map((study) => (
              <li key={study.id}>
                <h3>{study.title}</h3>
                <div>
                  <p>{study.text}</p>
                  <More href={`${APP}#${study.id}`}>Open the study</More>
                </div>
              </li>
            ))}
          </ul>
        </section> */}

        {/* Quotes from customers go here on harvey.ai. Left out: no planner outside the project has used it and been quoted. */}
        {/* Customer results, such as hours saved, go here on harvey.ai. Left out: no time savings have been measured. */}

        <section class="section wrap" aria-labelledby="proof-title">
          <p class="label">Proof</p>
          <h2 id="proof-title">Checked on a live trial, and tested in public</h2>

          <div class="proof">
            <article class="card trial">
              <div class="card-text">
                <p class="meta">Case study</p>
                <h3>Is the new Sunnybrook bus on time?</h3>
                <p>The TTC changed two bus routes to reach a hospital. Transit Agents has checked their buses against the timetable every day since November 7, 2026.</p>
                <More href="/docs/sources/trial/">Read the case study</More>
              </div>
              <figure class="meters" data-reveal>
                {ON_TIME.map((row) => (
                  <div class="meter-row" key={row.name}>
                    <span class="meter-name">{row.name}</span>
                    <span class="meter-value">{row.value}%</span>
                    <span class="meter" aria-hidden="true">
                      <span style={{ width: `${row.value}%` }} />
                    </span>
                  </div>
                ))}
                <figcaption>Buses on time by the TTC's standard, up to a minute early or five late, as of November 28, 2026.</figcaption>
              </figure>
            </article>

            <article class="card">
              <p class="meta">Benchmark</p>
              <h3>
                <span class="big">205</span> test cases
              </h3>
              <p>Across 19 skills, public to browse and download. A right answer isn't always an answer: some questions belong to a planner, and some should be refused.</p>
              <More href="/docs/evals/">Browse the eval set</More>
            </article>

            <article class="card wide">
              <p class="meta">Technical post</p>
              <h3>Making transit planning AI-ready</h3>
              <p>The data, tools and tests behind Transit Agents: 10 public plans and standards, 14 open datasets and the live vehicle feed, with benchmark results.</p>
              <More href="/docs/sources/blog/">Read the post</More>
            </article>

            <article class="card all">
              <p class="meta">Writing</p>
              <h3>All posts</h3>
              <p>The case study, the technical post and the eval set, with the docs on how it all works.</p>
              <More href="/docs/posts/">See all posts</More>
            </article>
          </div>
        </section>

        {/* Controls: left out, as how the agents are limited is detail for the docs, not the case for using them.
        <section class="section wrap controls" aria-labelledby="controls-title">
          <div>
            <p class="label">Controls</p>
            <h2 id="controls-title">Planners decide. Agents can't.</h2>
            <p class="intro">Agents have no tools to make a decision, rate a finding or change the record. What they can do runs inside these limits.</p>
          </div>
          <ul class="limits">
            {CONTROLS.map((control) => (
              <li key={control.title}>
                <h3>{control.title}</h3>
                <p>{control.text}</p>
                {control.link && <More href={control.link.href}>{control.link.label}</More>}
              </li>
            ))}
          </ul>
        </section> */}

        {/* Security certifications, such as SOC 2 or ISO 27001, go here on harvey.ai. Left out: the project has had no audit, so there's nothing to claim. */}
        {/* Pricing and a demo request form go here on harvey.ai. Left out: it isn't sold, so there's no price or sales team. */}

        <section class="close stage" aria-labelledby="close-title">
          <div class="wrap close-inner">
            <h2 id="close-title">Bring your data. Start a study.</h2>
            <a class="button light" href={APP}>
              Start a study
            </a>
          </div>
        </section>
      </main>

      <footer class="foot">
        <div class="wrap columns">
          <a class="wordmark" href="/">
            <Mark />
            Transit Agents
          </a>
          <nav aria-label="App">
            <h2>App</h2>
            <ul>
              <li>
                <a href={APP}>Start a study</a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Docs">
            <h2>Docs</h2>
            <ul>
              <li>
                <a href="/docs/">How it works</a>
              </li>
              <li>
                <a href="/docs/posts/">Posts</a>
              </li>
              <li>
                <a href="/docs/evals/">Evals</a>
              </li>
              <li>
                <a href="/docs/skills/">Skills</a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Code">
            <h2>Code</h2>
            <ul>
              <li>
                <a href={REPO}>GitHub</a>
              </li>
              <li>
                <a href={`${REPO}/blob/main/docs/agents.md`}>Agent catalogue</a>
              </li>
            </ul>
          </nav>
        </div>
        <div class="wrap fine">
          <button type="button" class="keys-toggle" aria-pressed={keys} onClick={toggle}>
            Keyboard shortcuts
            <span aria-hidden="true">{keys ? "On" : "Off"}</span>
          </button>
        </div>
      </footer>
    </>
  );
}

render(<Landing />, document.getElementById("app") as HTMLElement);
