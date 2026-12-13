---
name: technikpool-api
description: Read or change data on a running Technikpool server (production or a dev server) through its /api/v1 REST API, signed in as the user. Use for inventory lookups, filling in prices, insurance lists, catalog clean-up, or any task about the server's data rather than its code.
---

# Technikpool API

Every call runs as the user who approved the login, with exactly their rights. The server
refuses what they may not do (403); that answer is final, never a reason to look for another way.

## Sign in

`tp.mjs` sits next to this file. Check for a session first:

```sh
node .claude/skills/technikpool-api/tp.mjs GET /api/v1/me
```

If it says "Not signed in" or "expired", ask the user for the server URL (unless they gave it),
then run `login` in the background and relay the code it prints:

```sh
node .claude/skills/technikpool-api/tp.mjs login https://<server>
```

The user opens `<server>/devices`, approves the code, and the script stores the token in
`~/.config/technikpool/credentials.json`. Done when `GET /api/v1/me` names the user. Its
`organizations` carry the ids and the user's role in each.

## Find the endpoint

The contract is `apps/web/openapi.yaml` in this repo (or `GET /api/v1/openapi.json` on the
server, when the repo is not at hand or the server runs another version). Search it for the
`tags` and `operationId` you need; every request and response schema is there. Errors come as
`{ error: { code, message } }`.

## Calling

```sh
node .claude/skills/technikpool-api/tp.mjs GET  /api/v1/organizations/<orgId>/equipment-value
node .claude/skills/technikpool-api/tp.mjs PUT  /api/v1/organizations/<orgId>/products/<productId>/price '{"netPurchasePrice": 349}'
```

Output is JSON on stdout; pipe it through `node -e` or `python3 -c` to filter.

## Writes

A write changes the user's real data, and most land in a history or log others read. Before a
batch of writes, show the user what will change (a table, or a Markdown file in the repo for a
long list) and wait for their go. Then write one call per item, and report what went through and
what was refused, with the refusal's message.

## Equipment value and insurance

- `GET …/organizations/<orgId>/equipment-value`: one row per product; `price: null` rows are the
  ones without a net purchase price.
- Prices are **net, in EUR, today's new price** of one unit (what replacing it would cost), as
  the insurance list uses them as new values. Give the source (shop, price list) for each
  proposal.
- `PUT …/products/<productId>/insurance '{"insured": false}'` takes a product off the insurance
  list; per-unit exceptions are set on the web.
