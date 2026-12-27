# v0.6 / v0.6.1 iPhone acceptance checklist

**Production URL:** https://adityawashere.github.io/triathlon-training-app/

Use the original home-screen app (same device and origin). Do not delete the app, clear Safari data, generate a replacement plan or restore a backup simply to force the update. If the version is stale, close and reopen while connected to the internet. v0.6.1 corrects the blank Calendar symptom seen on iPhone with v0.6; verify v0.6.1 in the header. If the version remains stale or a loading message persists, report it without clearing browser data. Keep backups private.

## Core checks (5–8 minutes)
- [ ] Header shows v0.6.1.
- [ ] Existing workout history and approximate saved workout count remain intact.
- [ ] Original training plan, completed sessions and benchmarks remain intact.
- [ ] Existing recovery check-in remains accessible; incomplete measurements are clearly marked.
- [ ] Calendar tab opens; Day, Week and Month work, including previous/next and a jump to December 31, 2026.
- [ ] Planned workouts are visible in the calendar for your real training dates, with readable sport labels and duration. Tap a workout to view its details.
- [ ] Training windows and preferences opens; review the provisional morning windows and save only your actual availability. Pool/gym times and preparation buffers are configurable.
- [ ] Suggest week previews alternatives; no changes without approval. A workout can be reviewed for an individual placement, and a shorter option is available when appropriate. Do not approve a change you do not want.
- [ ] Add a harmless local manual busy block, confirm it displays, then remove that block. If it overlaps a real scheduled workout, a conflict should be visible. Do not move or cancel workouts as part of a purely synthetic test.
- [ ] Google Calendar availability panel opens and offers a copyable availability request. Unimported, partial or stale data is labeled. No calendar events are created by a read.
- [ ] Publish workouts to Google Calendar opens and offers a review. Nothing writes to Google merely by reviewing.
- [ ] Settings: export a full backup after the checks, save the JSON privately in Files > 70.3 Training > 07 - Backups.
- [ ] Close and reopen the app; verify saved preferences and records persist.
- [ ] Turn on airplane mode (disable Wi-Fi if needed), reopen app and verify Calendar, Training and workout history work; turn airplane mode off afterward.

## Separate live integration validation (after core checks)
Follow CALENDAR_GUIDE.md to request real busy-only availability from ChatGPT. User reviews and explicitly approves any local scheduling changes. Publish one real desired workout to the dedicated 70.3 Training Google Calendar **only after the user approves the exact event**, read it back, return the receipt, import the receipt, confirm deduplication. Verify updating separately only with permission. Deletion is not automatic; separate authorization required. Two other attempted Google calendars were inaccessible in development; verify scope before approving.
- [ ] Real availability transfer and correct coverage label.
- [ ] One explicitly approved actual event created, read back and linked with receipt.
- [ ] Unchanged event excluded from repeat publishing; optional real authorized update verified.

Report PASS / FAIL / NOT TESTED, with an error screenshot only if needed (redact private details). Full restore was tested in an independent browser profile; do not restore on your actual device unless needed. Actual physiological recovery data is not required for this release's core acceptance.
