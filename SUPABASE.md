# CREW LINK hosted integration

Supabase project: `crew-link`, Tokyo (`ap-northeast-1`). Project ref: `xdbtjasmyhhefhgrbqnh`.

The site is hosted separately through Sites. The initial Site audience is owner-only. Supabase provides the Postgres database, Auth, and the `crew-billing` Edge Function.

## Implemented

- Public, read-only directory of six fictional sample profiles.
- Supabase email/password sign-in and sign-up UI, with email confirmation preserved.
- Owner-only profile saves and favorite lists using the authenticated user ID and RLS.
- Read-only billing state through a JWT-protected Edge Function. Financial writes are unavailable to browser roles.
- Only the publishable client key is bundled. No service-role or Stripe secret is included in the site.
- Static build copies only `index.html` and `assets/`; server files, environment files, database files, and tests are not deployed as web assets.

## Remaining setup

New projects use Supabase's restricted test mail sender. Configure custom SMTP before opening general registrations. Set the Auth Site URL and allowed redirect URL to the returned deployment URL in the Supabase dashboard. Do not disable email confirmation. End-to-end email delivery and login have not been tested with a real person's account.

AWS SES was selected for the sender. See `ops/SES-SETUP.md` for the reviewed scope and current blockers. Japanese confirmation templates, confirmation-code entry, and signup-email resend are prepared. Hosted Auth settings and actual SES delivery are not yet configured; checking in a template does not apply it to the hosted project.

The deployed payment endpoint deliberately reports `ready: false` and rejects all write requests. Connecting Stripe Checkout, webhook fulfillment, subscription updates, and refunds to Postgres is still required. The local SQLite implementation remains in the repository as a tested reference; it is not the deployed payment processor. Refund conditions and member verification also remain pending. No funds are collected by the hosted site.

Sample conversations remain browser-only demonstrations and do not count toward deposit eligibility. Real member discovery, matching, moderation, and messaging are not enabled. Private saved profiles are not publicly listed.

## Verification

Apply the checked-in schema and seed, then run `supabase/tests/ownership.sql` through the database connection. The test transaction rolls back all synthetic accounts and checks ownership, cross-user isolation, guest isolation, and client financial-write rejection. `npm test` checks the separate local payment implementation.

Use `npm run build` for the static build. Public client configuration is in `assets/cloud-config.js`. The bundled SDK is pinned to `@supabase/supabase-js@2.120.1` in the lockfile; regenerate with esbuild using the same dependency version when updating it.
