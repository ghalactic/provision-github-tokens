### Config issues

> \[!WARNING]
>
> 3 config issues were found.

|    | Requester                               | Reason                                                                                                                                                                  |
| :- | :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ❌  | [account-w/repo-w][gh/account-w/repo-w] | [Unresolved pattern][gh/account-w/repo-w/config]: Secret `SECRET_A`, account pattern `missing-account` didn't resolve to any account reachable by a provisioner         |
| ❌  | [account-w/repo-w][gh/account-w/repo-w] | [Unresolved pattern][gh/account-w/repo-w/config]: Secret `SECRET_A`, repo pattern `account-a/missing` didn't resolve to any repository reachable by a provisioner       |
| ❌  | [account-w/repo-w][gh/account-w/repo-w] | [Unresolved pattern][gh/account-w/repo-w/config]: Secret `SECRET_B`, repo pattern `account-a/other-missing` didn't resolve to any repository reachable by a provisioner |

### Provisioned 2 secrets

|    | Requester                               | Secret     | Targets                   |
| :- | :-------------------------------------- | :--------- | :------------------------ |
| ✅  | [account-w/repo-w][gh/account-w/repo-w] | `SECRET_A` | [account-a][gh/account-a] |
| ✅  | [account-w/repo-w][gh/account-w/repo-w] | `SECRET_B` | [account-a][gh/account-a] |

[gh/account-a]: https://github.example.com/account-a

[gh/account-w/repo-w]: https://github.example.com/account-w/repo-w

[gh/account-w/repo-w/config]: https://github.example.com/account-w/repo-w/blob/4444444444444444444444444444444444444444/.github/ghalactic/provision-github-tokens.yml
