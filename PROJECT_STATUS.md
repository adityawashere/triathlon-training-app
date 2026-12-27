# Project status — v0.5

## Current release — v0.5 (December 26, 2026)
- Production deployed via [PR #4](https://github.com/adityawashere/triathlon-training-app/pull/4), merge commit `d512f9cdc5f4ad176e87e1fd973f6b73f82bc391`. Final branch/PR regression passed ([52031559266](https://github.com/adityawashere/triathlon-training-app/actions/runs/52031559266), [52031564277](https://github.com/adityawashere/triathlon-training-app/actions/runs/52031564277)); post-merge [52034146299](https://github.com/adityawashere/triathlon-training-app/actions/runs/52034146299) and [Pages deployment 52034145122](https://github.com/adityawashere/triathlon-training-app/actions/runs/52034145122) passed. Independently verified the live URL serving v0.5, Today and Recovery screens, daily check-in and Insufficient data with limited confidence where no observations exist. Separate browser had no personal workout or recovery records.
- iPhone acceptance pending; basic upgrade, check-in, empty-data behavior, full backup and offline tests can be performed now. Actual Apple Health measurements and real import/coverage testing can be deferred until available. No fabricated measurements or symptoms, no destructive recovery/restore tests on the user's real data.
- v0.5 initial implementation: local recovery store, daily check-in, personal sleep target, compact JSON and bounded Apple Health XML import, source-specific baseline and 7/28/90-day trends, recent logged minutes and partial linked session-RPE, transparent readiness, same-day reduction proposal, explicit approval and guarded undo, full v3 backup preserving v1/v2 restores, service worker cache update.
- Original history DB and profile/plan keys remain intact. New `triathlon-recovery-v05` localStorage key stores version-1 recovery days, sleep goal and approval journal. See [Recovery guide](RECOVERY_GUIDE.md) for schema, assumptions and limitations. No real athlete data used in code, tests or public repo.
- Existing v0.4.2 Node regression and new synthetic recovery Node regression passed locally and in GitHub Actions. Application commit `27578f19a6c533231e937e64736d620ea7d166d7`: both Chromium and WebKit passed the [branch run 52031359751](https://github.com/adityawashere/triathlon-training-app/actions/runs/52031359751) and [draft PR run 52031377836](https://github.com/adityawashere/triathlon-training-app/actions/runs/52031377836). Verified logs include real same-origin v0.4.2 service-worker upgrade retaining 28 original plan records, original profile and workout history, FIT/ZIP duplicate handling, source-selective synthetic Apple Health XML (overlapping sleep stages and awake time), JSON conflicts, check-in, explicit same-day adaptation, repeat guard and undo, mobile 320px layout, offline reload and v3 backup restored in fresh browser profiles, zero page errors. Physical iPhone intake, actual Health file coverage and acceptance remain untested. Full physical-device acceptance remains pending. Core app is usable without Apple Health data; real import validation is a separate pending gate.
- Additional expenditure: $0. No paid API or backend. Calendar and nutrition remain future work.

## Accepted v0.4.2 release record — December 26, 2026
- Production: **v0.4.2**, merged via [PR #3](https://github.com/adityawashere/triathlon-training-app/pull/3) at application commit `cd5bb6e496560faa7bff364fee9bf6dc34e1c052`.
- Final pre-merge Chromium/WebKit validation [52025244462](https://github.com/adityawashere/triathlon-training-app/actions/runs/52025244462): passed. Post-merge regression [52027243631](https://github.com/adityawashere/triathlon-training-app/actions/runs/52027243631): passed. GitHub Pages deployment [52027242738](https://github.com/adityawashere/triathlon-training-app/actions/runs/52027242738): passed.
- [Live app](https://adityawashere.github.io/triathlon-training-app/) independently opened and verified showing v0.4.2 and the new training interface.
- **Physical iPhone acceptance: PASSED (15/15), user-reported December 26, 2026. Release accepted and milestone closed.** All items in [IPHONE_ACCEPTANCE.md](IPHONE_ACCEPTANCE.md) reported passing: displayed version, existing workout history, original four-week plan, saved athlete settings, race roadmap, detailed cycling/swimming/running prescriptions, strength prescriptions, readable interval graphics, fitness assessments and zones, rescheduling/shortening options, next-block generation option, weekly progress, full backup export, persistence after reopen, and airplane-mode access to training history. This confirms the user-facing acceptance checklist; destructive restoration and actual workout changes were not required for physical-device testing. Fresh-profile restoration and upgrade had already passed automated tests. No personal records, backups or screenshots are included in this public repository.
- Additional expenditure: $0. No v0.5 work begun. Calendar availability, recovery adaptation and further integrations remain future work.

## Historical development notes
The following records describe the previous development and release-candidate milestones, not the current production status.
Production: v0.4.1; no deployment or v0.5 work authorized for this milestone.

## Implementation
- Existing four-week base plan and session IDs are unchanged. Previously saved dates, minutes, statuses, notes and feedback remain untouched when extending.
- The race roadmap is a provisional pre-race plan with base, build, race-specific, peak and taper phases. Recovery weeks reduce volume; the last partial week is limited by days remaining. Race day is not filled with an additional training session.
- Generate up to four weeks at a time, with a block selector. Later blocks have structured, progressive bike/swim/run/strength workouts and optional short bricks, with priorities and conservative effort-based alternatives. Workouts are assigned to weekdays, with a longer weekend ride and Thursday normally free.
- Locally entered FTP, recent 5K and easy swimming pace are the inputs. Exact CSS or race power is not inferred. Estimated swim set duration includes rest and a time buffer; timed sessions account for work, recovery, warm-up and cool-down.
- Save and restore retain new workout type, phase, priority and recovery fields, along with the established v2 backup format. Original workout DB and plan/profile storage keys are unchanged. No network backend or paid API was added.

## Data model
- IndexedDB: existing workout history unchanged.
- localStorage: `triathlon-profile`, `triathlon-plan-v04`.
- Plan session optional fields: `kind`, `phase`, `priority`, `recovery`; existing `brick` and feedback preserved. Stable IDs use anchor date, zero-based week and slot; shifted dates do not change IDs.
- Backups: v1 workouts-only and v2 full remain supported; v2 validates the optional structured fields, up to 1,200 sessions.

## Validation
- Executed existing Node regression suite before implementation: passed.
- Executed expanded Node regression suite: passed 49-week synthetic full plan, 368 sessions, 1,472 prescription cases, short/long race horizons, legacy plan preservation and full backup restoration.
- GitHub Actions passed on code commit `8d32db0d2f1852928e692d7ac58dc954c5e8188a`: [run 52018390688](https://github.com/adityawashere/triathlon-training-app/actions/runs/52018390688). Verified job logs show synthetic FIT and ZIP import, duplicate prevention, real service-worker upgrade from production v0.4.1, original 28 plan records and profile retained, new block generated, performance/details visible, offline extension and full backup, fresh-profile restoration, and zero page errors. Earlier browser run 52018109015 timed out during the worker switch; test synchronization was corrected to wait for controller replacement and activation. Real iPhone acceptance remains pending.

## Limitations and next milestone
- Volume is a heuristic provisional progression capped at 10 hours/week, not an autonomous readiness-based engine. Review recent training and recovery before progressing; missed sessions do not automatically trigger catch-up.
- For a very short race horizon, preserve the initial block and display a warning rather than imply full race preparation. Post-race recovery guidance is advisory, not a generated post-race training plan.
- Calendar/recovery automation, dated threshold history, wearable readiness and advanced schedule optimization are not part of these milestones.
- Existing importer and no-subscription on-device architecture preserved. Additional expenditure: $0.
- No production merge performed; main was verified unchanged at `5f8a2dbe08489e70721febe5d2bfa420bcf454e7`. Real iPhone upgrade and acceptance testing remain required before marking the full release complete.


## v0.4.2-C–F release candidate
- Guided assessment entry: documented tested FTP, optional 20-minute estimate (95% of measured mean), measured 5K, easy swim pace, and 400/200 yd CSS. User confirms new results before applying; backdated results retain newer targets. Dates are optional for legacy values and explicitly shown as unknown. Dated history and effort-based targets remain local.
- Date-aware prescriptions avoid applying a later assessment to an older workout. Cycling wattage and running pace ranges are provisional training guidance; swim CSS is kept distinct from easy pace.
- iPhone-oriented layout: compact navigation, weekly planned/logged/completed summary, chronological sessions and per-discipline totals, accessible interval bars including swim rests and buffer, and per-workout schedule/feedback controls.
- Move or shorten planned sessions, show ranked nearby dates based only on saved training, warn about collisions, demanding sessions and duration increases, and move a same-day brick pair together. Do not move completed/skipped workouts without resetting. Calendar optimization remains a later integration.
- Optional RPE (1–10), fatigue/soreness (1–5), notes, and explicitly confirmed same-day/same-sport saved-workout matching. One imported identity may link to at most one planned session. Unlink/reset do not delete history.
- Original IndexedDB and localStorage keys retained. Optional profile fields: dated benchmark values, CSS, benchmark history. Optional plan fields: RPE/fatigue/soreness and matchedWorkoutId (exact identity). v1/v2 backups remain readable; v2 full backups preserve these fields. When restoring profile and plan, roll back the previous localStorage values on a failed write; history merges separately. A missing referenced workout is shown as unavailable and its valid identity retained. Unsupported or damaged local data is not silently reset.
- Local Node regression passed both original A/B cases and additional C–F formula, dated-history, scheduling, pairing, matching, timeline, backup and simulated quota-rollback assertions.
- Release validation runs real browser upgrade tests on Chromium and WebKit, with synthetic fixtures only. CI results and real iPhone acceptance remain release gates.
- Production remains v0.4.1; no v0.5 work, paid service, new account or real athlete data added to public source. Real iPhone acceptance is required after authorized deployment.

### Verified release-candidate validation
GitHub Actions run [52024777353](https://github.com/adityawashere/triathlon-training-app/actions/runs/52024777353) passed Chromium and WebKit on application commit `0c28d73d8dfa40ebb2ce7679330b4cba5ed1a35f`. Verified logs confirm the full A–F Node suite, FIT and ZIP import and duplicates, actual v0.4.1 worker upgrade, original plan/profile/workouts retained, guided FTP/CSS and targets, mobile layout at 320 px, timeline, date move, linked completion/feedback, offline extension/export, fresh-profile backup restoration and zero page errors. Follow-up release-readiness refinements select the current block on reopen, mark moved sessions outside their original week, reject unsupported restored week indexes and test actual timeline widths. The final branch head must pass the same matrix before merging.

Production is unchanged. Additional expenditure: $0. Do not merge or start v0.5 until the user authorizes release. Calendar availability, individualized recovery adaptation and integrations remain future work. Linux WebKit emulation is not physical iOS Safari.
