# Phone punch: what people may try, and how the system answers

Written 2026-12-02. Each line is a hypothesis: something an employee may do, or say to HR afterwards. The last column says
where the system stands: **Built** (works today), **Built now** (added with this document), **Proposed** (needs a decision or
more work), **Limit** (a browser limit that no code can remove; HR handles it by policy).

Principle: HR must never have to take anyone's word. Every try, every failure and every gap leaves a record that either
proves the system failed or proves it did not.

## A. "The system threw an error" (the excuse HR hears most)

| # | Hypothesis | Answer | Status |
|---|---|---|---|
| 1 | "The camera would not open." | The phone reports the failure with its step and the browser's own error name; shown to HR under "Tries that did not finish". | Built now |
| 2 | "It said my location was off." | The location step reports its own failure; HR sees "location" with the exact message. | Built now |
| 3 | "The face check kept failing." | Every rejected try is already logged on the server with its reason; face distance is shown to HR. | Built |
| 4 | "It just hung." | The phone reports a timeout ("That took too long") with the step it was in. | Built now |
| 5 | "The server gave an error." | A server fault is written as a FAIL record ("Server error: ...") before the person is told. | Built now |
| 6 | "I had no internet." | The report is kept on the phone and sent with its real time on the next open; if none ever arrives, HR sees only a start with no punch. | Built now |
| 7 | "I tried and it did nothing." | Opening the screen records a START. A START with no punch within 15 minutes is shown as "no error was reported". | Built now |
| 8 | "I never got the screen." | Open and start are both recorded; absence of any START proves it was never opened. | Built now |
| 9 | "The app was down." | Server uptime is in Cloud Run logs; a FAIL from the phone shows the same minute. | Built |
| 10 | "The error disappeared before I could read it." | The message stays on screen, and the same text is stored. | Built now |
| 11 | "Another person's phone showed an error for me." | Every record carries the device description. | Built now |
| 12 | "It punched but showed Failed." | The punch result is stored first, then shown; HR sees RECORDED. | Built |
| 13 | "It punched twice." | A second reading within a minute is the same punch. | Built |
| 14 | "It said sent to HR and HR ignored it." | Held punches notify HR and wait in the queue with their age. | Built |
| 15 | "I changed phone and it stopped working." | A new device still needs the face; the device description is on every try. | Built now |
| 16 | "My battery died mid punch." | A START with no punch and no FAIL: HR sees it and can ask for the charging evidence. | Built now |
| 17 | "My browser blocked the camera." | The browser error name (NotAllowedError) is stored. | Built now |
| 18 | "The page was in a weak network area." | FAIL with the network message, or a queued report sent later. | Built now |
| 19 | "I punched but the system lost it." | Punch and log rows are written in one request; a missing row with a START proves the request never finished. | Built |
| 20 | "HR deleted my punch." | Removing a punch is an audited decision with who and when. | Built |

## B. Faking the person

| # | Hypothesis | Answer | Status |
|---|---|---|---|
| 21 | A friend punches for me. | Face is matched to the template made at set-up. | Built |
| 22 | A photo of me on another phone. | Random two-movement challenge (blink, turn left, turn right), single use, 2 minutes. | Built |
| 23 | A video of me. | The challenge order is random and signed, so a prepared video rarely matches. | Built |
| 24 | A mask or a 3D model. | Movement challenge and face distance; held for HR on a poor match. | Built |
| 25 | My twin or a lookalike. | Face distance threshold; HR sees the picture. | Built |
| 26 | Re-enrolling my face as someone else. | Once set up, only HR can clear it. | Built |
| 27 | A colleague with my login enrols their own face. | Same: set-up is locked once done. | Built |
| 28 | A colleague uses my login on their phone. | Face still has to match. | Built |
| 29 | Punching in the dark so the check is weak. | Light lamp, poor light is held, and the picture is stored for HR. | Built |
| 30 | Wearing a cap or sunglasses. | Face distance rises, so the punch is held. | Built |
| 31 | Holding a printed face with cut-out eyes. | Blink and turn challenges. | Built |
| 32 | Replaying a recorded request to the server. | The challenge token is single use and expires. | Built |
| 33 | Sending a made-up face number. | The server compares with the sealed template; a fixed fake would be an exact repeat. | Built |
| 34 | Sending a fake picture. | The picture must be a real JPEG of the right size, kept for HR to look at. | Built |
| 35 | Taking the picture with the phone held up to a screen. | HR sees the picture; flagged patterns can be added. | Proposed |
| 36 | Someone else holding the phone while I stand nearby. | Face match decides; picture kept 90 days. | Built |
| 37 | Face data of a person who left reused. | Templates of leavers are deleted daily. | Built |
| 38 | Stealing a face template. | Stored encrypted with a key kept in Secret Manager. | Built |
| 39 | Changing the face model files on the phone. | The server compares numbers to the stored template, and holds a poor match. | Built |
| 40 | Brute-forcing punches until one passes. | Per-person rate limit and every attempt logged. | Built |

## C. Faking the place

| # | Hypothesis | Answer | Status |
|---|---|---|---|
| 41 | A fake-location app. | Held when the reported accuracy is unrealistically exact (under 3 m). | Built |
| 42 | The same fake spot every day. | Held when a position repeats to the last digit. | Built |
| 43 | Punching in at home and saying "office". | The place is named from the real position; away from the office needs a written reason. | Built |
| 44 | Jumping 500 km between punches. | Impossible journey (over 150 km/h) is held. | Built |
| 45 | Punching from the car park, not inside. | The office radius is set by HR; the map shows the spot. | Built |
| 46 | Punching and leaving at once. | Location stays on after an outside In; leaving 50 m away ends the time. | Built now |
| 47 | Turning location off right after punching. | The tracker records "location went off" and the visit ends there. | Built now |
| 48 | Closing the page to stop being tracked. | The visit then ends at the next punch; HR sees no LEFT event. Browsers cannot track a closed page. | Limit |
| 49 | Leaving the phone at the place and walking away. | Nothing in the browser can tell; the face punch for the next place and the gap shown to HR are the check. | Limit |
| 50 | Going to place B, an eatery, then back to A. | The gap between leaving A and the next punch is shown to HR, with a warning above 45 minutes. | Built now |
| 51 | Several real places in one day (A, B, A, company). | Each In and its LEFT is its own visit; the gap between visits is shown. | Built now |
| 52 | Tracking the whole route between places. | Not stored: a trail of someone's movements is excessive; only arrivals, departures and gaps. | Proposed |
| 53 | Detecting a long stop at an unpunched place. | Possible only with a continuous reading while the page is open; needs owner and lawyer approval and a new notice. | Proposed |
| 54 | A GPS jump while indoors. | Accuracy over the limit is held for HR. | Built |
| 55 | Using a VPN to hide the network place. | The network place is not used; the phone position is. | Built |
| 56 | Using a browser with a spoofed geolocation. | Same checks as 41 and 42. | Built |
| 57 | An emulator or rooted phone. | Not detectable from a web page; the face and journey checks still apply. | Limit |
| 58 | Punching from a neighbour's wifi spot. | Wifi is not used; GPS is. | Built |
| 59 | Reading the location from a stale cache. | The phone asks for a fresh reading when its last one is over 15 seconds old; the server does not re-check this. | Built (phone side) |
| 60 | Accuracy reported as very large to hide. | Held for HR when over the limit. | Built |

## D. Timing

| # | Hypothesis | Answer | Status |
|---|---|---|---|
| 61 | Changing the phone clock. | The server time is used, never the phone's. | Built |
| 62 | Punching In for a colleague at 9 and Out later. | Face match on both; HR sees each picture. | Built |
| 63 | Forgetting to punch Out. | The visit ends when the phone sees them leave, not at an Out. | Built now |
| 64 | Punching Out while still at the place. | The Out time is what it is; the picture and spot are stored. | Built |
| 65 | Pressing the wrong direction. | Direction must be chosen; Out is pre-picked after an In. | Built |
| 66 | Two Ins in a row. | Both are recorded; HR sees them in order. | Built |
| 67 | An In with no visit end. | The row says "no out punch". | Built |
| 68 | Punching exactly at the shift limit to beat lateness. | The register applies the same late rules to phone punches. | Built |
| 69 | Late mark waived by claiming overtime. | The waiver needs a written request and HR decision. | Built |
| 70 | A very short visit repeated for pay. | Time is by visit; HR sees many short ones. | Proposed |
| 71 | A visit longer than a day. | Visits close at the end of the IST day. | Built |
| 72 | Midnight crossing. | The day is the IST day of the In. | Built |
| 73 | Overtime counted from a phone punch. | Only after working hours, for people HR switches on. | Built |
| 74 | Back-dated punches. | Not possible: the time is set by the server. | Built |
| 75 | A punch after HR closed the month. | The server time is always now, so it lands in the current month; closing a month is not checked against phone punches. | Proposed |

## E. Accounts and access

| # | Hypothesis | Answer | Status |
|---|---|---|---|
| 76 | Using someone else's PIN. | The face still has to match for a punch. | Built |
| 77 | Guessing a PIN. | PIN attempts are limited; a wrong PIN is logged. | Built |
| 78 | Sharing a phone. | The device is on every record; the face decides. | Built |
| 79 | A person who has left still punches. | Their login is closed on exit. | Built |
| 80 | A person not enabled for phone punch tries. | Refused and logged with the reason. | Built |
| 81 | Not accepting the notice then claiming they never saw it. | Reading the notice is recorded with its version and time. | Built |
| 82 | "I was never told about location tracking." | The notice states it, and each person must read the new version again. | Built now |
| 83 | Revoking permission to hide a visit. | Recorded as "location went off" with the time. | Built now |
| 84 | Deleting the app data to lose a queued error report. | Only a phone-side queue is lost; the START already reached the server. | Built now |
| 85 | HR altering records quietly. | Decisions and removals are audited with who and when. | Built |

## F. What people say to HR afterwards

| # | Excuse | What HR opens | Status |
|---|---|---|---|
| 86 | "I was there all day." | The visit, its time, the spot on the map and the picture. | Built |
| 87 | "I punched but it did not save." | The punch list; nothing there plus a FAIL or START explains why. | Built now |
| 88 | "I left at 3, not 5." | LEFT time if the page was open; otherwise the next punch, shown honestly as such. | Built now |
| 89 | "I went to place B for the same work." | The next In at B, with its own note; the gap is on screen. | Built now |
| 90 | "I had lunch nearby." | The gap is shown; HR asks and the person writes a reason. | Built now |
| 91 | "The location was wrong." | Accuracy is stored with every punch and held when poor. | Built |
| 92 | "My phone is old." | Device description is stored; the failure step is shown. | Built now |
| 93 | "I was in a basement with no signal." | A queued report with its real time, or a held punch for accuracy. | Built now |
| 94 | "Someone used my login." | The face picture is shown. | Built |
| 95 | "The picture is not me." | HR compares with the set-up and can approve or decline. | Built |
| 96 | "My manager told me not to punch." | The manager's team view shows what they can see; instructions are not in the system. | Limit |
| 97 | "I did punch, HR lost it." | The punch row exists or it does not. | Built |
| 98 | "The system is spying on me." | The notice lists exactly what is read and when. | Built now |
| 99 | "I did not agree to this." | Reading the notice is a condition of use; the record shows when. | Built |
| 100 | "It happens to everyone." | HR can compare failures across people on the same day. | Built now |

## G. Not yet covered: choose what to build next

| # | Hypothesis | Proposal |
|---|---|---|
| 101 | A person whose punches fail more than others. | A weekly failure count per person on the HR dashboard. |
| 102 | A phone type that always fails. | Failures grouped by device description. |
| 103 | Many short visits to inflate time. | Count and total per day with a limit set by HR. |
| 104 | A stop at an unpunched place (the eatery) cannot be seen. | Dwell detection (53), after approval. |
| 105 | A visit with no note beyond three letters. | Minimum useful note, with HR's reply stored. |
| 106 | Punching In for work far from the stated place. | Compare the note with the Google place type and flag a mismatch. |
| 107 | A route that is much longer than possible. | Compare the gap with Google's travel time between the two places. |
| 108 | Punching with a rooted phone. | Not detectable on the web; a phone app would be needed. |
| 109 | A person who always punches at the same minute. | Pattern report for HR. |
| 110 | Group punching (many people at one spot, same second). | Cluster flag for HR. |
| 111 | A supervisor who approves their own team's flagged punches. | Flagged punches decided only by HR, never by the head. |
| 112 | A sick day claimed while punching elsewhere. | A leave and a punch on the same day is shown to HR. |

Counts: 100 hypotheses with a current answer, 12 more proposed. The things no browser can do are marked Limit; if HR
needs them, the only route is a phone app, which is a separate decision.
