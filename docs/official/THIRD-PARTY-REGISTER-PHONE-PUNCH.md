# Third-party components added for phone punch, mobile and hosting (2026-11-27)

Rule applied: any licence is acceptable when the company can use the software commercially or internally with no legal trouble
(`MASTER-IMPLEMENTATION-PLAN.md` §2.10). Everything below is MIT, Apache-2.0 or PostgreSQL-style: **green tier, no lawyer note needed
for the code**. The face-model weights are the one item to have a lawyer glance at (last row), as the plan asks for any model weights.

| Component | Version | Licence | Where used | Modified | Delivery |
|---|---|---|---|---|---|
| `@vladmandic/face-api` (TensorFlow.js based) | 1.7.15 | MIT | Phone: finds the face and turns it into a 128-number template, in the browser | No | Self-hosted, in the website files |
| Face detector model (tiny face detector) | from the package | MIT (package licence) | `Frontend/public/models` | No | Same |
| 68-point tiny landmark model | from the package | MIT (package licence) | Blink / head-turn live check | No | Same |
| Face recognition model (ResNet-34 style, 128-number output) | from the package | MIT (package); the underlying network is the public-domain dlib model converted by the face-api.js author | Matching the face to the enrolled template | No | Same |
| `otplib` | 12.0.1 | MIT | Second sign-in step (authenticator app codes) | No | Backend |
| `qrcode` | 1.5.4 | MIT | Draws the set-up QR code | No | Backend |
| Caddy | 2 (image `caddy:2-alpine`) | Apache-2.0 | HTTPS, headers, serves the website, proxies `/api` | No | Container |
| `supabase/postgres` | 17.6.1.173 | PostgreSQL licence (plus its bundled extensions' own licences) | Database (already in use) | No | Container |

**Deliberately not shipped:** the package's age/gender and facial-expression models are not copied into the product (compliance register
R2: no emotion or biometric categorisation). Only the three models needed for detection, landmarks and recognition are in `Frontend/public/models`.

**To confirm with the licensing lawyer before general rollout:** the training-data terms behind the face recognition weights. The code
licences above are clear; the weights are a model, and the plan asks for a one-time lawyer review of any model.

**Fonts and scripts:** the Google Fonts preconnect was removed from `index.html`; all fonts come from the bundled `@fontsource` package, so
no visitor's address is sent to a third party. The content-security policy allows only the site's own address.
