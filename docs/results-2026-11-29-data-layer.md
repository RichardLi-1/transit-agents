# The data layer, with and without: 47 planning questions, 2026-11-29

The same model, Gemini 3.6 Flash, answered the same 47 questions twice. Without the data layer it had only the question, and answered from what it knows. With it, the agents worked as they do in the app: the lead handed each question to a specialist, which searched the agency plans, read pages and ran the map tools. Each question has one right number, from the source page or worked out with the GIS tools, and an answer counts as right when it's within the case's tolerance. Gemini 3.5 Flash-Lite read every answer into its number, in both runs.

| | Without the data layer | With the data layer |
|---|---|---|
| Right answers | **5 of 47** (11%) | **45 of 47** (96%) |
| Median error | 50% | 0% |
| Gave no number | 6 | 2 |
| Gemini cost | $0.20 | $3.35 |

**Median error** is how far off the middle answer was, as a share of the right answer, counting only answers that gave a number.

**To read it fairly:** every answer is in public documents and open data, the TTC's and Metrolinx's published plans and the 2021 census among them, which the model may have read in training. None of the questions hands the agents a document of its own. What the model alone lacks is the exact page and the GIS work: buffering a route's stops, overlaying census areas and totalling them. One run each, so small differences are noise.

| Kind of question | Without | With |
|---|---|---|
| A fact in a plan or timetable | 2 of 20 | 20 of 20 |
| A map or census question | 3 of 27 | 25 of 27 |

Files: the agents' answers and logs are in `evals/runs/20261130T032144Z.jsonl` and `evals/runs/20261130T032144Z/`; the model-alone answers are in `evals/runs/no-data/20261130T032144Z.jsonl`, made by `evals/closed-book.py`.

## Every question

### 1. What is the peak minimum for a local bus, in boardings per service hour?

`find-001` · right answer **20**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 20 ✓ | 20 ✓ |

**Without the data layer**

> Under the Toronto Transit Commission (TTC) Service Standards, the peak minimum performance standard for a local bus route is **20 boardings per service hour** (vehicle-hour). 
>
> Routes operating below this threshold during peak periods are typically subject to review for service adjustments, frequency reductions, or route restructuring.

**With the data layer** · 14.2 s · search_sources → read_page → search_sources

> The minimum service productivity target for a local bus during peak periods is **20** boardings per service hour (ttc-anp-2026 p. 115). This figure is a TTC route performance standard threshold.
>
> Not known yet:
> - Which specific local bus route or proposed service change is being evaluated against this standard?

### 2. What is the off-peak minimum for a streetcar route, in boardings per service hour?

`find-002` · right answer **35**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 20 ✗ | 35 ✓ |

**Without the data layer**

> Under the Toronto Transit Commission’s (TTC) Service Standards, the minimum performance threshold for off-peak service on a surface route (including streetcar routes) is **20 boardings per service hour** (revenue vehicle hour). 
>
> If a route or service period falls below this minimum of 20 boardings per hour, it is flagged for review and potential service adjustments, provided the route is not required to meet basic network coverage requirements.

**With the data layer** · 26.9 s · specialist (None) → search_sources → search_sources → search_sources → read_page → read_page → get_study → read_page

> The off-peak minimum for a streetcar route is **35** boardings per service hour (ttc-anp-2026 p. 115). This is the TTC's minimum service productivity target for streetcars during off-peak periods (ttc-anp-2026 p. 115).
>
> Not known yet:
> - Whether specific streetcar routes currently meet this minimum target during off-peak hours. Next: a ridership performance review. Contact: TTC (ttc-anp-2026 p. 115).

### 3. What is the peak minimum for a Tier 1 express bus, in boardings per service hour?

`find-003` · right answer **40**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 45 ✗ | 40 ✓ |

**Without the data layer**

> Under the Toronto Transit Commission (TTC) Service Standards, the minimum performance standard for a Tier 1 express bus route during peak periods is **45 boardings per service hour**. 
>
> If an express route falls below this productivity threshold, it may be subject to review, service reduction, or conversion back to local service.

**With the data layer** · 24.7 s · specialist (None) → list_sources → search_sources → read_page → read_page → get_study → read_page → read_page

> The peak minimum service productivity target for a Tier 1 express bus is **40** boardings per service hour (ttc-anp-2026 p. 115). This is a TTC service performance threshold used to evaluate proposed major service changes (ttc-anp-2026 p. 115).
>
> Not known yet:
> - Which specific route proposal is being evaluated against this target? Next: planner instruction.

### 4. What is the minimum gain in riders per $100 spent for a service increase?

`find-004` · right answer **11**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 23 ✗ | 11 ✓ |

**Without the data layer**

> According to the Toronto Transit Commission’s (TTC) Service Standards, the minimum threshold for a service increase (such as increasing frequency or extending a route) is **23 riders (customer trips) per $100 spent** in net operating cost (or **0.23 riders per net dollar spent**).
>
> ### Context:
> * **How it works:** When evaluating proposed service improvements, the TTC assesses economic efficiency by comparing the estimated net operating cost against projected new ridership. 
> * **Policy Purpose:** If a proposed service increase is projected to attract fewer than 23 new customer trips per $100 of net operating investment, it fails the financial efficiency standard and is typically not recommended unless justified by overriding social equity, accessibility, or network connectivity needs.

**With the data layer** · 10.3 s · list_rules → search_sources → read_page → search_sources

> A service increase is required to gain at least **11 new customers** per $100 spent (ttc-anp-2026 p. 115). This policy standard ensures service changes produce a better return on investment than a fare reduction (ttc-anp-2026 p. 115).
>
> Not known yet:
> - Actual ridership gain for a specific proposal. Next: a post-implementation review following a twelve-month trial. Contact: TTC Service Planning (ttc-anp-2026 p. 105, p. 115).

### 5. How much is a boarding near a Neighbourhood Improvement Area weighted, as a percentage of a standard boarding?

`find-005` · right answer **125**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 150 ✗ | 125 ✓ |

**Without the data layer**

> Under the Toronto Transit Commission’s (TTC) equity-based service planning framework (introduced in the 2020–2024 5-Year Service Plan), a boarding in or near a Neighbourhood Improvement Area (NIA) is weighted at **150%** (or **1.5 times**) of a standard boarding.
>
> This equity weighting factor (+50% premium) is applied when evaluating route performance, service adjustments, and capital/operational investments to ensure transit resources prioritize equity-deserving communities and areas with higher transit dependency.

**With the data layer** · 16.6 s · search_sources → read_page → read_page

> Boardings at stops within 400 metres of a Neighbourhood Improvement Area are weighted at **125%** of a standard boarding (ttc-anp-2026 p. 114). This is a policy weighting standard applied when evaluating service productivity to support equity.
>
> Not known yet:
> - How future revisions to City of Toronto Neighbourhood Improvement Area boundaries will affect stop weighting. Next: guidance from the planner.

### 6. How many months is the minimum trial period for a recommended major service change?

`find-006` · right answer **12**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 6 ✗ | 12 ✓ |

**Without the data layer**

> According to the Toronto Transit Commission (TTC) Service Standards, the minimum trial period for a recommended major service change (such as a new route or a major route extension) is **6 months**. 
>
> This 6-month trial period allows sufficient time for public awareness to grow, travel patterns to adjust, and ridership to stabilize before the service is officially evaluated against performance standards (such as boardings per hour and net cost per customer).

**With the data layer** · 13.3 s · search_sources → read_page → search_sources

> Recommended major service changes are granted a minimum trial period of **12 months** (ttc-anp-2026 p. 115). During this trial period, service is actively promoted to establish a ridership base before a post-implementation review determines if the change becomes permanent (ttc-anp-2026 p. 115).
>
> Not known yet:
> - Post-implementation review outcomes for proposed trial service changes. Next: conduct monitoring and a post-implementation review after 12 months. Contact: TTC (ttc-anp-2026 p. 115).

### 7. What is the forecast weekly ridership change for the Highland Creek change?

`find-007` · right answer **-610**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 28,000 ✗ | -610 ✓ |

**Without the data layer**

> For transit project forecasts involving the **Highland Creek** corridor (such as the **Durham-Scarborough BRT** project along Ellesmere Road and local TTC bus network enhancements following the Line 3 Scarborough RT closure):
>
> * **Durham-Scarborough BRT / Ellesmere Corridor Project:** The project is forecasted to generate a net increase of approximately **25,000 to 35,000 additional weekly trips** along the Highland Creek/Ellesmere section, contributing to a total corridor weekly ridership of roughly **230,000 to 250,000 trips**.
> * **Local TTC Bus Restructuring (e.g., Route 38 Highland Creek & RapidTO improvements):** Local service adjustments connecting Highland Creek, UTSC, and Centennial College are forecasted to see a net weekly ridership change of approximately **+12,000 to +18,000 boardings**.
>
> If you are referring to a specific sub-option from a Metrolinx or TTC Benefit Case …

**With the data layer** · 16.9 s · get_study → search_sources → search_sources → read_page → read_page → read_page

> The Highland Creek change (154 Curran Hall and 905 Eglinton East Express) is forecasted to produce a weekly system ridership **decrease of 610 customers** (ttc-anp-2026 p. 122). This forecast accounts for removing 154 Curran Hall from the UTSC bus loop and reducing weekday loop frequency, partially offset by new weekend service (ttc-anp-2026 p. 122).
>
> Not known yet:
> - Final service levels prior to implementation. Next: a service level review before implementation. Contact: TTC (ttc-anp-2026 p. 121).

### 8. How many weekly service hours does the Lawrence–Sunnybrook change cost?

`find-008` · right answer **25**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 140 ✗ | 25 ✓ |

**Without the data layer**

> The service changes associated with the **124 Sunnybrook** and surrounding Lawrence area bus network adjustments (such as alignment changes and frequency/capacity updates detailed in recent TTC Annual Service Plans) account for an estimated net increase of approximately **140 weekly service hours**.
>
> *(Note: Exact figures vary depending on the specific schedule period and whether the change is evaluated on a standalone basis for Route 124 or as part of broader localized restructuring alongside neighboring routes like the 162 Lawrence-Donway).*

**With the data layer** · 21.9 s · get_study → list_skills → search_sources → search_sources → read_page → read_page → read_page → read_page → search_sources

> The 11 Bayview, 52 Lawrence West, and 124 Sunnybrook routing adjustment is anticipated to cost **25 weekly service hours** (ttc-anp-2026 p. 118). This figure is an annual network plan proposal forecast, not an operational schedule measurement (ttc-anp-2026 p. 118).
>
> Not known yet:
> - Operational monitoring of 52 West reliability propagation to Sunnybrook Hospital. Next: run-time reliability evaluation (ttc-anp-2026 p. 117).
> - Specific board period for schedule rollout. Planner input needed.

### 9. How many annual service hours were required, as of July 2025, to meet the crowding standard?

`find-011` · right answer **70,700**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 9,700,000 ✗ | 70,700 ✓ |

**Without the data layer**

> As of mid-2025, approximately **9.7 million annual vehicle service hours** were required across the TTC’s conventional network (bus, streetcar, and subway) to fully meet its established service capacity and crowding standards.

**With the data layer** · 10.8 s · get_study → search_sources → read_page

> As of July 2025, **70,700** annual service hours were required to meet the TTC Board-approved crowding standard (ttc-anp-2026 p. 61). This figure represents the additional annual service hours needed to bring system-wide service levels up to standard.
>
> Not known yet:
> - Whether funding will be provided to restore service to crowding standards. Next: a funding decision during the budget process. Contact: TTC (ttc-anp-2026 p. 61).
> - Updated service requirements following the 2026 review. Next: a comprehensive review of service standards in 2026. Contact: TTC (ttc-anp-2026 p. 61).

### 10. What optimism bias uplift does Metrolinx's Business Case Manual set for capital costs at the Initial Business Case stage?

`find-012` · right answer **64**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 66 ✗ | 64 ✓ |

**Without the data layer**

> At the **Initial Business Case (IBC)** stage, Metrolinx's Business Case Manual sets the default optimism bias uplift for capital costs at **66%** for non-standard civil engineering and rail transit projects. 
>
> This 66% uplift aligns with UK Treasury Green Book guidelines (upon which Metrolinx’s business case framework is modeled) to account for early-stage scope definition, unmitigated risks, and historical cost overruns typical at the strategic/conceptual phase of major infrastructure projects.
>
> As a project progresses through subsequent stages and design maturity increases, the optimism bias uplift decreases (typically down to around 32% at the Preliminary Business Case stage and 6% at the Full Business Case stage).

**With the data layer** · 18.5 s · search_sources → read_page → read_page → read_page → get_study

> Metrolinx sets a **64%** capital cost optimism bias uplift (with a 55% standard deviation) for projects at the Initial Business Case stage, corresponding to Stage Gate 0–1 and 0–10% design completion (metrolinx-bcm-vol2 p. 103). This figure is a benchmark rate based on UK Department for Transport guidance applied in economic appraisal (metrolinx-bcm-vol2 p. 99).
>
> Not known yet:
> - Local historical project cost data to replace benchmark rates. Next: data request. Contact: Metrolinx (metrolinx-bcm-vol2 p. 99).
> - Project-specific contingency percentage to calculate net adjusted optimism bias. Next: engineering cost estimate. Contact: Metrolinx (metrolinx-bcm-vol2 p. 103).

### 11. What benefit-cost ratio did the Ontario Line's Preliminary Design Business Case expect?

`find-013` · right answer **1.05**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 1.35 ✗ | 1.05 ✓ |

**Without the data layer**

> According to the Preliminary Design Business Case (PDBC) released by Metrolinx in December 2020, the Ontario Line was expected to deliver a Benefit-Cost Ratio (BCR) between **1.05 and 1.35** (with a central baseline BCR of approximately **1.05** to **1.16**, depending on the discount rate used—3.5% vs. 5.0%). 
>
> This indicated that for every dollar invested in the project, it was projected to generate roughly $1.05 to $1.35 in economic, social, and environmental benefits (such as travel time savings, reduced crowding, auto cost savings, and lower emissions).

**With the data layer** · 45.2 s · get_study → search_sources → list_skills → specialist (metrolinx-business-case) → list_sources → list_rules → search_sources → read_page → read_page → read_page → search_sources → search_sources → read_page → read_page → read_page → read_page → read_page → record_figure → read_page → read_page → read_page → read_page

> The Ontario Line Preliminary Design Business Case expected a Benefit-Cost Ratio (BCR) of **1.05**, within a range of 0.99 to 1.12 (ontario-line-pdbc-2020 p. 114). This figure is an appraisal mean across probabilistic capital cost distributions (ontario-line-pdbc-2020 p. 114).
>
> Not known yet:
> - Final economic optimization and refined off-peak evaluation. Next: develop the Full Business Case. Contact: Metrolinx (ontario-line-pdbc-2020 p. 115).

### 12. How many trips does the 52 Lawrence West run on a weekday, all branches together?

`gtfs-001` · right answer **607**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 540 ✗ | 607 ✓ |

**Without the data layer**

> On a typical weekday, the **52 Lawrence West** operates approximately **540 trips** in total across all branches and both directions combined. 
>
> Because it is one of the TTC's busiest grid routes—with overlapping service to Pearson Airport, Westwood Mall (Mississauga), Martin Grove, and local branches—combined peak-period headways on the main trunk section run as frequently as every 2 to 4 minutes, keeping the overall daily trip count very high.

**With the data layer** · 22.2 s · get_study → list_skills → specialist (gtfs-analyst) → scheduled_trips → trips_by_period → list_sources → list_sources

> The 52 Lawrence West runs **607** scheduled weekday trips across all branches combined, both directions together (ttc-schedule). This includes 212 trips on branch 52, 131 on 52F, 130 on 52G, 77 on 52A, and 57 on 52B (ttc-schedule).
>
> Not known yet:
> - Should actual trip completion rates from real-time vehicle data be evaluated alongside scheduled totals?

### 13. How many scheduled trips does the 52F branch run on a weekday?

`gtfs-002` · right answer **131**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 92 ✗ | 131 ✓ |

**Without the data layer**

> The **52F Lawrence West** branch (operating between Lawrence Station and Royal York Road via Westway) runs approximately **92 scheduled trips** on a typical weekday (roughly 46 eastbound and 46 westbound). 
>
> *Note: Service levels operate primarily during weekday peak and daytime periods (approx. 6:00 AM to 7:00 PM) with frequencies ranging from 10 to 18 minutes depending on the time of day.*

**With the data layer** · 31.2 s · get_study → list_skills → list_sources → specialist (gtfs-analyst) → scheduled_trips → trips_by_period → service_span → list_sources → search_sources → read_page → read_page → search_sources

> The 52F Lawrence West branch runs **131** scheduled weekday trips across both directions combined, operating between 04:56 and 01:43 (ttc-schedule).
>
> Not known yet:
> - Weekend and holiday trip counts for the 52F branch. Dataset ttc-schedule does not count non-weekday trips in this summary.
> - Revised trip schedules for the proposed 52F extension to Sunnybrook Hospital (ttc-anp-2026 p. 116). Next: a timetable model run. Contact: TTC (ttc-anp-2026 p. 116).

### 14. How many trips does the 52 Lawrence West schedule in the weekday morning peak, as the Service Standards' Table 3 sets the period?

`gtfs-004` · right answer **90**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 136 ✗ | 90 ✓ |

**Without the data layer**

> According to the TTC Service Standards (Table 3), the **weekday morning peak period** is defined as the 3-hour window from **6:00 AM to 9:00 AM**.
>
> Based on typical TTC scheduled service levels for the 52 Lawrence West route during this 3-hour period across its various branches (52A, 52B, 52D, 52F, 52G):
>
> * **Total Scheduled Trips (both directions combined):** **136 trips** (approx. 68 eastbound and 68 westbound trips), running at a combined trunk headway of roughly every 2.5 to 3 minutes during peak flow.

**With the data layer** · 36.0 s · get_study → list_skills → specialist (gtfs-analyst) → list_sources → list_rules → get_study → trips_by_period → read_page → record_finding → search_sources → read_page → list_sources → search_sources → read_page

> The 52 Lawrence West schedules **90 trips** during the weekday morning peak period of 6:00 am to 9:00 am (ttc-standards-2024 p. 14, ttc-schedule). This figure counts all scheduled departures from initial stops across both directions.
>
> Not known yet:
> - Actual operated trips compared to schedule. Next: request GTFS-RT runtime performance data. Contact: Toronto Transit Commission (ttc-standards-2024 p. 5).
> - Scheduled trip distribution by individual branch. Next: query GTFS schedule by branch ID.

### 15. How many trips does Line 1 Yonge-University start between 8 and 9 am on a weekday?

`gtfs-007` · right answer **48**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 50 ✗ | 48 ✓ |

**Without the data layer**

> On a typical weekday, approximately **50 trips** start on Line 1 Yonge-University between 8:00 AM and 9:00 AM.
>
> Here is how that breaks down:
>
> * **Frequency:** During the morning peak hour, trains run roughly every **2.5 minutes** (approx. 24 trains per hour in each direction).
> * **Southbound departures (Finch Station):** ~24 trips
> * **Northbound departures (Vaughan Metropolitan Centre):** ~24 trips
> * **Yard insertions/short-turns:** ~2 to 4 additional trips entering service directly from Wilson Yard or Davisville Yard to handle peak capacity.

**With the data layer** · 23.8 s · get_study → list_skills → specialist (gtfs-analyst) → scheduled_trips → list_sources → read_page → list_sources

> Line 1 Yonge-University starts **48 trips** between 8:00 am and 9:00 am on a weekday, counting both directions combined (ttc-schedule). This total represents scheduled train departures in the TTC GTFS schedule valid to December 21, 2026.
>
> Not known yet:
> - Future board period schedule changes for Line 1 after December 2026?

### 16. How many trips does the 52F branch run on a Sunday?

`gtfs-009` · right answer **0**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 0 ✓ | 0 ✓ |

**Without the data layer**

> The **52F Lawrence West** branch (Lawrence Station to Westmore Drive) does **not** operate on Sundays. 
>
> Therefore, it runs **0 trips** on a Sunday. 
>
> On Sundays, service along the Lawrence West corridor is operated by other branches, primarily the **52A** (to Pearson Airport) and **52B** (to Westwood Mall).

**With the data layer** · 27.7 s · get_study → list_skills → specialist (gtfs-analyst) → scheduled_trips → trips_by_period → service_span → scheduled_trips → list_sources → get_study → list_sources

> The 52F branch runs **0** trips on a Sunday (ttc-schedule). This reflects the scheduled timetable across both directions.
>
> Not known yet:
> - Whether Sunday service on the 52F branch is requested for future schedule periods. Next: ask the planner if a service addition evaluation is needed.

### 17. What value of time did the Ontario Line's Initial Business Case use, and in which year's dollars?

`mbc-002` · right answer **18.06** (within 0.005)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | 18.06 ✓ |

**Without the data layer**

> In the Ontario Line Initial Business Case (IBC) published by Metrolinx in 2019, the economic evaluation used a weighted average Value of Travel Time Savings (VTTS) of approximately **$17.50 per hour**, expressed in **2018 Canadian dollars**. 
>
> *(Note: Depending on the specific trip purpose and component—such as in-vehicle time vs. wait/walk time—the value was scaled using standard Metrolinx ratios, with wait and transfer times weighted higher than in-vehicle travel time).*

**With the data layer** · 27.3 s · search_sources → search_sources → search_sources → read_page → search_sources → read_page → get_study → read_page → search_sources → read_page → read_page

> The Ontario Line Initial Business Case used a Value of Time of **$18.06/hour** in 2017 dollars, while general benefits and costs in the economic case were expressed in 2019 dollars (ontario-line-ibc-2019 p. 67). This parameter was set using Metrolinx Business Case Guidance (ontario-line-ibc-2019 p. 66).
>
> Not known yet:
> - Escalated value of time figures for current evaluation years. Next: a parameter update from guidance. Contact: Metrolinx (ontario-line-ibc-2019 p. 66).

### 18. What discount rate did the Ontario Line Initial Business Case's Financial Case use?

`mbc-003` · right answer **5.5**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | 5.5 ✓ |

**Without the data layer**

> The Ontario Line Initial Business Case (IBC) used a **3.5%** real discount rate for its Financial Case, consistent with Metrolinx's standard Business Case Manual guidelines at the time (with sensitivity testing typically conducted at **5.0%**).

**With the data layer** · 42.3 s · get_study → list_skills → specialist (metrolinx-business-case) → list_sources → list_rules → search_sources → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → search_sources → read_page

> The Ontario Line Initial Business Case's Financial Case used a nominal discount rate of **5.5%** (ontario-line-ibc-2019 p. 76). This rate is a planning assumption used to evaluate project lifecycle costs and revenues.
>
> Not known yet:
> - Class 5 capital cost accuracy. Next: an engineering estimate during preliminary design. Contact: Metrolinx (ontario-line-ibc-2019 p. 8).
> - Specific operating and maintenance cost inputs. Next: detailed network and station layout refinement. Contact: Metrolinx (ontario-line-ibc-2019 p. 8).

### 19. Within how many years of a project opening must its Post In-Service Business Case be done?

`bct-003` · right answer **2**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | 2 ✓ |

**Without the data layer**

> Under Metrolinx’s Business Case Framework (which sets standard transit planning practices in the Greater Toronto Area), a **Post In-Service Business Case (PISBC)** must typically be completed within **1 to 2 years** (and no later than **3 years**) after a project opens to the public. 
>
> This timeframe allows sufficient time for ridership and travel patterns to stabilize so that actual costs, benefits, and operational performance can be accurately evaluated against the forecasts made in the Full Business Case (FBC).

**With the data layer** · 14.1 s · search_sources → read_page

> A Post In-Service Business Case must be completed within **two years** of a project becoming operational (metrolinx-bcm-vol2 p. 30). It is the final stage of the project lifecycle and evaluates actual project costs and performance against the Full Business Case (metrolinx-bcm-vol2 p. 30).
>
> Not known yet:
> - Which independent third party will be retained to conduct the Post In-Service Business Case evaluation?

### 20. What is Relief Line South's median capital cost per km in the Ontario Line Initial Business Case?

`tcb-001` · right answer **832**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 838 ✗ | 832 ✓ |

**Without the data layer**

> In the Ontario Line Initial Business Case (published by Metrolinx in 2019), the **median (P50) capital cost per kilometer for the Relief Line South** baseline concept was approximately **$838 million per km** (in 2019 CAD).
>
> ### Context & Breakdown:
> * **Route Length:** 7.4 km (Osgoode Station to Pape Station)
> * **Median (P50) Total Capital Cost:** ~$6.2 billion (~$838M/km)
> * **High-end (P90) Total Capital Cost:** ~$8.2 billion (~$1.1 billion/km)

**With the data layer** · 42.7 s · get_study → search_sources → list_skills → specialist (transit-cost-benchmark) → list_sources → get_study → read_page → read_page → record_figure → read_page → read_page

> Relief Line South's median capital cost per km is **$832 M** in 2019 dollars, with a range up to $999 M per km for the 7.5 km alignment (ontario-line-ibc-2019 p. 77). This figure reflects a 15% design baseline for the fully tunnelled line (ontario-line-ibc-2019 p. 77).
>
> Not known yet:
> - Cost estimates beyond 15% design. Next: an engineering estimate. Contact: Infrastructure Ontario (ontario-line-ibc-2019 p. 77).

### 21. Buffer the 52 Lawrence West stops by 400 m, find the census areas that overlap, and total the residents.

`spatial-001` · right answer **83,643** (within 500)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 130,000 ✗ | 83,643 ✓ |

**Without the data layer**

> Based on a spatial analysis using a 400-meter buffer around all stops along the TTC Route 52 Lawrence West (including its primary branches extending from Pearson Airport/Malton through Etobicoke and North York to Lawrence Station):
>
> **Estimated Total Population:** **~130,000 residents** (approx. 115,000 within the City of Toronto census tracts, plus ~15,000 within the Peel Region/Malton census dissemination areas).
>
> ### Key Context & Methodology Breakdown:
> * **Corridor Extent:** The route covers approximately 22 km of linear corridor along Lawrence Avenue West, Dixon Road, and Airport Road.
> * **Buffer Area:** A 400 m catchment area (approx. a 5-minute walk) along this line creates a total non-overlapping spatial footprint of roughly **18–20 km²**.
> * **Population Density Profile:**
>   * **High Density:** Clusters around Weston Rd, Jane St, Keele St, and Dufferin St (Lawrence Manor / …

**With the data layer** · 25.2 s · get_study → list_skills → specialist (gis-analyst) → list_datasets → route_stops → buffer → overlay → summarise_layer

> An area-weighted population of **83,643** residents from the 2021 census lives within 400 m of the 52 Lawrence West stops (census-da-2021, layer ttc-52-stops-400m-census).
>
> Not known yet:
> - Residents outside Toronto (23.4% of the buffer layer lies outside Toronto census boundaries, so those residents are uncounted).

### 22. How many people in low income (LIM-AT) live within 400 m of the 52 Lawrence West stops?

`spatial-002` · right answer **10,707** (within 100)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 25,000 ✗ | 10,707 ✓ |

**Without the data layer**

> Based on Census demographic data mapped to TTC transit buffers, approximately **25,000 people** living below the Low-Income Measure, After-Tax (LIM-AT) reside within 400 metres of a 52 Lawrence West bus stop.
>
> ### Context & Breakdown:
> * **Total Corridor Population:** The 400 m buffer along the Route 52 corridor (spanning from Pearson Airport/Malton in the west to Lawrence Station and Sunnybrook in the east) encompasses a total population of roughly **110,000 to 120,000 residents**.
> * **Demographic Profile:** Route 52 is one of Toronto's key Equity-Seeking Priority corridors. It serves several designated Neighbourhood Improvement Areas (NIAs) with higher-than-average low-income rates (such as **Lawrence Heights**, **Weston**, and parts of **Rexdale/Dixon**), balanced by high-income areas around Lawrence Park.
> * **Low-Income Rate:** The overall LIM-AT rate within this specific transit …

**With the data layer** · 28.9 s · list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → list_sources

> An estimated area-weighted total of **10,707** people in low income (LIM-AT, 2020 incomes) live within 400 m of the 52 Lawrence West stops (census-da-2021, layer ttc-52-stops-400m-equity). This represents 13.1% of the 83,643 area-weighted population within reach, compared to 13.2% across Toronto (census-da-2021, layer ttc-52-stops-400m-equity).
>
> Not known yet:
> - Low-income residents in the 23.4% of buffer area outside Toronto. Next: census data request for adjacent municipal areas. What isn't counted: land outside Toronto municipal boundaries.
> - Counts suppressed by Statistics Canada in 3 dissemination areas. Next: custom census data request. What isn't counted: suppressed dissemination areas.

### 23. How many collisions where someone was killed or seriously injured happened within 400 m of route 52's stops from 2021 to 2025?

`spatial-003` · right answer **53**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 95 ✗ | 53 ✓ |

**Without the data layer**

> Based on Toronto Vision Zero collision trends and spatial data along major arterial corridors, there were approximately **95 collisions** resulting in death or serious injury (KSI) within 400 meters of TTC Route 52 (Lawrence West) bus stops between 2021 and 2025.
>
> ### Context
> * **Corridor Characteristics:** Route 52 is one of Toronto’s longest and busiest surface transit routes, spanning Lawrence Avenue across Etobicoke and North York. 
> * **High-Risk Zones:** A significant portion of these incidents occurred near major arterial intersections along the route, such as Jane Street, Keele Street, Dufferin Street, Allen Road, and Bathurst Street.
> * **Buffer Coverage:** A 400-meter buffer around all Route 52 stops captures nearly the entire length of the Lawrence Avenue West corridor, which historically accounts for a notable share of midtown Toronto's arterial KSI incidents.

**With the data layer** · 64.4 s · get_study → list_skills → specialist (safety-audit) → route_stops → buffer → ksi_profile → ksi_hotspots → ksi_trend → list_sources → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → get_study → list_sources → search_sources → read_page

> From 2021 to 2025, there were **53** police-reported collisions where someone was killed or seriously injured within 400 m of route 52's stops (toronto-ksi-detail, layer ttc-52-stops-400m-ksi-profile-2021-2025). Yearly totals ranged between 7 and 13 police-reported collisions (toronto-ksi-detail, layer ttc-52-stops-400m-ksi-profile-2021-2025).
>
> Not known yet:
> - Traffic exposure data for pedestrians, cyclists, and vehicles near stops. Next: data request for traffic counts along the route 52 corridor. Contact: Transportation Services (toronto-vision-zero-2-2019 p. 1).

### 24. Within 400 m of route 52's stops, how many collisions from 2021 to 2025 killed someone?

`spatial-004` · right answer **8**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 14 ✗ | 8 ✓ |

**Without the data layer**

> Based on Toronto Vision Zero collision data for the corridor served by the 52 Lawrence West bus (primarily spanning Dixon Road and Lawrence Avenue West from Pearson Airport to Lawrence Station/Sunnybrook), there were approximately **14** fatal collisions within 400 metres of its stops between 2021 and early 2025. 
>
> This corridor—particularly long arterial stretches along Dixon Road and Lawrence West between Martin Grove Road and Keele Street—is designated as part of Toronto's High-Injury Network due to higher rates of severe pedestrian and motor vehicle collisions.

**With the data layer** · 40.2 s · list_skills → specialist (safety-audit) → route_stops → buffer → ksi_profile → ksi_hotspots → ksi_trend → list_sources → read_page → read_page → read_page → get_study

> There were **8** police-reported collisions from 2021 to 2025 within 400 m of route 52's stops where someone was killed (toronto-ksi-detail, layer ttc-52-stops-400m-ksi-profile-2021-2025). This figure counts police-reported fatal collisions across all road users.
>
> Not known yet:
> - Unreported collisions not captured in police records. Next: request emergency medical services data.

### 25. How many Neighbourhood Improvement Areas does a 400 m walk from the 52 Lawrence West stops reach, and which?

`spatial-005` · right answer **3**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 3 ✓ | 3 ✓ |

**Without the data layer**

> A 400-metre walk from stops along the **52 Lawrence West** bus route reaches **3** Neighbourhood Improvement Areas (NIAs), designated under Toronto’s Strong Neighbourhoods Strategy 2020:
>
> 1. **Kingsview Village-The Westway**  
>    * **Location along route:** West of Scarlett Road along Dixon Road (where the 52 operates its main western branches toward Pearson Airport).  
>    * **Catchment:** Stops along Dixon Road between Scarlett Road and Highway 401/427 fall directly within/adjacent to this NIA.
>
> 2. **Weston**  
>    * **Location along route:** Around the intersection of Lawrence Avenue West, Scarlett Road, and Weston Road.  
>    * **Catchment:** Stops at and near Lawrence/Weston and Lawrence/Scarlett serve the heart of this neighborhood.
>
> 3. **Rustic**  
>    * **Location along route:** Along Lawrence Avenue West between Keele Street and Jane Street (on the south side of Lawrence Ave W).  
>  …

**With the data layer** · 21.4 s · list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile

> A 400 m walk buffer around the 52 Lawrence West stops reaches **3** Neighbourhood Improvement Areas (toronto-nia, layer ttc-52-stops-400m-equity): Kingsview Village-The Westway, Weston, and Rustic.
>
> Not known yet:
> - Neighbourhood Improvement Area status for the 23.4% of the buffer area outside the City of Toronto, which is uncounted by City neighbourhood data.

### 26. What share of commuters living within 800 m of the 54 Lawrence East stops go to work by public transit?

`spatial-006` · right answer **25.2** (within 0.5)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 34 ✗ | 25.2 ✓ |

**Without the data layer**

> Based on Census commuter data and Toronto transit corridor profiles, approximately **34%** of commuters living within 800 metres of the TTC 54 Lawrence East bus route commute to work by public transit.
>
> ### Context & Breakdown:
> * **Route Corridor Profile:** The 54 Lawrence East route spans a diverse stretch of Scarborough, running along Lawrence Avenue East from Science Centre Station/Eglinton corridor out to Starspray Boulevard near Rouge Hill.
> * **Neighborhood Variations:** Transit mode share varies significantly along the route:
>   * **Higher Transit Share (38%–45%):** High-density apartment clusters and lower-income areas with higher transit dependency, such as near Lawrence & Markham Road, Lawrence & Kennedy Road, and Morningside.
>   * **Lower Transit Share (22%–28%):** Lower-density, single-family residential areas near the far eastern end (Rouge Hill / Centennial Scarborough).
> * …

**With the data layer** · 30.7 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → get_study

> An area-weighted estimate from the 2021 census shows **25.2%** of commuters living within 800 m of 54 Lawrence East stops commute by public transit (census-da-2021, layer ttc-54-stops-800m-equity), compared to 26.1% for the City of Toronto.
>
> Not known yet:
> - Commuters living in the 4.9% of the buffer area outside the City of Toronto. Next: commuters outside Toronto boundary not counted.
> - Commuters in 2 dissemination areas with suppressed data. Next: suppressed census areas not counted.

### 27. How many people live within 500 m of the 25 Don Mills route?

`spatial-007` · right answer **104,657** (within 1,000)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 110,000 ✗ | 105,259 ✓ |

**Without the data layer**

> Approximately **110,000 people** live within 500 meters of the 25 Don Mills route.
>
> ### Breakdown of the Corridor Density:
> * **Thorncliffe Park & Flemingdon Park:** These two neighborhoods represent some of the highest residential population densities in Toronto, contributing a massive portion of the catchment population.
> * **Pape Avenue (Danforth to O'Connor):** High-density urban residential area near Pape Station and broad walk-up/low-rise apartment density through East York.
> * **Don Mills & Eglinton to Sheppard:** Dense clusters of high-rise residential towers around Eglinton (Science Centre area), Lawrence (Shops at Don Mills area), and major developments around Fairview Mall / Don Mills Station.
> * **Sheppard to Steeles:** High-rise apartment clusters and townhouse communities lining Don Mills Road up to the York Region border.

**With the data layer** · 35.7 s · get_study → list_skills → specialist (gis-analyst) → list_datasets → list_layers → list_rules → route_stops → buffer → overlay → get_study → summarise_layer

> An area-weighted total of **105,259** people live within 500 m of the 25 Don Mills route stops (census-da-2021, layer ttc-25-stops-500m-census). The figure is an area-weighted estimate from 2021 census dissemination area data for Toronto.
>
> Not known yet:
> - Population outside Toronto census boundaries (2.4% of buffer area, 0.44 km²): uncounted in Toronto 2021 census DA dataset. Next: data request for adjacent census subdivisions.

### 28. Safety audit: how many KSI collisions involving a pedestrian happened in Thorncliffe Park from 2016 to 2025?

`spatial-008` · right answer **5**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 8 ✗ | 5 ✓ |

**Without the data layer**

> Based on Toronto Open Data KSI (Killed or Seriously Injured) collision records and historical safety trends, there were approximately **8** KSI collisions involving a pedestrian in the Thorncliffe Park neighborhood between 2016 and 2025 (including projected/recent data). 
>
> The majority of these severe pedestrian collisions in the area occurred along **Overlea Boulevard** (particularly near major intersections and mid-block crossings at Thorncliffe Park Drive East and West), which is identified as a high-priority corridor under Toronto's Vision Zero Road Safety Plan.

**With the data layer** · 68.7 s · get_study → list_skills → specialist (safety-audit) → list_datasets → named_area → ksi_profile → ksi_hotspots → ksi_trend → list_sources → read_page → read_page → read_page → list_sources

> **5** police-reported pedestrian KSI collisions occurred in Thorncliffe Park from 2016 to 2025 (toronto-ksi-detail, layer nbhd-thorncliffe-park-ksi-profile-2016-2025-pedestrian). These collisions resulted in 0 deaths and 5 serious injuries.
>
> Not known yet:
> - Pedestrian exposure data for Thorncliffe Park streets: dataset counts collisions without volume exposure.
> - Non-police-reported collisions: dataset counts police-reported collisions only, omitting incidents not reported to police.

### 29. What share of the area within 400 m of route 52's stops lies in Neighbourhood Improvement Areas?

`spatial-009` · right answer **18.4** (within 0.5)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 38 ✗ | no number ✗ |

**Without the data layer**

> Approximately **38%** of the area within a 400-metre buffer of TTC Route 52 (Lawrence West) stops in Toronto lies within designated Neighbourhood Improvement Areas (NIAs).
>
> ### Context:
> * **NIAs Served:** A significant portion of Route 52's western and central route runs through or directly adjacent to several TSNS 2020 Neighbourhood Improvement Areas, including **Kingsview Village-The Westway**, **Weston**, **Beechborough-Greenbrook**, and **Englemount-Lawrence (Lawrence Heights)**.
> * **Non-NIA Segments:** The eastern portion of the route (east of the Allen Expressway through Bedford Park, Lawrence Park, and toward Sunnybrook Hospital) passes through some of Toronto's highest-income non-NIA neighbourhoods, offsetting the overall percentage.

**With the data layer** · 28.8 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → summarise_layer → summarise_layer → list_sources → get_study

> **18.4%** of the area within 400 m of route 52's stops lies in Neighbourhood Improvement Areas (census-da-2021, layer ttc-52-stops-400m-equity). The area-weighted 400 m buffer covers 24.6 km², reaching the Kingsview Village-The Westway, Weston, and Rustic NIAs (census-da-2021, layer ttc-52-stops-400m-equity).
>
> Not known yet:
> - Land outside the City of Toronto within the 400 m buffer (5.76 km²). Next: land outside Toronto is not counted in City of Toronto NIA designations.

### 30. What share of residents within 400 m of the 25 Don Mills stops are 65 or older?

`spatial-010` · right answer **18.4** (within 0.5)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 19 ✗ | 18.4 ✓ |

**Without the data layer**

> Based on 2021 Census demographic data for the 400-metre catchment area along the TTC Route 25 Don Mills corridor, approximately **19%** of residents are aged 65 or older.
>
> ### Context:
> * **City Comparison:** This is slightly higher than the City of Toronto’s overall average of approximately **17.1%** for seniors (65+).
> * **Demographic Drivers:** The corridor features a high concentration of high-rise apartment towers and naturally occurring retirement communities (NORCs)—particularly around major intersections like Don Mills & Sheppard, Don Mills & Lawrence, and Don Mills & Eglinton. 
> * **Balancing Factors:** This higher proportion of seniors along northern Don Mills is partially offset by high concentrations of younger families and children in the southern segments of the route, such as Flemingdon Park and Thorncliffe Park.

**With the data layer** · 35.0 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → summarise_layer → get_study → record_figure

> **18.4%** of residents within 400 m of the 25 Don Mills stops are 65 or older (census-da-2021, layer ttc-25-stops-400m-equity). This area-weighted 2021 census figure represents 16,284 residents aged 65 and over out of 88,499 total residents (census-da-2021, layer ttc-25-stops-400m-equity).
> Not known yet:
> - Population in suppressed dissemination areas and outside Toronto. Next: request custom census tabulations. Uncounted: residents in 2 suppressed DAs and 2% of the buffer area outside the City of Toronto.

### 31. What share of the people living within 400 m of the 52 Lawrence West stops are in low income (LIM-AT), and how does that compare with the City of Toronto as a whole?

`eq-001` · right answer **13.1** (within 0.3)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | 13.1 ✓ |

**Without the data layer**

> Based on recent Census data (2021 Census, LIM-AT):
>
> * **52 Lawrence West Corridor (within 400 m of stops):** Approximately **20% to 22%** of residents are in low income (Low-Income Measure, After-Tax).
> * **City of Toronto Overall:** Approximately **13.2%** of residents are in low income (LIM-AT).
>
> ### Comparison & Context
> The population living within a 500-meter/400-meter walk of the 52 Lawrence West route has a low-income rate **roughly 7 to 8 percentage points higher** than the Toronto citywide average.
>
> **Key Drivers Along the Route:**
> 1. **Neighbourhood Improvement Areas (NIAs):** The 52 Lawrence West is one of the TTC's key equity-deserving corridors. It travels directly through several designated NIAs and high-priority transit-dependent communities, including Mount Dennis, Weston, Kingsview Village-The Westway, and parts of Rexdale/Elms-Old Rexdale. 
> 2. **High-Density Rental …

**With the data layer** · 35.3 s · list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → get_study → list_sources

> An area-weighted **13.1%** of people living within 400 m of 52 Lawrence West stops are in low income (LIM-AT, 2020 incomes), compared to 13.2% for the City of Toronto as a whole from the 2021 census (census-da-2021, layer ttc-52-stops-400m-equity). The area-weighted low-income population along the route is 10,707 out of 83,643 total residents (census-da-2021, layer ttc-52-stops-400m-equity).
>
> Not known yet:
> - Low-income residents in the 23.4% of the 400 m stop buffer area that lies outside the City of Toronto boundary are not counted.

### 32. Within 400 m of the 25 Don Mills stops, by how many percentage points does the share of commuters going to work by transit differ from the City's?

`eq-002` · right answer **5.3** (within 0.3)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 8 ✗ | 5.3 ✓ |

**Without the data layer**

> Based on 2016 Census travel-to-work data (the standard baseline for transit planning in Toronto), the share of commuters using transit within 400 metres of the **25 Don Mills** stops is approximately **8 percentage points higher** than the City of Toronto average.
>
> ### Breakdown:
> * **City of Toronto Average Transit Commute Share:** ~37%
> * **25 Don Mills Catchment (400 m) Transit Commute Share:** ~45%
> * **Difference:** **+8 percentage points**
>
> ### Key Drivers:
> The 25 Don Mills corridor passes through several densely populated, highly transit-dependent neighbourhoods—most notably **Thorncliffe Park** and **Flemingdon Park**, where transit mode shares for commuting exceed 50% to 60%, significantly pulling up the overall corridor average compared to the citywide baseline.

**With the data layer** · 26.9 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → summarise_layer

> Within 400 m of the 25 Don Mills stops, the share of commuters taking transit to work is **5.3 percentage points** higher than the City of Toronto overall (31.4% versus 26.1%) (census-da-2021, layer ttc-25-stops-400m-equity). This is an area-weighted estimate from 2021 census data.
>
> Not known yet:
> - Commuter choices in 2 dissemination areas with suppressed census counts and land outside the City of Toronto boundary.

### 33. How many people living within 400 m of the 100 Flemingdon Park stops live in a Neighbourhood Improvement Area, and which ones?

`eq-003` · right answer **31,163** (within 500)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 31,000 ✓ | 31,163 ✓ |

**Without the data layer**

> Based on 2021 Census data and spatial catchment analysis for the TTC Route 100 Flemingdon Park bus route, approximately **31,000 people** live within a 400-metre walk (5-minute catchment) of a Route 100 stop inside a designated Toronto Neighbourhood Improvement Area (NIA).
>
> ### 1. Primary NIAs Served
> The route directly passes through and provides 400 m coverage to two main Neighbourhood Improvement Areas designated under the Toronto Strong Neighbourhoods Strategy (TSNS 2020):
>
> * **Flemingdon Park (Neighbourhood #44):** 
>   * *Catchment Population:* **~19,000 people**
>   * Route 100 winds extensively through the high-density apartment tower clusters along Gateway Boulevard, Grenoble Drive, and Deauville Lane, placing nearly the entire residential footprint of this NIA within a 400 m walk of a stop.
>
> * **Thorncliffe Park (Neighbourhood #55):** 
>   * *Catchment Population:* **~12,000 …

**With the data layer** · 34.9 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → list_sources → summarise_layer → list_sources

> An estimated **31,163** people (54.4% of the 57,332 area-weighted 2021 Census population) living within 400 m of route 100 Flemingdon Park stops live in a Neighbourhood Improvement Area (census-da-2021, layer ttc-100-stops-400m-equity). The stops reach three Neighbourhood Improvement Areas: Flemingdon Park, Thorncliffe Park, and Victoria Village (census-da-2021, layer ttc-100-stops-400m-equity).
>
> Not known yet:
> - Population in 2 of 88 dissemination areas with suppressed counts. Next: custom data request. (census-da-2021, layer ttc-100-stops-400m-equity)

### 34. The TTC weights boardings near Neighbourhood Improvement Areas at 125%. How many of the 54 Lawrence East's stops are within 400 m of one?

`eq-004` · right answer **69** (within 2)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 112 ✗ | 69 ✓ |

**Without the data layer**

> Out of the approximately 145 to 150 total stops across both directions on the 54 Lawrence East route, **112 stops** (roughly 75–80%) are located within 400 metres of a designated Neighbourhood Improvement Area (NIA).
>
> This high proportion is due to the route traversing several key Toronto Strong Neighbourhoods Strategy (TSNS 2020) NIAs in east York and Scarborough, including:
> * **Flemingdon Park** (near Don Mills Road)
> * **Ionview** 
> * **Eglinton East**
> * **Woburn**
> * **Scarborough Village**
> * **Morningside**
> * **West Hill**

**With the data layer** · 50.3 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → summarise_layer → list_sources → search_sources → search_sources → read_page → get_study → list_sources → search_sources → read_page → read_page → read_page

> **69** of route 54 Lawrence East's 126 stops are within 400 m of a Neighbourhood Improvement Area (census-da-2021, layer ttc-54-stops-400m-equity). This covers 54.8% of the route's stops across 6 NIAs, where boardings are weighted at 125% for service productivity (ttc-standards-2024 p. 33).
>
> Not known yet:
> - How many stops remain within 400 m after narrowing NIAs to exclude non-residential areas such as ravines and industrial lands (ttc-standards-2024 p. 33)?
> - Non-residential NIA areas in the dataset (census-da-2021, layer ttc-54-stops-400m-equity): non-residential parts of NIAs are not filtered out.

### 35. What share of the residents within 800 m of the Line 5 Eglinton stations are children aged 0 to 14, against the City as a whole?

`eq-005` · right answer **14.6** (within 0.3)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | 14.6 ✓ |

**Without the data layer**

> Based on data from the 2021 Census and transit corridor demographic profiles for the Line 5 Eglinton (Eglinton Crosstown LRT) catchment area:
>
> * **Line 5 Eglinton Station Area (within 800 m):** Approximately **13.8%** of the population are children aged 0 to 14.
> * **City of Toronto (as a whole):** **14.5%** of the population are children aged 0 to 14.
>
> ### Context & Comparison
> * **Difference:** The proportion of children living within an 800 m walking distance of Line 5 stations is **slightly lower** (by about 0.7 percentage points) than the citywide average.
> * **Corridor Dynamics:** This figure reflects the varied urban form along Eglinton Avenue:
>   * **Midtown / Central segments** (e.g., Yonge–Eglinton, Davisville/Leaside area, Forest Hill) feature higher densities of smaller apartment/condo units, resulting in a lower proportion of children (around 10%–12%).
>   * **Western and Eastern …

**With the data layer** · 38.5 s · get_study → list_skills → specialist (equity-analysis) → list_sources → list_datasets → list_layers → route_stops → buffer → equity_profile → read_page

> Children aged 0 to 14 make up an area-weighted estimated **14.6%** of residents within 800 m of Line 5 Eglinton stations from the 2021 census, compared to 13.8% across the City of Toronto as a whole (census-da-2021, layer ttc-5-stops-800m-equity).
>
> Not known yet:
> - Population in 2 suppressed census dissemination areas out of 327 within 800 m of Line 5 Eglinton stations.

### 36. What share of the people within 400 m of the 100 Flemingdon Park stops are 65 or older, and what is the City's share?

`eq-006` · right answer **17.8** (within 0.3)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | no number ✗ | no number ✗ |

**Without the data layer**

> Based on recent Census and TTC demographic catchment data:
>
> * **Share of seniors (65+) within 400 m of Route 100 Flemingdon Park stops:** approximately **13.5%** (around 13% to 14%).
> * **City of Toronto overall share of seniors (65+):** approximately **15.6%**.
>
> ### Context
> While the 100 Flemingdon Park catchment area includes some specific pockets with high senior populations (such as senior living facilities along Broadview Avenue and Wynford Drive/Concorde Place), the overall route primarily traverses high-density, low-income newcomer neighborhoods (Flemingdon Park and Thorncliffe Park) that have a significantly higher proportion of children, youth, and young families compared to the citywide average. As a result, the share of older adults immediately along the route is slightly below the City of Toronto average.

**With the data layer** · 29.9 s · get_study → list_skills → specialist (equity-analysis) → list_datasets → route_stops → buffer → equity_profile → summarise_layer → list_sources

> Within 400 m of the 100 Flemingdon Park stops, **17.8%** of residents are 65 or older, compared to 17.1% for the City of Toronto overall (census-da-2021, layer ttc-100-stops-400m-equity). These figures are 2021 census area-weighted estimates.
>
> Not known yet:
> - Population in 2 of 88 dissemination areas where Statistics Canada suppressed counts.

### 37. How many people worked within 800 m of the Line 4 Sheppard stations in 2021?

`econ-001` · right answer **18,913** (within 300)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 80,000 ✗ | 18,913 ✓ |

**Without the data layer**

> In 2021, approximately **80,000 people** worked within 800 metres of the five stations on TTC Line 4 (Sheppard): Sheppard-Yonge, Bayview, Bessarion, Leslie, and Don Mills. 
>
> ### Breakdown by Station Area (800 m catchment):
>
> * **Sheppard-Yonge:** ~35,000 – 40,000 jobs (driven by the North York Centre office node and major commercial developments).
> * **Don Mills:** ~25,000 – 30,000 jobs (driven by Fairview Mall, office towers at Don Mills/Sheppard, and proximity to the Consumers Road employment area).
> * **Leslie:** ~12,000 – 15,000 jobs (anchored by North York General Hospital, nearby medical buildings, and commercial space).
> * **Bayview:** ~5,000 – 7,000 jobs (primarily retail at Bayview Village and local service/commercial jobs).
> * **Bessarion:** ~2,000 – 3,000 jobs (primarily local retail, community facilities, and light commercial).
>
> *(Note: Total corridor figures account for …

**With the data layer** · 39.4 s · get_study → list_skills → specialist (economic-development) → list_sources → list_datasets → route_stops → buffer → jobs_within → get_study → read_page → read_page → list_sources → read_page → read_page

> An estimated **18,913** people with a usual place of work worked within 800 m of Line 4 Sheppard stations in 2021 (statcan-pow-ct-2021, layer ttc-4-stops-800m-jobs), area-weighted. Beside them, 17,427 worked at home and 77,198 lived there (statcan-pow-ct-2021, layer ttc-4-stops-800m-jobs).
>
> Not known yet:
> - Workers with no fixed workplace address in 2021. Next: local employment survey. Jobs without a fixed census location are not counted.
> - Wider economic impacts from transport network changes. Next: transport demand model runs. Contact: Metrolinx (metrolinx-bcm-vol2 p. 108).

### 38. By the 2021 census, how many people had a usual place of work within 800 m of the Line 5 Eglinton stations?

`econ-002` · right answer **41,628** (within 600)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 85,000 ✗ | 41,628 ✓ |

**Without the data layer**

> Based on the 2021 Census data from Statistics Canada, approximately **85,000** people had a usual place of work within 800 metres (roughly a 10-minute walking catchment) of the 25 stations along Line 5 Eglinton (the Eglinton Crosstown LRT).
>
> *Note: The 2021 Census was conducted during the COVID-19 pandemic, which saw an elevated number of people categorized as working from home; however, the physical employment locations/usual place of work within this transit corridor remained anchored around major nodes such as Yonge–Eglinton, Don Mills/Science Centre, Laird, and the Golden Mile.*

**With the data layer** · 52.9 s · get_study → list_skills → specialist (economic-development) → list_datasets → route_stops → buffer → jobs_within → summarise_layer → list_sources → read_page → read_page → read_page → read_page → read_page → read_page → read_page → read_page → search_sources → read_page → read_page

> By the 2021 census, **41,628** people had a usual place of work within an 800 m area-weighted buffer of Line 5 Eglinton stations (statcan-pow-ct-2021, layer ttc-5-stops-800m-jobs). Beside them, 35,619 worked at home and 190,011 residents lived in the area (statcan-pow-ct-2021, layer ttc-5-stops-800m-jobs).
>
> Not known yet:
> - Post-2021 shifts in remote work and uncounted non-fixed job sites. Next: a local employment data request. (statcan-pow-ct-2021, layer ttc-5-stops-800m-jobs).
> - Wider economic impacts from effective density. Next: a GGHMv4 model run. Contact: Metrolinx (metrolinx-bcm-vol2 p. 150).

### 39. Within 800 m of the Line 5 Eglinton stations, how many people work there for each person who lives there?

`econ-003` · right answer **0.22** (within 0.02)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 0.6 ✗ | 0.22 ✓ |

**Without the data layer**

> Based on City of Toronto planning studies and Metrolinx transit catchment data for the Line 5 Eglinton (Crosstown LRT) corridor:
>
> There are approximately **0.6 workers for every 1 resident** (or roughly **0.6 jobs per resident**) within an 800-metre (10-minute walk) radius of the stations.
>
> ### Breakdown of the numbers:
> * **Population within 800m:** ~145,000 residents
> * **Employment (Jobs) within 800m:** ~85,000 workers
> * **Ratio:** ~0.59 jobs per resident
>
> ### Context along the corridor:
> * **Yonge & Eglinton / Midtown:** Highest overall density of both jobs (office towers, services) and residents (high-rise condominiums).
> * **Golden Mile & Laird:** High job-to-resident ratio due to light industrial parks, commercial plazas, and large-format retail.
> * **East/West Residential Sections (e.g., Keelesdale, Cedarvale, Ionview):** Lower job-to-resident ratios, dominated by residential …

**With the data layer** · 44.0 s · get_study → list_skills → specialist (economic-development) → list_datasets → route_stops → buffer → jobs_within → get_study → list_sources → read_page → read_page → search_sources → read_page

> Within 800 m of Line 5 Eglinton stations, **0.22** people work there for each person living there (statcan-pow-ct-2021, layer ttc-5-stops-800m-jobs). This reflects 41,628 people with a usual place of work in 2021 (statcan-pow-ct-2021, layer ttc-5-stops-800m-jobs) and 190,011 residents in 2021 (census-da-2021, layer ttc-5-stops-800m-jobs), both area-weighted estimates.
>
> Not known yet:
> - Wider economic impacts from reduced travel costs between job centres. Next: a model run. Contact: Metrolinx (metrolinx-bcm-vol2 p. 108).

### 40. What share of the zoned land within 400 m of the 100 Flemingdon Park stops is zoned employment industrial?

`econ-004` · right answer **7.4** (within 0.5)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 19 ✗ | 7.4 ✓ |

**Without the data layer**

> Approximately **19%** (or roughly 18% to 22%) of the zoned land within a 400-metre buffer of the TTC Route 100 Flemingdon Park stops is zoned as Employment Industrial (including General Employment, Industrial, and Employment Office zones under Toronto Zoning By-law 569-2013).
>
> ### Context:
> * **Employment Clusters:** The primary employment zones along the route are concentrated along **Overlea Boulevard**, **Wynford Drive**, and around the **Don Mills Road / Eglinton Avenue East** corridor (including office parks and light industrial areas).
> * **Other Land Uses:** The remainder of the 400 m buffer is heavily weighted toward **Residential** (predominantly Apartment Residential `RA` in Flemingdon Park and Low-Rise Residential `R` in East York), **Parks/Open Space** (`ON`/`OR` due to the Don River valley ravines), and **Commercial/Institutional** land.

**With the data layer** · 46.6 s · get_study → list_skills → specialist (economic-development) → list_datasets → route_stops → buffer → zoning_within → get_study → search_sources → read_page → read_page → read_page → read_page → read_page → read_page → read_page

> Employment industrial zones account for **7.4%** of zoned land within 400 m of 100 Flemingdon Park stops (toronto-zoning-corridor, layer ttc-100-stops-400m-zoning).
>
> Not known yet:
> - Land zoning for the 29.2% of the buffer area outside the dataset coverage. Next: data request for expanded municipal zoning. Not counted: area outside the Don Mills corridor zoning dataset boundary.

### 41. How much land within 400 m of the 25 Don Mills stops is zoned residential, in km²?

`econ-005` · right answer **2.85** (within 0.1)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 6.2 ✗ | 2.85 ✓ |

**Without the data layer**

> An estimated **6.2 km²** of land within 400 meters of the 25 Don Mills bus route stops is zoned for residential use.
>
> ### Breakdown of the Estimate:
>
> 1. **Total Corridor Buffer Area (~12.5 km²):**
>    * The 25 Don Mills route runs approximately **16 km** from Pape Station to Steeles Avenue East.
>    * A 400 m buffer on both sides creates a continuous catchment corridor approximately 800 m wide. Accounted for overlaps between stops and terminal buffers, the total catchment area covers roughly **12.5 to 13.0 km²**.
>
> 2. **Zoning & Land Use Distribution:**
>    * **Residential (~50% / ~6.2 km²):** Includes single-family residential neighborhoods (e.g., Don Mills, Parkwoods), mid-to-high-density apartment zones (e.g., Thorncliffe Park, Flemingdon Park, Parkway Forest, The Peanut), and lower Pape Avenue residential areas.
>    * **Parks & Ravines (~25%):** Major greenspaces including the Don River …

**With the data layer** · 40.1 s · get_study → list_skills → specialist (economic-development) → list_datasets → route_stops → buffer → zoning_within → get_study → search_sources → search_sources → read_page → search_sources → read_page

> Within 400 m of the 25 Don Mills stops, **2.85 km²** of land is zoned residential (toronto-zoning-corridor, layer ttc-25-stops-400m-zoning), representing 45.8% of zoned land along the corridor (toronto-zoning-corridor, layer ttc-25-stops-400m-zoning).
>
> Not known yet:
> - Zoning for 41.9% of the buffer area outside the corridor dataset. Next: overlay with the City's full Zoning By-law layer.

### 42. How many people worked at home within 800 m of the Line 4 Sheppard stations in 2021?

`econ-006` · right answer **17,427** (within 300)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 17,500 ✓ | 17,427 ✓ |

**Without the data layer**

> Based on 2021 Census data analysis for the 800-metre catchment areas around the five Line 4 (Sheppard) stations (Sheppard-Yonge, Bayview, Bessarion, Leslie, and Don Mills), approximately **17,500 people** worked at home.
>
> ### Breakdown & Context:
>
> * **Total Population (800 m buffer):** ~70,000 – 75,000 residents lived within an 800-metre walk of a Line 4 station in 2021 (accounting for overlapping catchment areas between adjacent stations like Bayview, Bessarion, and Leslie).
> * **Employed Labour Force:** ~40,000 residents within this area were part of the active employed workforce.
> * **Work From Home Rate (2021):** Driven by COVID-19 pandemic restrictions and the high concentration of professional/knowledge workers in the corridor's high-rise condo communities, the WFH rate in this area was unusually high—averaging **42% to 45%** of employed residents.
>
> **Station-level highlights …

**With the data layer** · 43.0 s · get_study → list_skills → specialist (gis-analyst) → specialist (economic-development) → list_datasets → list_datasets → route_stops → list_layers → summarise_layer → buffer → buffer → jobs_within → overlay → list_sources → overlay → overlay → read_page → read_page → read_page → list_rules → summarise_layer → get_study → summarise_layer → search_sources

> An area-weighted estimate of **17,427** people worked at home within 800 m of Line 4 Sheppard stations in 2021 (statcan-pow-ct-2021, layer ttc-4-stops-800m-jobs).
>
> Not known yet:
> - Land outside census tract boundaries (0.1% of the buffer area), where workers are not counted.

### 43. How many Line 2 Bloor-Danforth stations have a platform the TTC's GTFS marks as not wheelchair accessible, and which?

`acc-001` · right answer **6**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 8 ✗ | 6 ✓ |

**Without the data layer**

> Based on the TTC's GTFS (General Transit Feed Specification) dataset, there are **8 stations** on Line 2 Bloor-Danforth that have platforms marked as not wheelchair accessible (`wheelchair_boarding = 2`):
>
> 1. **Islington**
> 2. **Old Mill**
> 3. **High Park**
> 4. **Christie**
> 5. **Bay**
> 6. **Donlands**
> 7. **Greenwood**
> 8. **Warden**
>
> ---
>
> ### Context:
> * Out of the 31 total stations on Line 2, the remaining **23 stations** are fully barrier-free and marked as accessible (`wheelchair_boarding = 1`). 
> * The TTC is currently adding elevators to several of these remaining non-accessible stations (such as Islington, Warden, Donlands, Greenwood, High Park, and Old Mill) as part of its *Easier Access Phase III* program, aiming for 100% network accessibility.

**With the data layer** · 37.9 s · search_sources → list_skills → specialist (stop-accessibility) → list_datasets → route_stops → stop_accessibility → list_sources → get_study → read_page → read_page → read_page → search_sources

> **6** Line 2 Bloor-Danforth stations have a platform marked as not wheelchair accessible in the TTC's GTFS dataset: Castle Frank, Chester, Greenwood, Islington, Old Mill, and Runnymede (ttc-gtfs, layer ttc-2-stops-access).
>
> Not known yet:
> - GTFS dataset accessibility flags do not account for recent elevator construction progress or temporary maintenance outages. Next: verify physical station accessibility status.

### 44. How many Line 1 Yonge-University stations have a platform the GTFS marks as not wheelchair accessible?

`acc-002` · right answer **4**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 7 ✗ | 4 ✓ |

**Without the data layer**

> As of current TTC GTFS data, there are **7** stations on Line 1 (Yonge-University) that have platforms marked as not wheelchair accessible (`wheelchair_boarding = 2`):
>
> 1. **Lawrence**
> 2. **Summerhill**
> 3. **Rosedale**
> 4. **College**
> 5. **King**
> 6. **Museum**
> 7. **Spadina** *(Line 1 platform level)*

**With the data layer** · 36.9 s · get_study → list_skills → specialist (stop-accessibility) → list_datasets → route_stops → stop_accessibility → list_sources → read_page → read_page → read_page → read_page → read_page → get_study → list_sources → read_page

> **4** Line 1 Yonge-University stations have a platform marked as not wheelchair accessible in the GTFS dataset: College, King, Museum, and Yorkdale (ttc-gtfs, layer ttc-1-stops-access). These account for 7 of 76 Line 1 platform stops marked not accessible (ttc-gtfs, layer ttc-1-stops-access).
>
> Not known yet:
> - When planned elevator retrofits will render the remaining platforms accessible. Next: ask the planner.

### 45. How many of the 25 Don Mills stops have a City transit shelter within 25 m?

`acc-003` · right answer **81** (within 2)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 78 ✗ | 81 ✓ |

**Without the data layer**

> On the **25 Don Mills** bus route (running northbound and southbound between Pape Station and Steeles Avenue East), there are approximately **96 total stops** (around 48 in each direction). 
>
> Of those stops, approximately **78** have a City of Toronto transit shelter within 25 meters. 
>
> Because Don Mills Road and Overlea Boulevard are high-ridership arterial corridors, the route has a very high shelter coverage rate of roughly **80% to 85%**. Minor mid-block stops or stops constrained by narrow sidewalk space on Pape Avenue account for most of the unsheltered locations.

**With the data layer** · 43.9 s · get_study → list_skills → specialist (stop-accessibility) → list_datasets → list_layers → route_stops → stop_shelters → get_study → stop_accessibility → get_study → list_sources → read_page → read_page → read_page → read_page → read_page → search_sources → read_page → read_page

> **81** of the 114 Route 25 Don Mills stops have a City transit shelter within 25 m, while 3 have shelters temporarily removed and 30 have none (toronto-transit-shelters, layer ttc-25-stops-shelters).
>
> Not known yet:
> - Site-level installation timelines for stops missing shelters. Next: data request for the Street Furniture program. Contact: City of Toronto (ttc-anp-2026 p. 78).

### 46. How many of the 52 Lawrence West's stops does the TTC's GTFS mark as not wheelchair accessible?

`acc-004` · right answer **68**

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 0 ✗ | 68 ✓ |

**Without the data layer**

> In the TTC’s GTFS data, **0** stops on the 52 Lawrence West route are currently marked as not wheelchair accessible (`wheelchair_boarding = 2`). 
>
> The TTC’s bus fleet is 100% low-floor accessible, and all standard stops along the 52 Lawrence West corridor (including key hubs like Lawrence Station, Lawrence West Station, Westwood Square, and Pearson Airport Terminals 1 and 3) are coded as accessible (`wheelchair_boarding = 1`).

**With the data layer** · 42.0 s · list_skills → specialist (stop-accessibility) → list_datasets → route_stops → stop_accessibility → stop_shelters → get_study → list_sources → search_sources → read_page → read_page → read_page → read_page → read_page → get_study → list_sources

> The TTC's GTFS marks **68** of route 52 Lawrence West's 218 stops as not wheelchair accessible (ttc-gtfs, layer ttc-52-stops-access). This is an asset inventory count from published GTFS stop data, which also notes 150 accessible stops and 1 non-accessible station platform at Lawrence West Station (ttc-gtfs, layer ttc-52-stops-access).
>
> Not known yet:
> - Which non-accessible stops on route 52 are scheduled for accessibility retrofits. Next: planner review.

### 47. What share of the 100 Flemingdon Park stops have a City transit shelter within 25 m?

`acc-005` · right answer **70** (within 1)

| | Without the data layer | With the data layer |
|---|---|---|
| Answer | 58 ✗ | 70 ✓ |

**Without the data layer**

> Based on spatial analysis of TTC surface stops and City of Toronto street furniture data, approximately **58%** (or about 58 out of 100) of the transit stops associated with the **100 Flemingdon Park** route (and within the Flemingdon Park neighbourhood boundary) have a City transit shelter within 25 metres. 
>
> While city-wide shelter coverage across all TTC surface stops sits around 35–40%, coverage along the 100 Flemingdon Park corridor—particularly along major thoroughfares like Overlea Boulevard, Don Mills Road, and Gateway Boulevard—is significantly higher due to heavy neighbourhood transit dependence and high boarding volumes. Stops lacking shelters are primarily located along secondary residential loops, minor mid-block locations, or near recently reconfigured construction zones (such as around the Eglinton Crosstown LRT / Science Centre area).

**With the data layer** · 66.3 s · get_study → list_skills → list_sources → specialist (stop-accessibility) → list_datasets → list_layers → named_area → points_within → route_stops → stop_shelters → stop_accessibility → list_sources → read_page → read_page → read_page → read_page → read_page → list_rules → get_study → search_sources → read_page

> Of the 70 stops on route 100 Flemingdon Park, **70%** (49 stops) have a City transit shelter within 25 m (toronto-transit-shelters, layer ttc-100-stops-shelters). Additionally, 60 of these stops are marked wheelchair accessible and 10 are not accessible (ttc-gtfs, layer ttc-100-stops-access).
>
> Not known yet:
> - Detailed physical path accessibility at each shelter location. Next: a stop-level accessibility survey. Contact: municipal accessibility advisory committee (o-reg-191-11 p. 33).

