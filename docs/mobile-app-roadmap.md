# ClusterHR Android app: roadmap to Google Play

Written 2026-12-23.

## Where we are
- `mobile/` holds a Capacitor Android project: app ID `com.enggclusterpune.hr`, ClusterHR icon and splash, camera and location permissions, loads https://hr.enggclusterpune.com, offline page. minSdk 26, targetSdk 37.
- Build tools are in `C:\Users\Aditya\android-tools` (JDK 21, Android SDK). Debug APK: `C:\Users\Aditya\Desktop\AI\ClusterHR-test.apk`. Build with `gradlew assembleDebug` in `mobile/android`, with JAVA_HOME and ANDROID_HOME pointing there.
- In-app downloads are written (`Frontend/src/app/utils/nativeShell.ts`, Filesystem and Share plugins, MIT) but need the website published; not tested on a phone.
- Printing (`window.print`, print pop-ups) does not work in the app yet.
- Nothing about the app is published or committed.

## Decisions already made
- Capacitor, not a rewrite. The app shows the live web app, so data is shared and no extra hosting is needed.
- Every feature in the mobile web view must work in the app.
- No background location in the first release.

## Decisions the owner still has to make
| # | Question | Recommendation |
|---|---|---|
| 1 | Add an "I agree" consent screen for face and location? This changes the 2026-11-27 rule that there is no consent choice. | Yes. Someone who declines punches on the office device. |
| 2 | Play account as organisation or personal? | Organisation (needs a D-U-N-S number). |
| 3 | Public listing or private (managed Google Play)? | Public, unless the company manages employees' phones. |
| 4 | Add fingerprint punch on a registered phone? | Later, after the first release. |

## Phase 0: owner paperwork (start now, it takes longest)
- [ ] Company details for Play: legal name, address, website, support email and phone.
- [ ] D-U-N-S number.
- [ ] Play Console account (one-time fee, USD 25), identity verification.
- [ ] Lawyer review of the face and location notice and the privacy policy (DPDP Act and Rules).
- Done when: the Play account is verified.

## Phase 1: first test APK
- [x] Install JDK 21, Android command-line tools, platform and build tools; accept the SDK licence (needs the owner's yes).
- [x] Build a debug APK; copy it to the owner's folder.
- [ ] Owner installs it and checks sign-in, menus, punch.
- Done when: sign-in and all screens open on a real Android phone.

## Phase 2: make everything work natively (built 2026-12-24, not yet tried on a phone)
Debug and unsigned release builds compile. "Built" below means written and compiled, not tested on a device.
- [ ] Downloads and sharing (built; share sheet).
- [ ] Uploads and camera or gallery (Capacitor's own file chooser; nothing added).
- [ ] Face setup and face punch with the camera.
- [ ] Location at punch time; a fake-location app is refused (built; last known fixes only).
- [ ] Push notifications through Firebase (app registered in project clusterhr-663a3, app and server built). Needs the server published.
- [ ] Android back button, keyboard and notch spacing, printing (built).
- [ ] External links open in the right app (Capacitor default).
- [ ] Stay signed in; sign-out removes the phone's notification token (built).
- [ ] App lock with the phone's fingerprint or PIN, switched on by each person under Account (built).
- [ ] "Please update" screen: raise `MIN_BUILD` in `Frontend/src/app/utils/nativeShell.ts` with `versionCode`.
- [x] Speed: built files are served with a one-year cache (`firebase.json`). Cold start on mobile data not measured.

## Phase 3: privacy and Play policy
- [ ] Consent: notice with "I agree / I do not agree" and withdrawal that deletes the face data. Built, **switched off**
  (Policy Configuration, `attendance.phone_punch.consent_choice`). Owner decides when to switch it on.
- [ ] `/privacy` and `/delete-data` pages (built; lawyer to check the wording; publish with the website).
- [x] Permissions are asked only when the feature is used.
- [x] `docs/official/COMPLIANCE-REGISTER.md` updated.

## Phase 4: security and testing
- [x] Release build not debuggable, HTTPS only, backup off; other sites open in the phone's browser.
- [x] `bash scripts/security-test.sh`: 211 passed, 0 failed (2026-12-24).
- [ ] Device test on 3 phones, each role, face accuracy, poor or no network (owner and staff, on real phones).

## Phase 5: release build and listing
- [ ] Upload key: run `mobile/make-upload-key.ps1` yourself, then back up `mobile/android/upload-key.jks` and the password in two places. Signing is wired up; the key is ignored by git.
- [ ] Signed Android App Bundle (`.aab`), version code and name; enrol in Play App Signing.
- [ ] Listing: name, short and full description, 512 px icon, 1024x500 feature graphic, phone screenshots with made-up data.
- [ ] Data safety form, content rating, target audience (18+), ads: none.
- [ ] App access: demo account with made-up data, where face punch works from anywhere, with written steps.

## Phase 6: testing track, then production
- [ ] Internal testing with the owner and HR.
- [ ] Closed testing with a small group of employees. A new personal account needs at least 12 testers for 14 days before production.
- [ ] Fix pre-launch report and tester findings.
- [ ] Production with a staged rollout. Keep the web app as the fallback.
- [ ] After launch: watch crashes and reviews; raise the target SDK yearly.

## Feature checklist (test each in the app)
Sign-in and OTP · dashboard · attendance and calendar · face setup · punch in and out · corrections · leave and comp-off · salary, payslips, salary report, ledger · gratuity and claim forms · DSI with photos · Tasks (list, board, calendar, notes) · holidays · documents and policies · notifications · HR and admin screens available on mobile (employee master, approvals, payroll, access and roles, policy configuration).

## Risks
| Risk | Reduce it by |
|---|---|
| Rejected as "just a website" | Push, native downloads, camera, location, app lock. |
| Rejected for face or location data | Consent screen, matching privacy policy and Data safety form. |
| Reviewer cannot test | Demo account that works from anywhere. |
| Lost signing key | Play App Signing and two backups. |
| Face match accepts the wrong person | Test in Phase 4 before relying on it; HR review of near misses. |
| No internet | Clear offline screen; office device for punching. |

## Policy facts
- New apps must target Android 16 (API 36) or higher from 31 August 2026 ([Google](https://developer.android.com/google/play/requirements/target-sdk?hl=en)). We target 37.
- Account deletion is required for apps that let users create accounts ([Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)). HR creates ours, so it may not apply; we add the request page anyway.
- Not checked against current Google text: the 12-tester rule, D-U-N-S, the fee, consent wording for face data, and the website-only app rule. Check these in Play Console before Phase 5.

## Prompt to continue the work

```
Continue the ClusterHR Android app in C:\Users\Aditya\Desktop\AI\globalerp.
First read docs/mobile-app-roadmap.md, then CLAUDE.md and the docs it requires.
The owner is non-technical: explain plainly and briefly.

Goal: publish ClusterHR on Google Play. Capacitor project in mobile/. Every feature
in the mobile web view must work in the app. No background location in this release.

Work through the roadmap in order, starting with Phase 1: install the Java and
Android build tools (ask me before downloading or accepting the SDK licence), build
a debug APK and tell me where it is and how to install it. Then Phases 2 to 4.
Tick items in the roadmap as they are finished and verified, and say plainly what
was not tested on a real phone.

Rules: ask before publishing to the live server or website, before committing, and
before changing what data is collected. Never commit keys or keystores (public repo).
Never put real employee data in screenshots, the demo account or the store listing.
Ask me the open decisions in the roadmap when each one blocks work.
```
