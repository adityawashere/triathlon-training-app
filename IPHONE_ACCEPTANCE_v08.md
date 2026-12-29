# v0.8 acceptance (only after owner-approved deployment)
Back up v0.7 first. Confirm v0.7 acceptance separately; do not uninstall the installed app or clear website data.
1. v0.8 shows; workout, profile, calendar, readiness, nutrition, meal plans and groceries persist.
2. Manual JSON availability/context import and publishing requests remain functional.
3. Google setup uses free Standard Tier, web client ID only, no billing/secret. Google connection opens in installed PWA; if not, report and test Safari without deleting installed data.
4. Read-only authorization and list of personal/work calendars succeed. Training/holiday calendars excluded; choose intended sources. Connection survives tab changes while token valid.
5. Refresh selected two weeks. Compare Busy intervals with Google including Free events and multi-day Busy travel. No workout changes.
6. Optional context access: explicit travel date suggestions, exclusive all-day end, no inferred facilities; uncertain dates require review.
7. Partial or failed refresh does not imply free time. Private manual blocks and saved travel facilities remain intact.
8. Foreground refresh when authorized; airplane/offline reload preserves local history, reconnect needed after expiry/reload.
9. Optional publishing permission only: review exact target and proposed events. Dismiss does not write; do not approve until ready.
10. Approve a disposable scheduled workout only to 70.3 Training; read-back receipt, edit with approval, repeat review does not duplicate. Check personal/work calendars unchanged.
11. Full backup works, no token/client ID/calendar source identifiers; nutrition and calendar data retained. No unintended paid service.
12. Disconnect locally, manual workflow remains available; Google account revocation optional.
