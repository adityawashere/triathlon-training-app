# v0.4.2 iPhone acceptance checklist

Run only **after authorized deployment on the existing GitHub Pages URL**. Do not clear Safari website data, remove the home-screen app or import your old backup to force an update. Never post your personal backup, screenshots containing private health data or FIT files to the public repository.

## Before updating (about 1 minute)
- Open the existing app online. Settings → Export full/history backup.
- Save the JSON in Files → your existing backups folder. Note the approximate saved workout count displayed in Today. Confirm the file exists.

## Install nothing: reopen the app (about 1 minute)
- Close and reopen the existing home-screen app while online. It should show v0.4.2 near the header; if it still shows v0.4.1, close and reopen once more after an online visit. If it remains stale, report it; do not delete local app storage.
- Confirm Today shows the same workout history and Training still contains the original four-week block, completion notes and dates.
- Settings: confirm the locally saved FTP, 5K benchmark, easy swim pace and race date are unchanged. Correct a benchmark only if you have a real new measurement.

## App functionality (about 3–5 minutes)
- Today: review weekly completion and planned/logged minutes. In Training open a cycling, swimming, running and strength prescription. Verify readable interval bars, sets/rests, power/pace guidance where available, and shorter options.
- Expand Fitness assessments and training zones. Verify targets use the saved inputs. Do not enter fabricated fitness tests on the production device; record your next real result when available.
- Verify next-block generation is available if a valid race date is saved. Generate it only if ready to plan the next block; it appends sessions and does not replace the original block.
- Optional when a real schedule change is needed: open a planned workout, review suggested dates, move/shorten and save. Dates are recommendations based on saved training, not your external calendar.
- Optional after your actual workout: import the Wahoo FIT or FORM ZIP (or log manually), confirm the correct same-day/sport candidate, and link it to the corresponding planned session. Link only a real session. Record brief feedback if desired. Repeat the import only to verify duplicate prevention if necessary.

## Offline and backup (about 1 minute)
- While online, go to Settings → Export full backup; save it privately in Files. Confirm a JSON file was created.
- Enable airplane mode, disable Wi-Fi if needed, close/reopen the home-screen app and verify Today, Training, and the history still load. Disable airplane mode afterward.
- The automated browser suite tested full restoration into a separate empty browser profile. Do NOT restore a backup on the real device just to test it; preserve the original data unless restoration is needed.

Report each check as PASS, FAIL or NOT TESTED. A screenshot of an error is helpful, but please redact private information. In case of missing history, stop, retain your backups and do not clear storage or regenerate the plan.
