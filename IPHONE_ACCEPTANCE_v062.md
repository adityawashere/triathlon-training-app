# v0.6.2 iPhone acceptance checklist

Use the existing home-screen app and [same GitHub Pages URL](https://adityawashere.github.io/triathlon-training-app/). Do not delete the app, clear website data, regenerate your plan, or restore a backup merely to update. Store backups privately in Files, not GitHub.

1. While online, export a full backup in Settings and save in the existing iCloud Backups folder. Note the saved workout count.
2. Close and reopen the same installed app online. Header reads v0.6.2. If stale, reopen once more; use the update/reload option if displayed. On Safari, the same-origin `?release=062` URL can be tried without clearing storage. Do not switch to private browsing or reinstall.
3. Confirm existing workouts, history count, original training plan, completed sessions, athlete settings and recovery check-ins remain.
4. Open Calendar. Confirm Day, Week and Month display content; navigate current/next week.
5. Expand **Personal scheduling & recovery defaults**, tap **Use personal defaults** and confirm. Check weekday 04:45 earliest wake, 07:00 finish, Thursday 06:50 and protected rest, Friday 07:15 preferred / 07:20 hard, weekend 07:00–07:30 wake, gym 05:30 and 10-minute one-way travel. Verify current gym closing time and weekend finish; adjust when known. Personal defaults replace legacy windows only while enabled. Evening fallback requires an explicitly saved window.
6. Select Thursday on calendar; verify protected recovery day and optional rest/yoga/mobility/stretch choices; do not record future recovery as completed. Check a workout already on protected day is flagged rather than silently changed.
7. Select a week → Validate existing week. Verify original dates / times do not move. Select Repair / fit unscheduled workouts; review the proposal, timeline, conflicts and unknown calendar coverage. Verify existing valid placements remain. Do not approve unless actually wanted. Check Optimize entire week is accessible; do not approve any unwanted changes.
8. Review date override and workout/date lock options. If approving a real placement, confirm it shows on Calendar and day timeline, including wake/prep/travel/shower. Review gym return travel separately from finish deadline.
9. Optional weather: enable only if desired, choose coarse training city point (generic New York City if appropriate), save and refresh. Confirm either a recent forecast or an explicit unavailable/stale message. Do not assume outdoor safety from forecast alone. No GPS or health/calendar data sent.
10. Verify Google Calendar availability import/publishing controls remain visible. No calendar events should change from upgrade or proposal review; approve external calendar changes only if intended.
11. Export a full backup to private Files again; confirm JSON saved. Close/reopen; confirm settings persist. Open app in airplane mode with Wi-Fi off, check Today, Calendar and workout history, then restore connection.
12. Report PASS / FAIL / NOT TESTED for each check. If history is missing, stop without reinitializing, restore or deleting storage; retain backups and report.

Automatic Chromium/WebKit validation, upgrade and offline restoration passed. Physical iPhone and live weather still need this owner-side test. No v0.6.3 work.

## Owner-reported acceptance results — December 28, 2026

**PASS: 17/17.**

- PASS: Application displays v0.6.2.
- PASS: Existing workout history remains intact.
- PASS: Original training plan and athlete settings remain intact.
- PASS: Previous recovery check-ins remain intact.
- PASS: Calendar Day, Week and Month views open successfully.
- PASS: Personal scheduling defaults can be activated.
- PASS: Weekday and weekend wake-up preferences are correct.
- PASS: Friday scheduling flexibility is correct.
- PASS: Thursday appears as a protected recovery day.
- PASS: Validate mode does not change existing workouts.
- PASS: Repair and Optimize scheduling options are accessible.
- PASS: Date-specific overrides and workout locks are accessible.
- PASS: Workout proposals display preparation, travel and showering time.
- PASS: Google Calendar availability and publishing controls remain accessible.
- PASS: Full backup exports successfully.
- PASS: Settings persist after closing and reopening.
- PASS: Application works in airplane mode.

Live weather retrieval not reported; calendar write integration not validated by these results. Manual editing of proposed times is a separate open usability issue for the next approved corrective release. No personal workout records, backups, calendar data or screenshots stored in GitHub.
