# Design decisions

Why the design is the way it is, and what the owner still has to decide. An
independent reviewer tested the running code against the real TTC plan twice.
The design rules are in [system.md](system.md).

## 1. Agents cannot decide

A request with no token acted as a planner, and agents set the thresholds. Now
tokens are required by default, and open access warns at startup. Thresholds,
consultation and skill results count only once a planner sets, rates or accepts
them.

## 2. Citations are checked

Five ways past the check, and the fix for each:

- Reordered words passed, so "adopted" could come from "not adopted". Prose must
  now match exactly.
- A flipped sign turned Highland Creek's failing test into a pass. A negative
  value needs wording such as "decrease" or "savings".
- Any cell of a quoted table row passed. The row must match in order, with the
  value as its last cell.
- A quote wholly on the next page passed. A quote may run onto the next page but
  must start on the cited one.
- An agent could cite its own upload. Only documents from planners or agency
  systems can be cited.

Still open: the checker can't prove a cell's column, so table figures are flagged.

## 3. Rosedale

It was shown as a real override, dropped after feedback despite passing every
test. But consultation is one of the TTC's own tests, "the only qualitative
metric" (2026 plan, p. 114), so Rosedale didn't pass everything. Now findings
count in the analysis, split consultation reads "needs judgement", deciding
against it is not an override, and the demo no longer claims one.

## 4. The log

The reviewer judged the hash-chained log itself sound, but found:

- The tamper claim was oversold. It is now "tamper-evident to anyone who kept an
  earlier head hash".
- A member of the public's words couldn't be removed when retention rules or FOI
  require it. Content now sits outside the chain.
- Two figures depending on each other broke the study list. Cycles are now
  rejected on entry.
- Tracing a figure scanned the whole log. A trace now reads a stored position.
- Retried usage reports were counted twice. Writes now accept an idempotency key.

## 5. Time

Fast-forwarding to the review date summed forecasts into a total that rises
whatever happens, invented vehicles after the timetable ends on December 21, and
started measured data at nothing. Now the axis counts trial weeks, forecasts are
flat weekly rates, vehicles and the daily rhythm stop with the timetable, and
measured results show by week, with coverage against scheduled trips and "Too
few" below 20 departures.

## 6. The map

The custom WebGL renderer draws a tilted view fading into white. It stays, for
its scripted camera, 20 KB app and offline running, though the accessibility
score doesn't depend on it and MapLibre also runs without tiles. Now a flat 2D
map takes over if WebGL is missing or lost, the study line and vehicles no longer
fade, and moving rendering into a worker raised mobile Lighthouse performance
from 66 to 98.

## 7. Measurement

The collector ran inside the API, so every restart cut a gap in the trial
record. It counted only departures it saw, so cancelled trips raised the on-time
rate. Now the collector runs as its own process, results show coverage against
the timetable, and raw positions for the study routes are archived daily for
research.

The collector matched live trips against one timetable, bundled with the
service, but the TTC starts a new one every four to six weeks, with new trip IDs.
After the next change, on December 20, 2026, it would have matched nothing and
recorded no departures, without a word, until someone rebuilt the file and
redeployed. Now it checks the TTC's BusTime timetable at start and once a day,
and when the zip changes, builds the new timetable beside measurements.db and
uses it at once. Older timetables' trips stay with their dates, so each day
counts the trips of the timetable it ran. If most live 52 and 11 trips still go
unmatched for half an hour, it says so in the log and on Discord and checks
every hour, and `/health` shows the share that matched.

## 8. Evals

Guessing beat handing a judgement case to a planner, the rules-only control used
the answer key's test results, eight real decisions are too few, and public plans
can leak answers. Now hand-overs on judgement cases count as correct and are
reported apart, the control is called an upper bound for rules alone, counts are
reported beside rates, and changed-number copies and a sealed 2027 test address
leakage ([evals.md](evals.md)).

## 9. Brownfield

HASTUS and EMME had no sample, parser or format, and a changed spreadsheet with no
readable text was silently dropped. The claim is now file-level ingestion through
a watched folder, untested on real agency exports. Files are hashed by their
bytes, so changes always register.

## 10. Zoo history on the display

Rejected, because the owner's rule is that only dates from today on appear, and
the display stays minimal. The Zoo route's drift over three summers stays in
[benchmark.md](benchmark.md).

## 11. Fast rollout

The owner says construction is slow, so this must be fast. The challenge: a study
isn't a built project, so the comparison is a category error. Unresolved. The docs
make the claim the evidence supports: evidence in week 1 of a trial instead of at
the month-12 review, and a first study on day 1 from public data
([rollout.md](rollout.md)).

## 12. Digital twins

A twin plugs in as a skill. The service records what it predicted and what was
decided, and does not replace it.

## 13. GIS figures cite a dataset, not a page

A planner asks where-questions: who lives near a route, which neighbourhoods a
corridor reaches, how many people were hurt near it. The service answers them
with Turf.js on open datasets, as it does all arithmetic, never the model. Each
result is a layer on the study, which keeps its inputs and parameters, so it can
be made again.

A dataset has no pages, so a quote can't back its totals. A total is a figure of a
fourth kind, `spatial`: it names the layer and the total, and the service reads
the value from the layer it made, refusing any other. The layer names its dataset,
with the publisher, licence, address and the day it was fetched, which stand in
for a page, and trace_figure shows them. In an answer, a total is cited as
(dataset id, layer id), such as (census-da-2021, layer ttc-52-stops-400m-census),
never with a page.

Census totals are area-weighted: an area counts in proportion to its land inside
a layer. That assumes its people are spread evenly, so every such total says it
is an estimate. A buffer is a straight-line distance, not a walk along streets.

The data is in `services/api/assets/gis` (about 0.9 MB), made by
`scripts/build-gis-data.ts`, with its credits.

## 14. Glass over the map

The panes over the map are glass: the map shows through them, blurred. With CSS
backdrop-filter the browser blurs the map again under every pane on every frame
the map moves, the GPU's biggest cost in a drag, so the blur paused while the map
moved. Now the map's renderer blurs itself (`apps/display/src/map/glass.ts`): it
draws the map small, a texel to every two CSS pixels, blurs it under each pane,
reading only inside the pane as Chrome does, and lays the blur inside the pane's
round or squircle corners as it draws the map at full size, in the same pass. The
browser blurs nothing under those panes, and the blur stays while the map moves.

On a 150-step drag at 2× on an M4 (median of four interleaved runs), the
browser's draw work is 102 ms with the map's blur, against 97 ms with no blur,
114 ms with the blur paused and 588 ms with the browser blurring every pane. The
map's own passes are small, but on a GPU already busy the drag took about 30%
longer than with no blur, where the browser's blur took 110% longer. At rest the
two blurs differ by a fifth of a level in 255 on average.

The cards that move with the map, the menus and the toasts keep CSS blur, and
pause it while the map moves: a toast left blurring made a drag cost two and a
half times as much. So does every pane on the flat map and behind the other
tabs, where the map is still. Anyone who asks for less transparency, more
contrast or forced colours gets solid panes, with no blur at all.

## 15. Aerial photos

The map can show the ground as aerial photos, under Basemap. They are the City
of Toronto's orthoimagery, its latest year at 8 cm a pixel, which Toronto Open
Data publishes as Web Map Services under the Open Government Licence – Toronto:
anyone may copy, adapt and pass it on, with credit, which the map's foot gives
while the photos show. Google's 3D tiles were left for now. Ontario's SCOOP 2023
photos, of which six clips along Don Mills are in the references, are 0.5 m a
pixel, coarser than the City's everywhere they overlap, so they add nothing.

The display loads nothing from other sites, so `/v1/tiles/imagery/{z}/{x}/{y}`
fetches each tile from the City the first time it's asked for, with a 10-second
timeout, and keeps it under the data folder, which git ignores. It serves only
tiles over the city at zooms 10 to 18 (at 18 a pixel is about 0.43 m, a device
pixel at the map's nearest), so it is no open proxy, and the City's service needs
no key. Whole-city tiles at every zoom would be many gigabytes, so only what
people look at is fetched.

The map draws the photos itself, under the network, each tile a small grid laid
where its latitudes and longitudes fall on the map's metres, mip-mapped, and
fading toward the horizon as the network does (`apps/display/src/map/tiles.ts`).
Near the camera the tiles are finer, so a photo pixel is about a CSS pixel; at
most 120 show at once, six load at a time, coarsest first, and at most 200
stay on the GPU, about 70 MB. Over the photos the buses dim and the rail lines
keep their casings, the glass blurs the photos as it blurs the map, and in dark
the photos dim a little. The flat map draws the same tiles.

## For the owner to decide

- Keep the legend words "Live" and "Scheduled"? They are the display's only
  explanatory text.
- Keep the "Replay" tag in chat? It shows only while the scripted run plays.
- How to frame "fast" in the pitch (decision 11).
- A Sunday demo shows no live 52F, which doesn't run Sundays. The 11B does.
- The heritage register's corridor copy came from the City's map layer, which
  states no licence, though the Open Data register is under the Open Government
  Licence – Toronto. Keep it committed, or fetch the Open Data file instead?
