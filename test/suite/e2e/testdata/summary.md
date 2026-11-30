### App installation issues

> \[!WARNING]
>
> One or more app installations are suspended or missing required permissions. Re-run with debug logging enabled for details.

### Config issues

> \[!WARNING]
>
> 1 requester config couldn't be parsed or validated.

|    | Requester                                                                                                                                         | Reason                                                                                                   |
| :- | :------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------- |
| ❌  | [ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config] | [Invalid configuration][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config/config] |

### Provisioned 2 of 5 secrets

|    | Requester                                                                                                           | Secret                           | Targets                                                                                                                                                                                        | Reason             |
| :- | :------------------------------------------------------------------------------------------------------------------ | :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------- |
| ❌  | [ghalactic/provision-github-tokens][gh/ghalactic/provision-github-tokens]                                           | `FIXTURES_GITHUB_TOKEN`          | [ghalactic/provision-github-tokens][gh/ghalactic/provision-github-tokens]                                                                                                                      | Token not allowed  |
| ❌  | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] | `PARTIALLY_AUTHORIZED_PROVISION` | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer], [ghalactic/provision-github-tokens][gh/ghalactic/provision-github-tokens] | Secret not allowed |
| ❌  | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] | `UNAUTHORIZED_PROVISION`         | [ghalactic/provision-github-tokens][gh/ghalactic/provision-github-tokens]                                                                                                                      | Secret not allowed |

|    | Requester                                                                                                           | Secret                | Targets                                                                                                             |
| :- | :------------------------------------------------------------------------------------------------------------------ | :-------------------- | :------------------------------------------------------------------------------------------------------------------ |
| ✅  | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] | `READ_METADATA_TOKEN` | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] |
| ✅  | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] | `READ_SECRETS_TOKEN`  | [ghalactic-fixtures/provision-github-tokens-ci-consumer][gh/ghalactic-fixtures/provision-github-tokens-ci-consumer] |

[gh/ghalactic-fixtures/provision-github-tokens-ci-consumer]: https://github.com/ghalactic-fixtures/provision-github-tokens-ci-consumer

[gh/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config]: https://github.com/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config

[gh/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config/config]: https://github.com/ghalactic-fixtures/provision-github-tokens-ci-consumer-invalid-config/blob/6e3005c8f058e7451909edc2a999b78439d75130/.github/ghalactic/provision-github-tokens.yml

[gh/ghalactic/provision-github-tokens]: https://github.com/ghalactic/provision-github-tokens
