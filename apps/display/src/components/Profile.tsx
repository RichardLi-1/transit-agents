// The tunnel's long-section: the ground, the two bores at depth, the launch portal and
// reception shaft, the boreholes and the crossings, with a boring machine that moves
// along the bore. What it shows follows the step picked. Ported from municipal-agents'
// construction panel (web/src/construction/Profile.tsx).
import { useMemo } from "preact/hooks";
import { along, drawing, H, type Phase, type Scenario, stage, W } from "../construction.ts";

type Props = { scenario: Scenario; phase: Phase; still: boolean };

export function Profile({ scenario, phase, still }: Props) {
  const d = useMemo(() => drawing(scenario), [scenario]);
  if (!d) return null;
  const now = stage(phase);
  const cover = `${Math.round(scenario.cover.minM)} to ${Math.round(scenario.cover.maxM)} m`;
  const label =
    `Long-section of the illustrative tunnel, ${Math.round(d.maxX)} m long: the ground, two bores ${cover} below it, ` +
    `the launch portal and reception shaft, ${d.holes.length} boreholes${d.crossings.length ? `, passing under ${d.crossings.map((c) => c.name).join(", ")}` : ""}. Height stretched ${d.exaggeration} times.`;
  const duration = "9s";
  return (
    <figure class={`cx-profile cx-phase-${phase}${still ? " is-still" : ""}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        <title>{label}</title>
        <defs>
          <linearGradient id="cx-soil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--cx-soil-top)" />
            <stop offset="1" stop-color="var(--cx-soil-deep)" />
          </linearGradient>
          <pattern id="cx-strata" width="22" height="9" patternUnits="userSpaceOnUse">
            <path d="M0 6 Q5.5 3 11 6 T22 6" fill="none" stroke="var(--cx-strata)" stroke-width="0.8" />
          </pattern>
          <clipPath id="cx-under">
            <path d={d.groundArea} />
          </clipPath>
        </defs>
        <path d={d.groundArea} fill="url(#cx-soil)" />
        <path d={d.groundArea} fill="url(#cx-strata)" opacity="0.55" />

        {d.crossings.map((c) => (
          <g key={c.name} class={`cx-xing cx-xing-${c.kind}`}>
            {c.kind === "river" ? (
              <path d={`M${c.x - 14} ${c.gy - 1} Q${c.x} ${c.gy + 8} ${c.x + 14} ${c.gy - 1} Z`} class="cx-water" />
            ) : c.kind === "rail" ? (
              <g class="cx-rail">
                <rect x={c.x - 12} y={c.gy - 3} width="24" height="2" />
                {[-9, -4, 1, 6].map((dx) => (
                  <rect key={dx} x={c.x + dx} y={c.gy - 4.5} width="2" height="5" />
                ))}
              </g>
            ) : (
              <g class="cx-deck">
                <rect x={c.x - 14} y={c.gy - 7} width="28" height="4" rx="1.5" />
                <rect x={c.x - 1} y={c.gy - 3} width="2" height="4" />
              </g>
            )}
            <line x1={c.x} x2={c.x} y1={c.gy - 10} y2={c.row ? 42 : 28} class="cx-leader" />
            <text x={c.x} y={c.row ? 38 : 24} text-anchor={c.x > W - 60 ? "end" : c.x < 60 ? "start" : "middle"} class="cx-xing-label">
              {c.label}
            </text>
          </g>
        ))}

        <path d={d.ground} class="cx-ground" />

        <g clip-path="url(#cx-under)">
          {d.holes.map((h, i) => (
            <line key={h.id} x1={h.x} x2={h.x} y1={h.y0} y2={h.y1} class="cx-hole" pathLength={1} style={{ animationDelay: `${(i % 60) * 40}ms` }} />
          ))}
        </g>

        <g class={now.bores ? "cx-bores" : "cx-bores is-ghost"}>
          <path d={d.far} class="cx-bore-far" />
          <path d={d.band} class="cx-bore-band" />
          {now.bores && (
            <path
              d={d.axis}
              class={`cx-bore-done${now.boring && !still ? " is-animating" : ""}${!now.boring || still ? " is-full" : ""}`}
              pathLength={1}
              style={{ animationDuration: duration }}
            />
          )}
          {d.passages.map((c) => (
            <line key={c.id} x1={c.x} x2={c.x + 4} y1={c.y + 3} y2={c.y - 2} class={now.passages ? "cx-cp is-on" : "cx-cp"} />
          ))}
        </g>

        {d.boxes.map((b) => (
          <g key={b.id} class={`cx-box${now.boxes ? " is-built" : ""}${phase === "portal" ? " is-active" : ""}`}>
            <rect x={b.x - b.w / 2} y={b.y0} width={b.w} height={b.y1 - b.y0} rx="2" />
            <text x={b.id === "launch" ? b.x - b.w / 2 : b.x + b.w / 2} y={b.y0 - 8} text-anchor={b.id === "launch" ? "start" : "end"} class="cx-box-label">
              {b.id === "launch" ? `Portal, ${b.depthM} m` : `Shaft, ${b.depthM} m`}
            </text>
          </g>
        ))}

        {now.bores && (now.boring || now.machine) && (
          <g class="cx-tbm" aria-hidden="true">
            {now.boring && !still ? (
              <g>
                <Machine />
                <animateMotion {...({ dur: duration, repeatCount: "indefinite", rotate: "auto", path: d.axis, calcMode: "paced" } as Record<string, string>)} />
              </g>
            ) : (
              <g transform={along(d.axisPts, now.machine === "start" ? 0.02 : now.machine === "end" ? 0.995 : 0.55)}>
                <Machine />
              </g>
            )}
          </g>
        )}

        <g class="cx-axis">
          <line x1={d.ticks[0]?.x ?? 0} x2={d.ticks.at(-1)?.x ?? W} y1={d.bottom + 12} y2={d.bottom + 12} />
          {d.ticks.map(({ t, x }, i) => (
            <g key={t}>
              <line x1={x} x2={x} y1={d.bottom + 9} y2={d.bottom + 15} />
              <text x={x} y={d.bottom + 26} text-anchor={i === 0 ? "start" : i === d.ticks.length - 1 ? "end" : "middle"}>
                {t === 0 ? "0" : `${(t / 1000).toFixed(1)} km`}
              </text>
            </g>
          ))}
        </g>
        <text x="8" y="10" class="cx-note">
          ← Science Centre
        </text>
        <text x={W - 8} y="10" text-anchor="end" class="cx-note">
          Sheppard →
        </text>
      </svg>
      <figcaption class="cx-caption">
        <span>
          <i class="cx-key cx-key-bore" aria-hidden="true" /> Two bores, {scenario.bores[0]?.diameterM ?? 6.5} m across
        </span>
        <span>
          <i class="cx-key cx-key-hole" aria-hidden="true" /> {d.holes.length} boreholes
        </span>
        <span>
          <i class="cx-key cx-key-box" aria-hidden="true" /> Portal and shaft
        </span>
        <span class="cx-scale">Height ×{d.exaggeration}</span>
      </figcaption>
    </figure>
  );
}

// A small boring machine pointing along +x: trailing gear, shield and cutterhead.
function Machine() {
  return (
    <g>
      <rect x="-20" y="-5" width="16" height="10" rx="2" class="cx-tbm-gear" />
      <rect x="-5" y="-6.5" width="13" height="13" rx="3" class="cx-tbm-shield" />
      <circle cx="9" cy="0" r="6.8" class="cx-tbm-head" />
      <g class="cx-tbm-spokes">
        <line x1="9" y1="-6" x2="9" y2="6" />
        <line x1="3" y1="0" x2="15" y2="0" />
      </g>
    </g>
  );
}
