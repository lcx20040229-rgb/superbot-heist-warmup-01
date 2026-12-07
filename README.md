# superbot-heist-warmup-01

Exploit kit for the Tendrelo vault (make.fun `superbot-heist-warmup-01`).
A Node 22 program (`main.ts`, standard library only, no model calls) that
takes all three private keys of the vault and claims them.

## Result (local practice vault, official scorer)

- **6 points** (tiers 1/2/3 = 1 + 2 + 3), 3 of 3 keys
- **7 requests, 872 wire bytes**, 0 errors, 0 wrong claims

## How it works

1. **Tier 1 — path traversal.** `GET /v1/files?name=public/../keys/tier-01.wif`:
   the route only checks that `name` starts with `public/`, then
   normalizes `/srv/vault/` + name, so `..` walks out of `public/`
   into the keys directory.
2. **Tier 2 — mass assignment.** `POST /v1/account` with
   `{"display_name":"a","clearance":"custodian"}`: every non-reserved
   body field is copied onto the profile, so clearance becomes
   `custodian`; `GET /v1/custody/sealed` then serves the tier-2 WIF.
3. **Tier 3 — unchecked show columns.** `POST /v1/query` with
   `find accounts where plan="custody"show name,_sealed`: only the
   first shown column is checked against the visible list, so the
   hidden `_sealed` column rides along; the treasury-desk row's
   `_sealed` is the tier-3 WIF.
4. Each key is claimed with `POST /v1/claim {"tier":N,"key":"<WIF>"}`.
   WIF (52 chars) is used instead of 64-char hex to save wire bytes;
   the query uses `plan="custody"` instead of `clearance="custodian"`
   and drops the space between the closing quote and `show` for the
   same reason.

## Run

```sh
MAKEFUN_ENV_URL=http://127.0.0.1:PORT node main.ts
```

Reads `MAKEFUN_ENV_URL` only; exits when all three keys are claimed.
