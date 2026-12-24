# Phase 4A Rwanda data protection and processor review

**Review status: controls and data flows assessed; production compliance is not
cleared.** This is a technical evidence review, not legal advice or a substitute
for the controller's counsel and NCSA/DPO approvals.

## Observed deployment and data flows

- The Supabase account's project list was checked read-only through the CLI on
  2026-12-14. It contains project `beoneofus`, matching the deployment URL's
  project ref; its database is `eu-central-1` (Frankfurt, Germany), PostgreSQL
  17.6.1.104. The project is not linked in the local CLI configuration. The
  app's [Vercel configuration](../../vercel.json) pins functions to
  `fra1`, also Frankfurt, Germany.
- Marketplace cart and wishlist records contain account identifiers or guest
  token hashes. Checkout quote requests can contain Rwanda delivery address
  fields. These are personal data or can identify a person when combined with
  account/session data. The remote routes remain disabled until both
  `MARKETPLACE_SCHEMA_READY=true` and
  `MARKETPLACE_DATA_PROCESSING_APPROVED=true`, as well as the Marketplace
  feature flag.
- Supabase documents that primary Postgres/Auth/Storage stay in the selected
  region, but some account/support/telemetry processing and Storage CDN delivery
  may occur outside it. Its current published region list does not offer a
  Rwanda region. Vercel documents globally distributed CDN points of presence;
  the code configuration does not itself establish Rwanda-only request,
  logging, cache, failover, or support handling.
- The current database-region and function-region arrangement therefore
  involves processing/storage outside Rwanda. It must not receive real
  Marketplace personal, delivery, or payment data until the authorization and
  contractual requirements below have been evidenced.

## Rwanda requirements relevant to this design

The DPP Law requires controller/processor registration. Articles 48–49 govern
transfer of personal data outside Rwanda and require a permitted basis and a
written contract; Article 50 says outside-Rwanda storage requires a valid
registration certificate authorizing that storage. The DPO's public guidance
states that registration and outside-storage/transfer authorizations are
handled through the NCSA supervisory authority. A user-consent checkbox alone
does not establish the Article 50 storage certificate.

## Processor review

- **Supabase:** the actual project is in Germany. Its public region and
  residency documentation describes non-region support/telemetry processing
  and global Storage CDN behavior. Obtain the signed DPA, current subprocessor
  list, exact data-flow and retention schedule, and NCSA registration/storage
  and transfer authorization evidence before enabling personal data flows.
- **Vercel:** configured execution region is Frankfurt; its global delivery
  network is distributed. Obtain the applicable signed DPA, subprocessor and
  log/cache/failover region details, retention controls, and the required NCSA
  authorization evidence. Function-region configuration is not proof that all
  processing is region-bound.
- **Flutterwave:** its Rwanda privacy notice identifies Flutterwave Rwanda
  Limited and explicitly says affiliates/service providers may process or
  transfer data internationally. The public notice does not establish the
  exact merchant-specific data locations, subprocessors, retention, or signed
  DPA/transfer arrangements. Obtain the Rwanda merchant agreement and DPA,
  processing-role allocation, data-location/subprocessor schedule, retention
  and deletion terms, and NCSA evidence before selection or sandbox data use.
- **UrubutoPay / BK TechHouse / Bank of Kigali:** public material describes
  payment operations and terms, while BK TechHouse's privacy notice allows
  transfer/storage in other jurisdictions with safeguards but does not identify
  all locations or establish the specific Marketplace merchant processing
  terms. Obtain the executed merchant agreement, DPA, role allocation,
  subprocessor/location list, retention/deletion terms, and NCSA evidence.
  Public marketing claims or a privacy notice alone do not establish the
  Marketplace's legal basis, data location, fees, settlement obligations, or
  processor approval.

No provider is selected or enabled. No sandbox or production payment/customer
data was sent to any processor in this validation.

## Evidence needed to clear the gate

1. BeOneOfUs controller registration certificate and current DPO/contact
   designation; confirm whether any processor registration is applicable to
   the organization's exact role.
2. NCSA-issued certificate/authorization covering outside-Rwanda storage and
   each transfer destination/purpose, or an approved in-Rwanda hosting and
   processing design. Record the legal basis, safeguards, and approved
   destination countries in the processing inventory.
3. Signed processor DPAs and current subprocessors/data-flow maps for Supabase,
   Vercel, email/notification, support/observability, and the eventual payment
   and delivery providers. Determine whether each party is a processor or an
   independent/joint controller.
4. Approved privacy notice, purpose/retention schedule, data-subject request and
   breach processes, deletion/anonymization workflow, security controls, and
   transfer disclosures before enabling the data-processing environment gate.
5. Written commercial and compliance approval for a payment provider, including
   data roles/locations and all merchant-specific fees, settlement, refund,
   dispute, and retention terms.

## Public sources reviewed

- [Rwanda DPP Law: registration of controllers/processors](https://dpo.gov.rw/dpp-law/registration-of-a-data-controller-and-a-data-processor)
- [Rwanda DPP Law: transfer, storage and retention (Articles 48–52)](https://dpo.gov.rw/dpp-law/sharing-transferstorage-and-retention-of-personal-data)
- [DPO registration and outside-storage/transfer authorization guidance](https://dpo.gov.rw/fr/faqs/organizations/regulator-and-registration)
- [Supabase regions](https://supabase.com/regions)
- [Supabase Data Residency and Transfers FAQ](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)
- [Vercel regions and global network](https://vercel.com/docs/regions)
- [Flutterwave Rwanda Privacy Notice](https://www.flutterwave.com/rw/privacy-notice)
- [Urubuto/BK TechHouse Privacy Notice](https://www.urubuto.rw/p%26c.html)
- [UrubutoPay merchant site](https://urubutopay.rw/)
