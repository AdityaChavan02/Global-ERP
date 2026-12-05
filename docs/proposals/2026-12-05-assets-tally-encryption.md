# Proposal: detailed asset tracking, Tally connection, stronger encryption

05/12/2026. Research and a plan only; nothing in this document is built.

**Check against the plan first.** `MASTER-IMPLEMENTATION-PLAN.md` puts fixed assets under the later Accounting System and machine maintenance under the paused Manufacturing System. The current asset register was built as a stated exception (01/12/2026). Everything in part 1 widens that exception, so it needs your yes before building.

## 1. Assets down to the part

### What the large products do
| Product | Idea worth taking |
|---|---|
| IBM Maximo | A serialised part is a record of its own that moves between machine, store and repair; every move is a transaction. Its swap screen is known to be very complex: ours must not be. |
| SAP Plant Maintenance | "Where" (functional location) is separate from "what" (the physical equipment), with install and removal history on both. Maintenance orders collect cost. |
| GLPI (IT assets) | A PC lists its processor, memory, disk, battery and so on; every part added or removed is written to the PC's history. |
| Snipe-IT (IT assets) | Parts are installed into an asset and their cost adds to its value; consumables are used up instead. |
| Fiix, UpKeep, MaintainX (maintenance) | Multi-level tree, criticality rating, spare-part minimum stock, downtime log, QR scan, repair-or-replace view. |

What we have today: one flat register, history, QR/barcode, maintenance schedule and log, consumable stock, cost forecast with approve/raise.

### How we would build it
1. **One tree.** Every asset may sit inside another: machine → spindle → bearing; PC → RAM, disk, monitor, mouse. A part is an ordinary asset with a parent, so it already has a code, QR, warranty, vendor and history.
2. **Only serialise what matters.** RAM, disk, motor: own record with serial number. Bolts, belts, filters: counted stock, used against the machine.
3. **One action, "Replace part".** Scan the machine, pick the part, say where the old one went (store, repair, scrap), pick the new one from stock or add it with its invoice. Both histories write themselves.
4. **Invoices at every level.** A file can be attached to an asset, a part or a repair. The machine's page shows everything underneath with a total.
5. **Breakdown record.** Stopped at, running again at, cause, parts used, cost. Gives downtime hours and mean time between failures without extra typing.
6. **Criticality A/B/C.** For A machines the system asks once for: spare on the shelf or lead time in days, service contact, standby arrangement. Missing answers show as a risk.
7. **Emergency.** "Report breakdown" on scan: tells the plant head and asset managers at once, shows spares in stock, warranty or service contract, and the vendor's number.
8. **Money.** Per machine: purchase, repairs to date, this year's spend, next 12 months expected (schedule, parts reaching end of life, contracts), and a flag when repairs pass a set share of replacement cost.
9. **Plant head screen.** Only what needs attention: machines down, A machines without a spare, maintenance overdue, warranty ending, budget ahead.

### Order of work
| Step | Contents | Size |
|---|---|---|
| A | Tree, replace part, invoices at every level, cost total | about 1 to 2 weeks |
| B | Breakdown record, criticality, spares linked to machines, emergency screen | about 1 to 2 weeks |
| C | 12-month budget, repair-or-replace, plant head screen | about 1 week |

Depreciation stays out: it belongs to accounting (Tally for now). Sizes are estimates.

## 2. Tally

**Is there a connector?** TallyPrime itself accepts requests over HTTP on port 9000 (XML; native JSON from release 7.0). There is nothing to buy for this, but there is also **no login and no encryption on that port**. Tally's own guidance is to put an authenticating gateway in front of it. It must never be opened to the internet.

### How we would connect
```
ClusterHR (cloud)  <-- HTTPS, outbound only --  small agent on the accounts PC  -->  localhost:9000  TallyPrime
```
The agent is the same pattern as our punch agent: it asks the server for work, so no router port is opened and Tally is never reachable from outside.

1. Finance confirms a month in ClusterHR.
2. The server prepares the salary journal: salaries, PF, ESI, professional tax, advances, net payable, **as department totals, not names**.
3. Finance maps each head to a Tally ledger once.
4. Finance sees a preview and presses "Send to Tally".
5. The agent posts it, reads Tally's answer (status and line errors), and reports back. A transport "OK" alone is not success.
6. Later: purchase vouchers for asset and repair invoices.

### Safety
| Risk | Control |
|---|---|
| Port 9000 has no password | Bound to this PC only; firewall blocks it from the network |
| Someone imitates the agent | Its own revocable key, one company only, TLS certificate checked |
| Wrong or hostile request | The agent accepts a fixed list of voucher types; no free-form Tally commands |
| Voucher posted twice | Our own fixed voucher id; ask Tally whether it exists before any retry (Tally's pages do not promise duplicate protection, so test it) |
| Books damaged during trials | Test company first; Tally backup before the first live post |
| Personal data | Totals only; every send is written to the audit log |

Needed from you: TallyPrime release number, which PC it runs on and whether it stays on, and the accountant's ledger names. The agent cannot post while Tally is closed; it waits and retries.

## 3. Encryption and post-quantum protection

### Where we stand (checked 05/12/2026)
- **The live address already accepts a post-quantum hybrid key exchange** (X25519MLKEM768, TLS 1.3). Tested against hr.enggclusterpune.com. Browsers that support it use it with no change from us. Google enables it by default on its front ends.
- Aadhaar, PAN, bank account and passport numbers, and stored files, are encrypted with AES-256-GCM. AES-256 is considered safe against quantum computers.
- PINs and passwords are bcrypt hashes. Sign-in tokens use HS256 (a shared-secret method, not broken by known quantum attacks if the secret is long).
- **Not confirmed:** whether the link from our server to the database uses post-quantum key exchange. The server runs Node 20 with OpenSSL 3.0, which has no ML-KEM, so assume it does not.

"Post-quantum standard" means NIST FIPS 203 (ML-KEM), 204 (ML-DSA) and 205 (SLH-DSA). We should use these through Google and Node, never write our own cryptography. Stacking more ciphers on the same data adds failure points more than safety; layers should protect different things.

### Layers, in order of value
1. **Key custody.** One `FIELD_KEY` protects all encrypted fields and files. Move to envelope encryption: data keys wrapped by a key in Google Cloud KMS, with rotation. Keep an offline recovery copy. Biggest gain today.
2. **Wider field encryption.** Salary figures, medical, nominee and family details; stop copying whole employee rows into the audit log.
3. **Database backups** encrypted before they are stored, with a hybrid post-quantum recipient (for example the `age` tool's post-quantum keys; verify version and licence first), and a restore test.
4. **Server to database:** Node 24 (OpenSSL 3.5) and certificate verification, then test what Supabase actually negotiates.
5. **Signatures** (ML-DSA) on payslips, offers and the audit log chain, so tampering shows. Worth doing after 1 to 4.
6. **Inventory** of every place cryptography is used, kept with the compliance register. India's task force (DST, February 2026) targets high-risk systems around 2030 and the rest by 2035; confirm the final dates before relying on them.

Encryption does not help against a stolen sign-in, so access rules, PIN throttling and the open items in the compliance register matter at least as much. Its audit of 03/10/2026 listed several; some have been fixed since, so it should be re-run before any security claim to a customer.

## Sources
- Maximo: https://community.ibm.com/community/user/discussion/wheres-the-rotating-assets-work-history and https://www.ibm.com/support/pages/node/226613
- SAP: https://learning.sap.com/learning-journeys/implementing-sap-s-4hana-cloud-private-edition-for-service/structuring-and-displaying-technical-objects-and-boms_f1abec46-a4a9-49b3-93dc-8227f05e91dd
- GLPI: https://help.glpi-project.org/documentation/modules/assets/computers
- Snipe-IT (third-party mirror): https://mintlify.wiki/grokability/snipe-it/features/components
- Fiix, UpKeep, MaintainX (vendor pages, treat comparisons as marketing): https://www.fiixsoftware.com/cmms/asset-management-software/ , https://upkeep.com/blog/maintainx-vs-upkeep/ , https://www.getmaintainx.com/asset-management-software
- Tally: https://help.tallysolutions.com/xml-integration/ , https://help.tallysolutions.com/pre-requisites-for-integrations/ , https://help.tallysolutions.com/building-tunnel-based-connectivity-for-tallyprime-integrations/ , https://help.tallysolutions.com/tally-prime-integration-using-json-1/
- Google post-quantum TLS: https://docs.cloud.google.com/load-balancing/docs/post-quantum-tls
- Node ML-KEM: https://nodejs.org/api/webcrypto.md
- India task force: https://dst.gov.in/sites/default/files/Report_TaskForce_PQMigration_4Feb26%20(v1).pdf

Behaviour was studied from public documentation only; no code from any of these products is used (plan §2.10).
