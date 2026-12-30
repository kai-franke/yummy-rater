# Legacy Web: media deletion containment

**Scope:** the legacy Next.js/MongoDB application only. No schema/index change,
data migration, provider calls for cleanup, account linking or rollout is part
of this patch.

- An authenticated DELETE to the old image endpoint returns **403** for every
  ID. No existence or ownership check is possible from the legacy records.
  Unsigned requests still receive 401; unsupported methods receive 405.
- Removing a product pulls only that EAN from the account selected by the
  existing session subject. Removing/replacing an image edits the displayed URL;
  neither action deletes a Cloudinary asset. A failed replacement upload does
  not save the form. Image uploads themselves continue to work as before.
- Product writes allow the image URL for display but ignore client-supplied
  `public_id`. Historical IDs remain untouched on existing products and can be
  stale after an edit. Neither a URL, an upload response submitted by a client,
  nor an ID on an old product is proof of ownership.
- **Tradeoff:** unlinked uploads remain stored and may remain accessible at their
  existing URLs. This is not an erasure workflow; handle erasure requests
  separately with verified authority. Do not start a batch deletion. Retention
  and storage cost should be reviewed before any later cleanup design.

## Separate identity follow-up (proposal only)

GitHub and Google sign-ins currently share the same bare-subject lookup.
A session lacking a subject is now refused before account access. This does
**not** distinguish two different providers issuing the same subject. No
collision is known or asserted here. Do not blindly prefix existing rows:
they have no verified provider field. Do not infer identity from identifier
length, email, display name, image, or whichever provider signs in first.

For a separately approved identity migration:

1. Back up, rehearse on synthetic fixtures, and establish recovery and
   verification criteria. Design a unique `(provider, providerAccountId)`
   binding to an internal account key, using trusted server-side OAuth data.
   Cover *every* account read/write and mixed-version traffic before cutover.
2. Independently verify mappings before binding legacy accounts. An unresolved
   binding must fail closed with a distinct non-404 status; the current UI
   interprets 404 as a request to create a user. Never silently create a
   replacement, merge users, or fall back to a bare-subject match.
3. Reauthenticate old sessions that lack a verified provider. Manually resolve
   disputed bindings before granting access; validate that matching subjects
   at different providers stay isolated and known accounts retain their data.
4. Only after identity is reliable, consider a server-written upload ledger
   keyed by internal owner and provider asset identity. Define shared-reference
   and retention rules before reintroducing *any* physical deletion. Treat
   historical links as unverified, even after an account has been verified.

## Validation and release boundary

Run `npm ci`, `npm test`, `npx tsc --noEmit` and `npm run lint`. The route
tests replace authentication, MongoDB and Cloudinary with in-memory fixtures;
they require no secrets. Smoke-test image removal, replacement and a failed
upload with synthetic data. The legacy main hotfix was explicitly approved and Vercel reported production commit `da5811232b6ad8af2a995bccfcdb64940f9e9bc6` READY on 30 December 2026. Staging includes this same containment to avoid leaving the parallel web build vulnerable. Do not restore an older, deletion-capable
build for rollback: keep both deletion paths disabled (or take the affected
routes offline). Old clients may still call the retired image endpoint; 403
is intentional.
