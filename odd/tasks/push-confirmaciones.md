# Push notifications for RSVP replies

Objective: event managers get a Web Push on every online RSVP reply; the panel guides them to enable notifications and install it as an app.
Branch: `feat/push-confirmaciones` (from `main`). Delivery: ask-on-risk. Runner: none (no test framework) — `npm run typecheck`, `npm run lint`, `npm run db:check`, `npm run check:push`, manual browser check.

## Specs

- S1. Push on every online RSVP reply, both confirm and decline: «Le llegará un aviso tanto cuando una familia confirma como cuando avisa que no va». Examples: «Familia Montes confirmó: van 4 de 4», «Tía Lupe y Beto no podrán ir». The RSVP save must succeed even if push fails.
- S2. Recipients: «los que esten commo gestores o admins de un evento deben poder recibir esa notifiacion push». Only for events whose plan includes 'rsvp' (Premium), per event. Every active membership with role owner, admin or staff (not viewer) that reaches the event (client scope or event scope) whose user enabled push on a device. Viewers get neither the onboarding nor the settings card. Platform admins are not included (assumption).
- S3. Consent is explicit and recorded: «algo que registre que el cliente ya acepto recibir notificaciones». A subscription is stored per user and device.
- S4. Android/desktop flow: «la primera vez que entre le sale el aviso de activar notifiaciones, las activa y despues de ahi justamente le aparece lo de instalar o agregar al inicio».
- S5. iPhone flow (install first, required by iOS): add to home screen guide → open from the icon → «Activa los avisos».
- S6. Dismissal is not nagging: if closed without accepting, do not show the prompt on every visit; the option stays available in settings (assumption from the agreed proposal).
- S8. Weekly summary push: «semanalmente podriamos avisar con una notifiacion el resumen, de n confirmados, n no asitiran y n faltan».
- S9. Summary email: «lo del correo de resumen igual ai estaria genial igual». Frequency assumed weekly, same content as S8 (to confirm with the user).
- S7. The panel is installable as a PWA (manifest + service worker) so the manager has a home-screen shortcut: «necesita tener un acceso directo en su telefono para no esta buscando siempre la pagina».

## Tasks

- T1 [S2,S3] DB: `push_subscriptions` table (sealed), SECURITY DEFINER functions save/delete/list-for-event, schema registration, `db:check`. Route: inline. Risk: item 2 (security definer, sealed table). Status: done, commit 1cdb930; `db:check` passed; app role denied direct select; inactive user save rejected.
- T2 [S1,S2] Domain port + `web-push` adapter + env vars + wire into `SubmitRsvp` (repository returns event/family data). Route: inline. Risk: item 5 (new dependency). Status: done, commit 38b0e8f; typecheck + oxlint clean; npm audit findings pre-existing, none from web-push.
- T3 [S7] PWA: manifest, icons, `/sw.js` (push + notificationclick), headers. Route: inline. Status: done, commit d66db59; /sw.js 200 with no-cache, manifest 200.
- T4 [S3-S6] Panel onboarding: subscribe/unsubscribe actions, Android flow (notify → install), iOS flow (install → notify), dismissal memory, settings toggle. Route: inline. Status: done, commit fdc40d6; typecheck + lint clean; NOT visually verified (needs panel login + VAPID keys).
- T6 [S8,S9] Weekly summary job (Vercel Cron route, protected by secret): push + email per event to the same recipients. Route: inline. Risk: item 5 (cron/deploy config). Status: done, commit a8bc3cb; unauthenticated call returns 401. Schedule Mondays 15:00 UTC (09:00 Mérida).
- T5 [S1] `check:push` script and env docs. Route: inline. Status: done, commit 8abe7ac; check:push with temporary keys: 0 subscriptions, exit 0.

## Log

- L1 (2026-12-08, user, verbatim): «mira es que mi idea es que el cliente pueda recibir push, la idea es que sienta que tiene el control, los que esten commo gestores o admins de un evento deben poder recibir esa notifiacion push, y si estaria bien ponerlo, aunque sea como dices en iphone solo podriaos agregar igual algo que registre que el cliente ya acepto recibir notificaciones y que ahi mismo le indique que debe agregarlo a su pantalla de inicio o instalarlo asi como dices, a fin de cuentas esto como es para el admin si necesita tener un acceso directo en su telefono para no esta buscando siempre la pagina,»
- L2 (2026-12-08, user, verbatim): «mi idea en android seria laprimera vez que entre le sale el aviso de activar notifiaciones, las activa y despues de ahi justamente le aparece lo de instalar o agregar al inicio, un flujo asi similar quisiera para iphone»
- L3 (2026-12-08, user, verbatim): «ok perfecto hazlo, con eso ya le llegaran las notificaciones al confirmar o rechazar?»
- L4: Mapping done (explorer). Hook after `submitReply` in `SubmitRsvp` (outside the transaction). Recipients need a SECURITY DEFINER function because the RSVP path has no session. No test runner exists. Email per reply left out of scope (digest proposed, undecided).
- L5 (2026-12-08, user, verbatim): «igual supongamos que semanalmente podriamos avisar con una notifiacion el resumen, de n confirmados, n no asitiran y n faltan, por cierto lo del correo de resumen igual ai estaria genial igual»
- L6: All tasks implemented. Pending: independent verifier (high-risk items 2 and 5), native review (RDD on, review_due high_risk), visual check of panel onboarding, VAPID/CRON env in local and Vercel, production migration. Engram mirror pending: hook blocked mem_save under auto mode.
- L7: Independent verifier: all S1-S9 PASS (static), no blockers; typecheck, oxlint, db:check pass. Hardening applied from its advisories: push endpoint allowlist (FCM, Mozilla, Apple, WNS), max 10 subscriptions per user, browser unsubscribes on sign-out. Probe: allowlist accepts the 4 services and rejects evil.com, suffix spoofing, http and localhost; message texts match S1/S8 examples. Open decisions: viewer role receives pushes (S2), weekly vs daily email (S9).
- L8: Native review (risk, resilience, reliability) APPROVED and acknowledged, lineage review-726db7e22bb68f9d, over 2d50a14..486e5e2. Advisory findings applied afterwards: 10s push timeout, SW click only navigates panel windows (fallback openWindow), onboarding offers notify when not subscribed even if permission granted, sign-out unsubscribes locally first, email text singular forms, SQL endpoint allowlist (probe: accepts FCM/Apple/Mozilla/WNS, rejects evil.com, suffix spoofing, http). Not applied: pruning 400/403 (a VAPID misconfig would wipe all subscriptions). Open: no automated tests (no runner in the repo).
- L9 (2026-12-08): User on excluding viewers: «si». Recipients now exclude role viewer (SQL app.event_recipient_user_ids, also applies to summary emails); onboarding and confirmaciones card hidden for viewers.
- L10 (2026-12-08): User confirms weekly summary email: «si esta perfecto». S9 frequency settled: weekly, Monday 09:00 Mérida, with the push. No open decisions remain.
- L11 (2026-12-08): User: «si hazlo» (remind on every login until accepted) and «esas notificaciones deben llegarle al usuario admin, de los eventos premium, si ese mismo usuario tiene un evento basico solo las notificaciones del evento premium van a llegarle ... siguiendo la regla de lo que ofrece cada plan». Found: per-reply push had no plan check (submitReply does not gate by plan; only the weekly summary did). Fix: app.event_recipient_user_ids requires the event's plan to include 'rsvp'; "Ahora no" snoozes now cleared when the login form mounts (snooze.ts).
