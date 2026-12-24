# Phase 4A production migration readiness

**Status: HOLD. No production schema changes were made.** This review records
read-only checks and isolated CLI dry-runs. It does not authorize migration
execution or customer-data processing.

## Approved migration identity

- File: `migrations/20261214_marketplace_phase4a.sql`
- SHA-256: `88ac4a677b16dddfff7edd0eb088076faebb03fe30e9e99c3f5b32d637adcff4`
- Git commit: `8018bbbaa11b41ddb50f560b9802d5b4dba3a34d`
- The commit contains only this migration file. Do not alter it without renewed
  review and approval.

## Production read-only preflight

Target project: `beoneofus` (`jwjrogchwfzofpaczaah`), status `ACTIVE_HEALTHY`,
PostgreSQL 17.6. The project was explicitly targeted for all remote queries.

- No public `mkt_*` relations or functions exist.
- Migration version `20261214` is not recorded remotely.
- Supabase roles `anon`, `authenticated`, `service_role`, and `postgres`,
  `auth.users`, and `pgcrypto` exist.
- The CLI database query ran as `supabase_read_only_user`, for which
  `has_schema_privilege(current_user, 'public', 'create')` is false. The current
  credential cannot establish production DDL permissions.
- No marketplace migration, rollback, transaction, seed, or application write
  was executed against production.

## Backup and recovery status

`supabase backups list --remote=jwjrogchwfzofpaczaah` returned
`walg_enabled=true`, `pitr_enabled=false`, an empty `backups` array, and empty
physical-backup metadata. Thus no backup identifier or available recovery point
could be verified through the Supabase API. No backup or restore was initiated.
The DBA must provide backup identifier/type, completion time and status, latest
recoverable point, retention, and evidence of a successful restore into an
authorized isolated environment before execution is reconsidered.

Supabase documents daily backups for Pro, Team, and Enterprise plans (with
plan-dependent retention), and says Free projects do not receive automatic
daily backups. Its documentation also says database backups omit Storage API
object contents, custom-role passwords are not restored, and an in-place
restore makes the project unavailable during restoration. An isolated restore
to a new project is the preferred verification path where supported. See
[Supabase database backups](https://supabase.com/docs/guides/platform/backups),
[Free plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups),
and [restore to a new project](https://supabase.com/docs/guides/platform/clone-project).

No project plan was inferred from the empty backup response. Enabling a paid
plan or PITR could incur cost and was not done.

## Migration-history reconciliation

The remote history table contains 24 applied entries. Each uses a 14-digit
timestamp and has one recorded statement:

| Remote version | Remote migration name |
| --- | --- |
| 20260617143950 | create_chat_tasks |
| 20260617144717 | chat_tasks_assigned_to |
| 20260620035849 | 20260620_missing_tables_and_profile_columns |
| 20260620035932 | 20260620_posts_social_columns |
| 20260620040443 | 20260620_endorsements_compatibility |
| 20260620093533 | jobs_management_columns |
| 20260620100429 | jobs_image_url |
| 20260623130411 | ecosystem_tables_v1 |
| 20260625141013 | talent_ecosystem_patch |
| 20260703102703 | create_organizations_model |
| 20260703103322 | harden_organization_functions |
| 20260703103623 | organizations_owner_fk_to_profiles |
| 20260703104515 | org_members_fk_to_profiles |
| 20260703114900 | verification_pipeline |
| 20260704024542 | org_assets_public_bucket |
| 20260704071257 | guard_profile_privileged_columns |
| 20260704071921 | guard_profile_privileged_columns_v2 |
| 20260704085602 | lock_trust_tables_to_service_role |
| 20260704103954 | institution_verticals |
| 20260704105030 | org_insights |
| 20260704110503 | org_recommendations |
| 20260704113027 | recommendation_lifecycle_enum |
| 20260704113038 | recommendation_lifecycle_data |
| 20260704114558 | recommendation_resolution |

The repository has 33 date-prefixed SQL files. Existing prefixes use only the
8-digit date, not the remote 14-digit migration versions. The approved
`20261214` file is the only repository file whose 8-digit version matches the
newly proposed version. Seven additional SQL files do not meet the CLI
`<timestamp>_name.sql` filename format and are skipped by the CLI:
`_verify_prefs.sql`, `_verify_push.sql`, `_verify_referrals_trades.sql`,
`credential_trade_listings.sql`, `push_subscriptions.sql`, `referral_system.sql`,
and `theme_and_notif_prefs.sql`.

The complete set of local date-prefixed files observed was:

| Local version prefix | Local migration file |
| --- | --- |
| 20260617 | `20260617_chat_tasks.sql` |
| 20260618 | `20260618_seed_founder_posts.sql` |
| 20260618 | `20260618_seed_founder_profiles.sql` |
| 20260618 | `20260618_seed_pages_and_competencies.sql` |
| 20260620 | `20260620_core_tables.sql` |
| 20260620 | `20260620_jobs_management_columns.sql` |
| 20260624 | `20260624_talent_ecosystem.sql` |
| 20260703 | `20260703_organizations_model.sql` |
| 20260703 | `20260703_verification_pipeline.sql` |
| 20260704 | `20260704_guard_profile_privileged.sql` |
| 20260704 | `20260704_institution_verticals.sql` |
| 20260704 | `20260704_lock_trust_tables.sql` |
| 20260704 | `20260704_rls_lockdown.sql` |
| 20260705 | `20260705_org_insights.sql` |
| 20260706 | `20260706_org_recommendations.sql` |
| 20260707 | `20260707_platform_settings_rls.sql` |
| 20260707 | `20260707_recommendation_lifecycle.sql` |
| 20260708 | `20260708_org_social.sql` |
| 20260708 | `20260708_recommendation_resolution.sql` |
| 20260709 | `20260709_org_subscriptions.sql` |
| 20260710 | `20260710_subscription_plans.sql` |
| 20260711 | `20260711_subscription_lifecycle.sql` |
| 20260712 | `20260712_roadmap.sql` |
| 20260901 | `20260901_remove_learning_mentorship_ai.sql` |
| 20260903 | `20260903_narrow_and_moderate.sql` |
| 20260905 | `20260905_admin_audit_log.sql` |
| 20260905 | `20260905_study_work_abroad.sql` |
| 20260915 | `20260915_public_stats_rpc.sql` |
| 20260916 | `20260916_study_work_real_backend.sql` |
| 20260917 | `20260917_remove_project_marketplace.sql` |
| 20260917 | `20260917_study_work_bucket_limits.sql` |
| 20261212 | `20261212_admin_invoices.sql` |
| 20261214 | `20261214_marketplace_phase4a.sql` |

Thus, the exact remote versions have **no exact local version-prefix matches**.
The six similar migration names documented below are only name similarities;
they are not version or content equivalence evidence.

Several local names resemble remote names (for example
`jobs_management_columns`, `verification_pipeline`, `institution_verticals`,
`org_insights`, `org_recommendations`, and `recommendation_resolution`), but
their version identifiers differ. Names alone do not establish that local SQL
is the same as the recorded remote statement. No existing history entry was
deleted, rewritten, or manually marked applied.

Observed dry-runs:

1. Using only the approved migration failed with `DbPushMissingLocalError`
   because the 24 remote versions were absent from that local directory.
2. Using the repository's Supabase configuration failed validation because its
   `[inbucket]` section is deprecated. The project config was not changed.
3. Using the fetched canonical remote history plus all repository migrations
   with `--include-all --dry-run` showed **33 migrations** would run, including
   unrelated platform migrations. This command was dry-run only; do not use
   `--include-all` for production.
4. A clean temporary deployment workspace containing the 24 canonical remote
   history files fetched from Supabase and the approved migration produced a
   dry-run selecting **only** `20261214_marketplace_phase4a.sql`. Fetching was
   limited to `/tmp`; production history and repository migration files were
   not modified.

### Proposed execution path, pending all safeguards and separate approval

1. The DBA supplies written evidence of a complete backup and a successful
   isolated restore, plus the restore point and limitations listed above.
2. The DBA provisions or uses an ephemeral, least-privilege migration principal
   capable of creating the approved objects in `public`, referencing
   `auth.users`, and granting the migration's declared access to the standard
   Supabase roles. Keep credentials outside source and logs; revoke the grant
   or credential after execution. The current read-only principal is
   insufficient.
3. Preserve the current repository migrations. Build an isolated deployment
   directory from the 24 exact remote-history files fetched from Supabase,
   plus the approved migration whose SHA and commit are checked again. Use a
   minimal temporary Supabase config with vault and seed processing disabled.
4. Run a fresh explicit-project dry-run and require the result to list exactly
   `20261214_marketplace_phase4a.sql` and no seeds or roles. If anything else is
   selected, stop.
5. After separate written execution authorization, use the same deployment
   workspace and authorized migration principal to apply the migration via
   the Supabase CLI. The CLI should record that new migration version as part
   of the normal migration apply operation. Do not use `--include-all`, run old
   local migration files, repair history, or run the rollback.
6. Verify the new tables, functions, grants, RLS, and migration version with
   read-only queries. Confirm no unrelated objects changed and keep customer
   writes, checkout, payments, and feature-flag state disabled.

This procedure preserves all existing remote history entries and avoids
executing the unrelated local migrations. It depends on the DBA accepting the
temporary isolated deployment-bundle procedure and supplying a DDL-capable
credential. It is a proposal only; no deployment bundle is an authorization
to execute.

## DBA evidence requested

- Backup ID/type, completed timestamp, status, scope, and retention.
- Latest available recovery point and expected RPO/RTO.
- Restore test target and timestamp, successful completion evidence, and
  confirmation that the test data remained in the approved environment.
- Any Storage object, custom-role password, extension, or external-service
  recovery steps not included in the database backup.
- Confirmation of the least-privilege migration principal's effective grants
  and approved execution operator.

No customer-facing Marketplace data processing, checkout, order creation,
payment provider, or Paystack RWF activation is included in this preparation.
