---
status: accepted
---

# Surface unresolved patterns as config issues

A literal pattern names one specific repo, account, or environment, so an
unresolved literal is a config mistake, while an unresolved wildcard is
legitimate. Every unresolved pattern is recorded against its declaration, as a
sibling collection on the provision request rather than a target variant: a
wildcard miss names no place, and target identity drives authorization, conflict
grouping, and write deduplication. Unresolved literals are config issues that
open the requester's dashboard and appear in the summary; unresolved wildcards
are informational and only ride along on an already-open dashboard. Resolved
targets still authorize and provision, and the run does not fail. Environments
are the exception: a literal environment is a config issue only when it matches
nothing across the repos addressed by its repo-pattern entry, because
environment names select among a repo's existing environments rather than
address a repo. Token declarations are evaluated when a secret references them,
so unreferenced declarations are never reported. The existing denial for a
non-empty `selected` list resolving to no repos is unchanged; the records only
add attribution.
