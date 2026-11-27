# Office PC hosting: what we are doing (written 2026-11-27)

Read this first when continuing on the office PC. Repository: `AdityaChavan02/Global-ERP`.

**Choose the code line before starting.** As of 27 November 2026:

- `main` (commit `d04fa49e`) is **newer**. It already has the Access & Roles and HR Dashboard work merged, keeps the
  non-HR modules, and adds later changes made on 27 November (access packs, audit log limits, PF on full basic,
  contract payslips removed, earned leave after one year, bank details limited, Director menu, dashboard layout).
- `test` is the HR-only version (non-HR modules deleted). It does **not** have those later changes. This file lives here.

Recommended: deploy from `main`, and take only this file from `test`. Do not merge `test` into `main`: it would delete
the non-HR modules.

## 1. Goal

Run the HRMS for **this one company** (about 400 users, starting near 100) so that:

- the app **and** the database run together on one office PC that stays on all the time;
- people outside the office can use it from a phone or laptop at **`hr.enggcluster.com`**;
- every role (employee, department head, HR, finance, senior management) has a phone-friendly, app-like website;
- people working outside can punch in and out from the phone with location and a selfie match;
- it is secure, costs as little as possible, and the data stays in India.

## 2. Decisions

| Topic | Decision |
|---|---|
| Customers | Own company only. No selling to other firms for now. |
| Mobile | No app-store app. The website behaves like an app on phone and tablet screens (installable on Android and iPhone). |
| Hosting | Backend, frontend and database on the office PC. Never put the app online while the database stays in the office. |
| Domain | `enggcluster.com`, DNS stays at BigRock. No new domain is being bought. The DNS is not moving to Cloudflare. |
| Cost | As close to zero as possible. |
| Data | Stays in India. |

**Note:** `MASTER-IMPLEMENTATION-PLAN.md` still describes a multi-company product. This page records a different,
later decision by the owner; the master plan has not been updated yet.

## 3. How phones reach the PC

```
Phone / laptop -> hr.enggcluster.com -> office internet -> router (ports 80, 443) -> office PC (Caddy -> app)
Attendance device -> office network -> office PC
```

**First check (not done yet): is the office public IP real or shared?**

```powershell
(Invoke-WebRequest -UseBasicParsing https://api.ipify.org).Content
```

Compare with the **WAN IP** on the router's status page. Do not write the address into this repository.

- **Same, and fixed:** at BigRock add an A record, name `hr`, value the office public IP.
- **Same, but changes:** use a free dynamic DNS name (for example DuckDNS) and add a CNAME `hr` pointing to it.
- **Different (shared IP):** port forwarding will not work. Options: ask the provider for a public or static IP; or use a
  small server in India as a relay (Oracle free tier, which may be reclaimed if idle; or a paid VPS).

Do not point the domain at the office or open any port until section 5 is finished.

## 4. The PC

- Planned: 16 GB RAM, 1 TB SSD, Intel i5. **Confirm the generation** (12th or newer; a "5th gen" i5 is about ten years old).
- Best: a PC used only for this. If it is also used daily: separate non-admin user for daily work, automatic updates,
  disk encryption. A virus from daily browsing could otherwise reach salary and identity data.
- UPS for PC and router, wired network, fixed address inside the office.
- Ubuntu (directly or in a virtual machine) is preferred. Check Docker Desktop's licence terms before using it at work.
- Load test on a 2-core limit handled 400 active users with 95% of screens under 0.4 s and no errors
  (backend only, small data set, on a different computer), so this hardware should be enough.

## 5. Before it is reachable from the internet (blocking)

1. Move the database password, signing secret and other secrets out of `docker-compose.yml` into `.env`; change them.
2. Replace every test password; force a new password at first sign-in; extra sign-in step for HR, finance and admin.
3. **Office-wide request limit:** `/api` allows 900 requests a minute per internet address, and the whole office shares
   one. Count per signed-in user instead.
4. Put exactly one web server (Caddy) in front; never expose the backend or database ports (the sign-in limit can
   otherwise be dodged by faking the sender address).
5. `NODE_ENV=production`, HTTPS, secure cookies, allowed origin set to the real address.
6. Use a database role that cannot bypass row-level security (`RLS_DATABASE_URL` is not set today).
7. Close routes that work without sign-in (see `COMPLIANCE-REGISTER.md`).
8. Build the frontend as static files; today it runs the Vite development server.
9. Remove `NDA.docx` and the old trade data files from `Frontend/public` (anyone could download them).
10. Replace the old sender name and domain in the `MAIL_*` settings of `docker-compose.yml` if they are not wanted.
11. Nightly encrypted backup to a second disk and a copy off the PC (in India); do one restore as a test.
12. Services start by themselves after a restart; updates are automatic.

## 6. Phone screens and phone punch (not built)

- Installable web app (manifest, icons). iPhone users add it from Safari's Share menu; notifications only after that.
- Bottom bar by role (for example employee: Home, Attendance, Leave, Payslips, More). Same access rules as the desktop.
  Wide tables become cards.
- Phone punch: HR enables it per person and sets work sites; written consent; one enrolment; location and live camera
  at the moment of punching only; server time; inside the site and matched = recorded, anything else goes to the
  department head.
- `security.ts` currently blocks camera and location (`Permissions-Policy`); it must be changed.
- **Compliance register R3 applies:** off by default, legal checklist, consent per person with no penalty for refusing,
  a non-camera alternative with identical pay effect, store only encrypted face templates (never photos), delete on
  exit. `WEB-PRODUCT-PROCESS.md` says the opposite on photos versus templates: follow the register and have a lawyer
  confirm. Check the licence of any face-matching model before using it.
- Location can be faked and face matching can be fooled. Treat both as deterrents, not proof.

## 7. Order of work

1. Check the public IP (section 3) and the PC (section 4).
2. Security fixes and production setup (section 5). Use it inside the office only.
3. Domain, ports and HTTPS; a few trial users outside.
4. Phone layout: employee screens, then managers, then HR and finance.
5. Phone punch, only after the consent wording is approved.

## 8. Bringing it up on the office PC

Not in git, so copy these yourself (encrypted USB, never GitHub or chat):

- `.env` (see `rag_backend/.env.example`);
- the database dump and the uploaded documents (`data/storage`).

The migration history cannot build an empty database, so **restore the dump**; do not rely on `prisma migrate deploy`.
For real use take a fresh dump from the system that holds today's data. Do not use a development copy: its passwords
were reset for testing.

`docker-compose.local.yml` on the laptop is a local override and is not in git (it points at a test database and uses
ports 5015 and 5183). The office PC needs its own settings.

**Attendance device:** only one system may pull from it. When the new PC takes over, switch the device off in the old
system and on in the new one.

## 9. Still open

- Public IP: real or shared, fixed or changing.
- PC: dedicated or also used daily; processor generation; operating system.
- Written agreement from the company on hosting in the office, and from whoever manages the network and internet line.
- Lawyer review of the consent wording before phone punch.
- Business decisions in `OPEN-DECISIONS-AND-NEXT-STEPS-2026-11-25.md`.
- `main` versus `test`: confirm which one is deployed. The security points in section 5 and the load test were checked
  on the `test` code; check them again on `main`.

## Prompt to paste on the office PC

> Read `CLAUDE.md`, then `docs/official/OFFICE-PC-HOSTING-PLAN.md`, `docs/official/COMPLIANCE-REGISTER.md` and
> `docs/official/OPEN-DECISIONS-AND-NEXT-STEPS-2026-11-25.md`. We are on branch `main` (get the hosting plan with
> `git checkout origin/test -- docs/official/OFFICE-PC-HOSTING-PLAN.md`). Help me with section 7 of the
> hosting plan, starting at step 1. Do not expose anything to the internet until section 5 is done, never print or
> commit `.env`, and ask before changing the database or the attendance device.
