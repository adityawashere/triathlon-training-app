# v0.6.3 iPhone acceptance (after deployment approval only)
Before updating, use Settings → Full backup. Keep the original backup in Files. Do not clear Safari data or reinstall the app.
1. Open the existing app online. Confirm v0.6.3 and your preference for Dark or Light.
2. Verify workout history, existing training plan, athlete measurements, recovery check-ins, scheduling rules, locks and previous calendar records are unchanged.
3. Calendar → Availability settings: review a valid availability JSON. "Availability reviewed" and an expanded list of busy intervals should appear; no storage change before Import reviewed availability. Confirm only if this is the desired latest snapshot.
4. Calendar → Travel & facilities: save the actual travel date range only after checking the dates. Leave Pool unchecked if you cannot swim. Check other facilities only if confirmed. Your plan must remain intact. An informational reminder should not block time.
5. Open a travel date with a swim. The app should flag unconfirmed pool access, including on previously timed sessions. Repair/Optimize must not propose a swim during that travel period unless pool access is confirmed. Unplaceable workouts remain in the plan.
6. Review proposed week. Current/proposed dates and times must be visible. Date moves should start unchecked.
7. Uncheck one placement, edit another. Date must begin at the original workout date; editing only the time must not silently move it. Back to weekly review must keep the other selection. Review exact time and Keep edit in weekly draft must not save the plan.
8. If an edited time violates travel, gym hours, weekday deadline or recovery-day constraints it should be rejected. No changes before approval.
9. Approve only one desired test placement after reviewing times; verify the date and duration in Training and Calendar. Undo last schedule approval should restore prior local placement without modifying other workouts, contexts or Google events. Do not approve actual Google Calendar changes as part of this test.
10. Check the Calendar date/time inputs on iPhone for overlap; review the Day, Week and Month views.
11. Export a new full backup; close/reopen the app and check saved context. Open with airplane mode and confirm workout history and calendar are accessible. Do not overwrite production data to test restoration; automated tests restore into a separate browser profile.
