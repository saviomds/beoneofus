# Phase 4A migration backup and recovery plan

This is a preparation document. Do not run these steps until the migration has
separate written approval and the data-residency review is complete.

## Before applying

1. Freeze schema deployments and record the exact application commit and
   Supabase project/ref, region, PostgreSQL version, and current migration list.
2. Take a provider-supported full database backup and a separate schema-only
   dump. Encrypt both, restrict access, record checksums, and verify the restore
   into an isolated non-production database before scheduling execution.
3. Record row counts and schema fingerprints for existing objects, especially
   `/shop`, `/orders`, and `/dash/marketplace` backing tables and policies.
4. Confirm the backup retention and storage location meet Rwanda residency,
   transfer, and processor requirements. Do not place customer data in a
   backup target that has not passed that review.

## Recovery decision

- If the migration transaction fails, PostgreSQL rolls back the transaction;
  preserve the error output and investigate. Do not run the rollback.
- If the migration succeeds but the application is not enabled, keep the
  Marketplace schema gated and correct forward with a reviewed additive
  migration whenever possible.
- The rollback script is destructive to Marketplace data. Only use it after a
  separate written rollback approval, after exporting Marketplace rows and
  verifying that export in an isolated recovery database.
- The rollback has no `CASCADE`; an unexpected dependency makes it fail closed.
  Do not remove that dependency automatically. Identify its owner and review
  the dependency before preparing a narrowly scoped change.
- For timed-out payments, a scheduled worker should query provider status at 1,
  5, 15 and 60 minutes, then 6 and 24 hours. Unknown or unavailable results
  keep the reservation and schedule another query. At 24 hours, the database
  marks the attempt for manual review and emits an order event. Release is
  allowed only after an authoritative terminal failed or cancelled result is
  recorded; successful or uncertain payments never release inventory
  automatically. Operations must page and resolve manual review items.
  Provider contracts must establish their maximum finality window before live
  activation.
- Restore a full backup only under the incident recovery plan. A database-wide
  restore can overwrite unrelated BeOneOfUs changes made after the backup, so
  test and approve the exact recovery point first.

## Post-recovery checks

Compare schema fingerprints and row counts for all pre-existing schemas and
Marketplace objects, verify RLS and grants, and keep the feature flag and
`MARKETPLACE_DATA_PROCESSING_APPROVED` gate disabled until the independent
security and residency reviews are complete.
