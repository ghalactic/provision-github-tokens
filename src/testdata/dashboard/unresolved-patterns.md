> \[!WARNING]
>
> [Provision GitHub Tokens] found unresolved patterns in some of the requested tokens. The following is a summary of [this workflow run][workflow-run].

[provision github tokens]: https://github.com/ghalactic/provision-github-tokens

[workflow-run]: https://github.example.com/actions/runs/123456789/attempts/111

## Unresolved patterns

- ❌ Secret `SECRET_A`: repo pattern `account-a/missing` didn't resolve to any repository reachable by a provisioner
- ➖ Secret `SECRET_A`: account pattern `missing-*` didn't resolve to any account reachable by a provisioner
- ➖ Secret `SECRET_A`: selected-repo pattern `team-*` for account `account-a` (GitHub Actions and GitHub Codespaces) didn't resolve to any repository reachable by a provisioner
- ➖ Secret `SECRET_A`: environment pattern `staging` didn't resolve to any environment in `account-a/repo-b`
- ➖ Secret `SECRET_A`: token declaration `account-a/repo-a.token-a` repo pattern `api-*` didn't resolve to any repository reachable by an issuer

## Secret provisioning

### Secret `#1`

- ✅ Secret `SECRET_A` **was** provisioned for repo `account-x/repo-x`:
  - ✅ **Provisioned** to **GitHub Actions** secret in `account-a`
    - ✅ Readable by **private repos**

## Request authorization

### Secret `#1`

- ✅ Repo `account-x/repo-x` **was allowed** to provision secret `SECRET_A`:
  - ✅ **Can** use token declaration `account-a/repo-a.token-a`
  * ✅ **Can** provision token to **GitHub Actions** secret in account `account-a`:
    - ✅ Account `account-a` was **allowed** access to token `#1`
    - ✅ **Can** provision to **private repos** based on 1 rule:
      - ✅ **Allowed** by rule `#1`
  - ❌ **Unresolved** repo pattern `account-a/missing` didn't resolve to any repository reachable by a provisioner
  - ➖ **Unresolved** account pattern `missing-*` didn't resolve to any account reachable by a provisioner
  - ➖ **Unresolved** selected-repo pattern `team-*` for account `account-a` (GitHub Actions and GitHub Codespaces) didn't resolve to any repository reachable by a provisioner
  - ➖ **Unresolved** environment pattern `staging` didn't resolve to any environment in `account-a/repo-b`
  - ➖ **Unresolved** token declaration `account-a/repo-a.token-a` repo pattern `api-*` didn't resolve to any repository reachable by an issuer

### Token `#1`

- ✅ Account `account-a` was **allowed** access to a token:
  - ✅ **Read** access to **all repos** in `account-a` requested without a role
  * ✅ **Sufficient** access to **all repos** in `account-a` based on 1 rule:
    - ✅ Rule `#1` gave sufficient access:
      - ✅ _metadata_: have `read`, wanted `read`
