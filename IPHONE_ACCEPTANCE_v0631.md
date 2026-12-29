# v0.6.3.1 iPhone acceptance (after authorized production deployment)

Export a full backup first. Do not clear Safari website data, remove the installed app, or publish test Google Calendar events.

1. Confirm v0.6.3.1, theme and historical data/preferences/recovery/plan unchanged.
2. Calendar > Travel, facilities & reminders: move start past end; end advances automatically. Valid later end remains unchanged.
3. Both date fields fit the screen. Invalid ranges show a nearby explanation; valid manual context saves locally.
4. Calendar > Google Calendar availability, travel & busy blocks: copy combined request, paste into connected ChatGPT.
5. Verify the returned review identifies actual travel dates including Free trip markers, and actual busy intervals; calendar titles/other details are absent. If context coverage is partial, verify warning.
6. Paste returned JSON, including from an iPhone smart-quote copy if applicable. Review does not save any changes.
7. Confirm facility access; unknown pool/bike remain unavailable. Busy periods remain blocked, including a Busy multi-day trip. Free trips only restrict facilities. Reminders do not add hard blocks.
8. Dismiss the review: existing calendar data and plan unchanged. Review and approve explicitly.
9. Reimport same range: exact date/kind duplicates do not appear, confirmed facilities preserved. Changed overlapping trip dates are flagged rather than silently replacing saved records.
10. Review affected week; unavailable swim stays visible and is flagged, no unapproved moves; other schedule constraints intact.
11. Full backup export, data persistence after reopening and airplane mode.
12. Confirm no real Google Calendar changes without separate approval.

Record failed checks, screenshots without unnecessary personal details, and any follow-up issues. Real connected calendar event recognition is user-initiated through ChatGPT, not a background PWA sync.
