---
status: accepted
---

# Filter installations by work requirement

Selection used to ask only whether an app was designated for the job and whether
its installation could reach the target. An installation without the required
permission was still picked, failed, and consumed a failover attempt. Permission
requirements were also hand-written per call site and had drifted from GitHub's
data.

Every distributable operation is a work unit with a work requirement: its
target, the repos it must reach, and the permissions it must hold. Selection
hard-filters by that requirement before ordering, so failover only covers
eligible installations. Requirements are generated from GitHub's published App
permission data for the pinned API version; the generator fails when a unit's
endpoints span permission families, forcing mixed operations to split. Each
designation has one finder taking a query that states the requirement.
Ineligible installations are logged with the permission they lack, and
`NO_ISSUER` and `NO_PROVISIONER` mean no eligible installation.

Filtering during or after a failed attempt was rejected because it still burns
retries and reports avoidable failures. Hand-written mappings were rejected
because they drift.
