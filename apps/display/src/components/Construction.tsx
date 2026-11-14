// The construction scout's panel on the map: the scenario's label first, always, then
// its numbers, the tunnel's long-section, the seven steps (each with what residents
// would notice, its render if one was made, and a button that flies the map there with
// the step's layers on), the ranked sites, and what it can't tell. Ported from
// municipal-agents' construction panel (web/src/construction/ConstructionPanel.tsx).
import { useEffect, useState } from "preact/hooks";
import { api } from "../api.ts";
import { type Focus, ha, km, metres, overview, PHASES, ROLE, type Scenario, type Site } from "../construction.ts";
import { LineIcon } from "./icons.tsx";
import { Profile } from "./Profile.tsx";

type Props = {
  studyId: string;
  // Changes as layers are added, so the scenario is asked for again.
  version: string;
  // Opens by itself when the scout's layers have just been added.
  fresh: boolean;
  still: boolean;
  onFocus: (focus: Focus) => void;
  onSite: (site: Site) => void;
};

const phone = () => window.matchMedia("(max-width: 860px)").matches;

export function Construction({ studyId, version, fresh, still, onFocus, onSite }: Props) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [open, setOpen] = useState(() => fresh && !phone());
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (fresh && !phone()) setOpen(true);
  }, [fresh]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const response = await api(`/v1/studies/${encodeURIComponent(studyId)}/construction`).catch(() => undefined);
      const body = response?.ok ? ((await response.json().catch(() => null)) as Scenario | null) : null;
      if (live) setScenario(body && Array.isArray(body.steps) ? body : null);
    })();
    return () => {
      live = false;
    };
  }, [studyId, version]);
  if (!scenario) return null;

  const steps = scenario.steps;
  const step = steps[Math.min(active, steps.length - 1)];
  const phase = step && PHASES.includes(step.id) ? step.id : "investigate";
  const go = (i: number) => {
    const k = Math.max(0, Math.min(steps.length - 1, i));
    setActive(k);
    const next = steps[k];
    if (next) onFocus(next.mapFocus);
  };
  const bore = scenario.bores[0];
  const stats = [
    { value: km(bore?.lengthM ?? scenario.lengthM), label: "twin bores, each" },
    { value: `${Math.round(scenario.cover.minM)}–${Math.round(bore?.depthM.max ?? scenario.cover.maxM)} m`, label: "below the ground" },
    { value: String(scenario.boreholes.length), label: "boreholes first" },
    { value: String(scenario.crossPassages.length), label: "cross-passages" },
    { value: `~${Math.round(scenario.spoil.trucksPerDay / 10) * 10}`, label: "trucks a day, at peak" },
    { value: `~${scenario.spoil.boringMonths}`, label: "months of boring" },
  ];
  const roles: Site["role"][] = ["launch", "reception", "laydown"];

  return (
    <section class={open ? "cx open" : "cx"} aria-labelledby="cx-title">
      <header>
        <h2 id="cx-title">
          <button type="button" class="cx-fold" aria-expanded={open} aria-controls="cx-body" onClick={() => setOpen(!open)}>
            <LineIcon name="tunnel" size={18} />
            Construction scenario
            <LineIcon name="chevron" size={16} />
          </button>
        </h2>
        {open && (
          <button
            type="button"
            class="tool"
            aria-label="Show the whole tunnel on the map"
            title="Show the whole tunnel"
            onClick={() => {
              const all = overview(scenario);
              if (all) onFocus(all);
            }}
          >
            <LineIcon name="zoom" size={16} />
          </button>
        )}
      </header>
      <div id="cx-body" hidden={!open}>
        <p class="cx-label">{scenario.label}</p>
        <p class="cx-title">{scenario.title}</p>
        <ul class="cx-stats">
          {stats.map((s) => (
            <li key={s.label}>
              <span class="cx-stat">{s.value}</span>
              <span class="cx-stat-label">{s.label}</span>
            </li>
          ))}
        </ul>

        <Profile scenario={scenario} phase={phase} still={still} />

        <h3 class="cx-h">Steps</h3>
        <ol class="cx-stepper">
          {steps.map((s, i) => (
            <li key={s.id}>
              <button type="button" class={i === active ? "cx-dot is-active" : i < active ? "cx-dot is-done" : "cx-dot"} aria-current={i === active ? "step" : undefined} aria-label={`Step ${s.n}: ${s.title}`} title={s.title} onClick={() => go(i)}>
                {s.n}
              </button>
            </li>
          ))}
        </ol>
        {step && (
          <article class="cx-step" key={step.id}>
            {step.render && (
              <figure class="cx-render">
                <img src={step.render.url} alt={`Illustration: ${step.title.toLowerCase()}`} width={1600} height={900} loading="lazy" decoding="async" />
                <figcaption>Illustration, not a design</figcaption>
              </figure>
            )}
            <p class="cx-step-n">
              Step {step.n} of {steps.length} · {step.duration}
            </p>
            <h4 class="cx-step-title">{step.title}</h4>
            <p>{step.plain}</p>
            <div class="cx-notice">
              <p class="cx-notice-h">What residents would notice</p>
              <p>{step.whatResidentsNotice}</p>
            </div>
            {step.precedent && <p class="cx-precedent">{step.precedent}</p>}
            <div class="cx-nav">
              <button type="button" class="cx-btn" onClick={() => go(active - 1)} disabled={active === 0}>
                Previous
              </button>
              <button type="button" class="cx-btn" onClick={() => onFocus(step.mapFocus)}>
                Show on map
              </button>
              <button type="button" class="cx-btn cx-primary" onClick={() => go(active + 1)} disabled={active === steps.length - 1}>
                Next step
              </button>
            </div>
          </article>
        )}

        <h3 class="cx-h">Candidate sites, ranked</h3>
        {roles.map((role) => {
          const sites = scenario.sites.filter((s) => s.role === role);
          if (!sites.length) return null;
          return (
            <div key={role} class="cx-group">
              <p class="cx-eyebrow">{`${ROLE[role]}s, of ${scenario.candidates[role]} found`}</p>
              <ol class="cx-sites">
                {sites.map((s) => (
                  <li key={s.id}>
                    <button type="button" class="cx-site" onClick={() => onSite(s)}>
                      <span class={s.rank === 1 ? "cx-rank is-top" : "cx-rank"} aria-hidden="true">
                        {s.rank}
                      </span>
                      <span class="cx-site-main">
                        <span class="cx-site-name">{s.name}</span>
                        <span class="cx-site-meta">
                          {ha(s.areaM2)} open · {metres(s.distanceToLineM)} from the line
                        </span>
                      </span>
                      <span class="cx-score">
                        <span class="sr-only">{`${ROLE[role]} ${s.rank}, score `}</span>
                        {s.score}
                        <span class="sr-only"> out of 100</span>
                        <span class="cx-bar" aria-hidden="true">
                          <span style={{ width: `${s.score}%` }} class={s.score >= 70 ? "hi" : s.score >= 55 ? "mid" : "lo"} />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}

        <details class="cx-more">
          <summary>How sites are scored</summary>
          <ul>
            {scenario.weights.map((w) => (
              <li key={w.label}>{`${w.weight}: ${w.label}`}</li>
            ))}
          </ul>
        </details>
        <details class="cx-more">
          <summary>What this can't tell you</summary>
          <ul>
            {scenario.limits.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </details>
        <details class="cx-more">
          <summary>Sources</summary>
          <p>{scenario.basis}</p>
          <ul>
            {scenario.references.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
