---
status: accepted
---

# Match rules on repository custom properties

Permission and provision rules can match organization-defined repository custom
properties where the config names a concrete repo: selected-repo criteria and
repo provision targets. Every named property must match (AND), any listed value
satisfies it (OR), multi-select properties match on a non-empty intersection,
values are exact strings, and names and values compare case-insensitively. Unset
or unknown properties are non-matches, so incomplete metadata fails closed and
configs can span organizations. Matching unset values is deliberately out of
scope: the listing omits them, so an unset property is indistinguishable from an
unknown name, and such a criterion would fail open. An explicit operator can add
it additively. Unlike `visibility`, there is no default: omitting
`customProperties` places no restriction, while an empty map is invalid.
Criteria are a match gate only, and are rejected on all-repos and no-repos
criteria.
