### Config issues

> \[!WARNING]
>
> 1 config issue was found.

|    | Requester                               | Reason                                                                                                                                                            |
| :- | :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ❌  | [account-w/repo-w][gh/account-w/repo-w] | [Unresolved pattern][gh/account-w/repo-w/config]: Secret `SECRET_A`, repo pattern `account-a/missing` didn't resolve to any repository reachable by a provisioner |

### Provisioned 1 secret

|    | Requester                               | Secret     | Targets                   |
| :- | :-------------------------------------- | :--------- | :------------------------ |
| ✅  | [account-w/repo-w][gh/account-w/repo-w] | `SECRET_A` | [account-a][gh/account-a] |

[gh/account-a]: https://github.example.com/account-a

[gh/account-w/repo-w]: https://github.example.com/account-w/repo-w

[gh/account-w/repo-w/config]: https://github.example.com/account-w/repo-w/blob/4444444444444444444444444444444444444444/.github/ghalactic/provision-github-tokens.yml
