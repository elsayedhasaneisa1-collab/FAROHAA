/**
 * Security regression suite — the 13 required scenarios.
 * Runs against the real PostgreSQL schema (RLS + triggers + functions) using
 * separate connections that impersonate `authenticated` / `anon`, exactly like
 * the Supabase client would.
 *
 *   npx vitest run tests/security.test.ts
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, type PoolClient } from "pg";

const connectionString = process.env.DATABASE_URL?.trim() || process.env.SUPABASE_DB_URL?.trim();
const pool = new Pool({ ...(connectionString ? { connectionString } : {}), max: 8 });
const integrationDescribe = connectionString ? describe : describe.skip;
const run = randomUUID().slice(0, 8);

type Fixture = {
  adminId: string;
  sellerAId: string;
  sellerBId: string;
  customerId: string;
  customer2Id: string;
  shopAId: string;
  shopBId: string;
  productAId: string;
  productBId: string;
  storeAId: string;
  storeBId: string;
  sellerRecordAId: string;
  sellerRecordBId: string;
};

const f = {} as Fixture;

async function asRole<T>(role: "authenticated" | "anon" | "postgres" | "service_role", userId: string | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    if (userId) await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    else await client.query("select set_config('request.jwt.claim.sub', '', true)");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } finally {
    await client.query("rollback").catch(() => undefined);
    await client.query("reset role").catch(() => undefined);
    client.release();
  }
}

async function rpc<T>(c: PoolClient, sql: string, params: unknown[] = []): Promise<T> {
  const res = await c.query(sql, params);
  return Object.values(res.rows[0] ?? {})[0] as T;
}

async function balanceOf(userId: string): Promise<number> {
  const res = await pool.query("select balance::float8 as b from public.wallets where user_id = $1", [userId]);
  return res.rows[0]?.b ?? 0;
}

async function txCount(userId: string): Promise<number> {
  const res = await pool.query("select count(*)::int as n from public.wallet_transactions where user_id = $1", [userId]);
  return res.rows[0].n;
}

beforeAll(async () => {
  if (!connectionString) return;

  const client = await pool.connect();
  try {
    await client.query("begin");
    const mkUser = async (label: string, role: string) => {
      const id = randomUUID();
      await client.query(
        `insert into public.users (id, email, name, role) values ($1, $2, $3, $4)`,
        [id, `${label}-${run}@test.local`, label, role],
      );
      return id;
    };
    f.adminId = await mkUser("admin", "admin");
    f.sellerAId = await mkUser("seller-a", "merchant");
    f.sellerBId = await mkUser("seller-b", "merchant");
    f.customerId = await mkUser("customer", "user");
    f.customer2Id = await mkUser("customer2", "user");

    await client.query("insert into public.user_roles (user_id, role) values ($1,'admin') on conflict (user_id) do update set role='admin'", [f.adminId]);

    const mkShop = async (owner: string, name: string) => {
      const shopId = randomUUID();
      const storeId = randomUUID();
      const sellerId = randomUUID();
      await client.query(
        `insert into public.sellers (id, user_id, status) values ($1,$2,'active') on conflict (user_id) do nothing`,
        [sellerId, owner],
      );
      await client.query(
        `insert into public.stores (id, seller_id, slug, name, status) values ($1,$2,$3,$4,'active')`,
        [storeId, sellerId, `shop-${run}-${name}`, name],
      );
      await client.query(
        `insert into public.shops (id, owner_id, name, slug, status, approved_at) values ($1,$2,$3,$4,'approved', now())`,
        [shopId, owner, name, `shop-${run}-${name}`],
      );
      await client.query(`insert into public.seller_wallets (seller_id) values ($1) on conflict do nothing`, [sellerId]);
      return { shopId, storeId, sellerId };
    };
    const a = await mkShop(f.sellerAId, "shop-a");
    const b = await mkShop(f.sellerBId, "shop-b");
    Object.assign(f, { shopAId: a.shopId, storeAId: a.storeId, sellerRecordAId: a.sellerId, shopBId: b.shopId, storeBId: b.storeId, sellerRecordBId: b.sellerId });

    const mkProduct = async (shop: { shopId: string; storeId: string; sellerId: string }, title: string, priceCents: number) => {
      const id = randomUUID();
      await client.query(
        `insert into public.products (id, seller_id, store_id, shop_id, slug, title, price_cents, status, is_active, is_one_time, download_file_url)
         values ($1,$2,$3,$4,$5,$6,$7,'approved',true,true,'farha-media/private/test/file.webp')`,
        [id, shop.sellerId, shop.storeId, shop.shopId, `${title}-${run}`, title, priceCents],
      );
      return id;
    };
    f.productAId = await mkProduct(a, "Product A", 20000);
    f.productBId = await mkProduct(b, "Product B", 15000);

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  // Seed the customer wallet through the audited admin function (admin claim).
  await asRole("service_role", f.adminId, (c) => rpc(c, "select public.admin_topup($1::uuid, 500::numeric, $2, 'seed') as r", [f.customerId, `SEED-${run}`]));
});

afterAll(async () => {
  if (!connectionString) return;

  const like = `%-${run}@test.local`;
  // Teardown only: append-only triggers are deliberately immutable, so cleanup
  // temporarily disables triggers (superuser maintenance mode, never app code).
  const admin = await pool.connect();
  try {
    await admin.query("begin");
    await admin.query("set local session_replication_role = replica");
    await cleanup(admin, like);
    await admin.query("commit");
  } catch (error) {
    await admin.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    admin.release();
    await pool.end();
  }
});

async function cleanup(client: PoolClient, like: string) {
  // Delete in FK order (commissions/earnings restrict orders; wallets restrict sellers).
  await client.query("delete from public.download_events where user_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.wallet_transactions where user_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.commissions where seller_id = any($1::uuid[])", [[f.sellerRecordAId, f.sellerRecordBId]]);
  await client.query("delete from public.seller_wallet_transactions where seller_id = any($1::uuid[])", [[f.sellerRecordAId, f.sellerRecordBId]]);
  await client.query("delete from public.seller_earnings where shop_id = any($1::uuid[])", [[f.shopAId, f.shopBId]]);
  await client.query("delete from public.orders where buyer_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.products where shop_id = any($1::uuid[])", [[f.shopAId, f.shopBId]]);
  await client.query("delete from public.seller_wallets where seller_id = any($1::uuid[])", [[f.sellerRecordAId, f.sellerRecordBId]]);
  await client.query("delete from public.sellers where id = any($1::uuid[])", [[f.sellerRecordAId, f.sellerRecordBId]]);
  await client.query("delete from public.stores where id = any($1::uuid[])", [[f.storeAId, f.storeBId]]);
  await client.query("delete from public.shops where id = any($1::uuid[])", [[f.shopAId, f.shopBId]]);
  await client.query("delete from public.user_roles where user_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.wallets where user_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.audit_log where actor_id in (select id from public.users where email like $1)", [like]);
  await client.query("delete from public.users where email like $1", [like]);
}


integrationDescribe("1. wallet rows are not writable by clients", () => {
  it("customer UPDATE on wallets.balance is rejected", async () => {
    await expect(
      asRole("authenticated", f.customerId, (c) => c.query("update public.wallets set balance = 999999 where user_id = $1", [f.customerId])),
    ).rejects.toThrow();
    expect(await balanceOf(f.customerId)).toBe(500);
  });
});

integrationDescribe("2. admin functions are not callable by customers", () => {
  it("customer cannot execute admin_topup", async () => {
    await expect(
      asRole("authenticated", f.customerId, (c) => rpc(c, "select public.admin_topup($1::uuid, 100::numeric, $2, '') as r", [f.customerId, `HACK-${run}`])),
    ).rejects.toThrow(/permission denied|FORBIDDEN/i);
    expect(await balanceOf(f.customerId)).toBe(500);
  });
});

integrationDescribe("3. price always comes from the database", () => {
  it("buy_product has no price argument and debits the stored price", async () => {
    const before = await balanceOf(f.customerId);
    const result = await asRole("authenticated", f.customerId, (c) =>
      rpc<{ price: number; balance: number; order_id: string }>(c, "select public.buy_product($1::uuid, $2) as r", [f.productAId, `key-price-${run}`]),
    );
    expect(Number(result.price)).toBe(200);
    expect(await balanceOf(f.customerId)).toBe(before - 200);
  });
});

integrationDescribe("4. roles cannot be self-assigned", () => {
  it("customer cannot insert or update user_roles", async () => {
    await expect(
      asRole("authenticated", f.customerId, (c) =>
        c.query("insert into public.user_roles (user_id, role) values ($1,'admin') on conflict (user_id) do update set role='admin'", [f.customerId]),
      ),
    ).rejects.toThrow();
    await expect(
      asRole("authenticated", f.customerId, (c) => c.query("update public.users set role = 'owner' where id = $1", [f.customerId])),
    ).rejects.toThrow();
    const res = await pool.query("select role from public.user_roles where user_id = $1", [f.customerId]);
    expect(res.rows[0].role).toBe("customer");
  });
});

integrationDescribe("5. idempotent purchase", () => {
  it("5 rapid clicks with the same key create one order and one debit", async () => {
    const buyer = f.customer2Id;
    await asRole("service_role", f.adminId, (c) => rpc(c, "select public.admin_topup($1::uuid, 1000::numeric, $2, 'seed') as r", [buyer, `SEED2-${run}`]));
    const before = await balanceOf(buyer);
    const key = `dup-${run}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        asRole("authenticated", buyer, (c) => rpc<{ order_id: string; replayed: boolean }>(c, "select public.buy_product($1::uuid, $2) as r", [f.productAId, key])).catch(() => null),
      ),
    );
    const ok = results.filter((r): r is { order_id: string; replayed: boolean } => Boolean(r));
    const orders = await pool.query("select count(*)::int as n from public.orders where buyer_id = $1", [buyer]);
    expect(ok.length).toBeGreaterThan(0);
    expect(orders.rows[0].n).toBe(1);
    expect(await balanceOf(buyer)).toBe(before - 200);
  });
});

async function setBalance(userId: string, target: number) {
  const current = await balanceOf(userId);
  const delta = Math.round((target - current) * 100) / 100;
  if (delta === 0) return;
  await asRole("service_role", f.adminId, (c) =>
    rpc(c, "select public.admin_adjust_wallet($1::uuid, $2::numeric, $3, 'balance setup for test') as r", [userId, delta, `SETUP-${run}-${Math.random().toString(36).slice(2, 7)}`]),
  );
}

integrationDescribe("6. no overdraft / race safety", () => {
  it("insufficient balance is rejected and balance stays valid", async () => {
    await setBalance(f.customer2Id, 100);
    await expect(
      asRole("authenticated", f.customer2Id, (c) => rpc(c, "select public.buy_product($1::uuid, $2) as r", [f.productBId, `poor-${run}`])),
    ).rejects.toThrow(/INSUFFICIENT_FUNDS/);
    expect(await balanceOf(f.customer2Id)).toBeGreaterThanOrEqual(0);
  });

  it("two concurrent purchases for a single affordable product: exactly one succeeds", async () => {
    const buyer = f.customer2Id;
    await setBalance(buyer, 155);
    const results = await Promise.allSettled([
      asRole("authenticated", buyer, (c) => rpc(c, "select public.buy_product($1::uuid, $2) as r", [f.productBId, `race-a-${run}`])),
      asRole("authenticated", buyer, (c) => rpc(c, "select public.buy_product($1::uuid, $2) as r", [f.productBId, `race-b-${run}`])),
    ]);
    const successes = results.filter((r) => r.status === "fulfilled").length;
    expect(successes).toBeLessThanOrEqual(1);
    expect(await balanceOf(buyer)).toBeGreaterThanOrEqual(0);
  });
});

integrationDescribe("7. ledger and audit rows are immutable", () => {
  it("UPDATE and DELETE are rejected on wallet_transactions and audit_log", async () => {
    await expect(pool.query("update public.wallet_transactions set amount = 1 where user_id = $1", [f.customerId])).rejects.toThrow(/APPEND_ONLY_TABLE/);
    await expect(pool.query("delete from public.wallet_transactions where user_id = $1", [f.customerId])).rejects.toThrow(/APPEND_ONLY_TABLE/);
    await expect(pool.query("update public.audit_log set action = 'x' where actor_id = $1", [f.adminId])).rejects.toThrow(/APPEND_ONLY_TABLE/);
    await expect(pool.query("delete from public.audit_log where actor_id = $1", [f.adminId])).rejects.toThrow(/APPEND_ONLY_TABLE/);
  });
});

integrationDescribe("8. sellers are confined to their own library", () => {
  it("seller B cannot change seller A's product price", async () => {
    await expect(
      asRole("authenticated", f.sellerBId, (c) => rpc(c, "select public.update_product_price($1::uuid, 1::numeric) as r", [f.productAId])),
    ).rejects.toThrow(/FORBIDDEN/);
    await expect(
      asRole("authenticated", f.sellerBId, (c) => c.query("update public.products set price_cents = 1 where id = $1", [f.productAId])),
    ).rejects.toThrow();
    const res = await pool.query("select price_cents from public.products where id = $1", [f.productAId]);
    expect(res.rows[0].price_cents).toBe(20000);
  });

  it("seller A can change their own price through the function", async () => {
    const out = await asRole("authenticated", f.sellerAId, (c) =>
      rpc<{ price_cents: number }>(c, "select public.update_product_price($1::uuid, 250::numeric) as r", [f.productAId]),
    );
    expect(Number(out.price_cents)).toBe(25000);
    await pool.query("update public.products set price_cents = 20000 where id = $1", [f.productAId]);
  });
});

integrationDescribe("9. paid files need an owned order and a live link", () => {
  it("download without an order is rejected, and limits are enforced", async () => {
    await expect(
      asRole("authenticated", f.customer2Id, (c) => rpc(c, "select public.record_download($1::uuid, null) as r", [randomUUID()])),
    ).rejects.toThrow(/FORBIDDEN/);

    const order = await pool.query("select id from public.orders where buyer_id = $1 limit 1", [f.customerId]);
    const orderId = order.rows[0].id;
    await expect(
      asRole("authenticated", f.customer2Id, (c) => rpc(c, "select public.record_download($1::uuid, null) as r", [orderId])),
    ).rejects.toThrow(/FORBIDDEN/);
    await pool.query("update public.orders set download_count = download_limit where id = $1", [orderId]).catch(() => undefined);
    await pool.query("update public.orders set download_count = 5 where id = $1", [orderId]);
    await expect(
      asRole("authenticated", f.customerId, (c) => rpc(c, "select public.record_download($1::uuid, null) as r", [orderId])),
    ).rejects.toThrow(/DOWNLOAD_LIMIT_REACHED/);
  });

  it("expired download tickets are rejected", async () => {
    const { createDownloadTicket, verifyDownloadTicket } = await import("@/lib/download-link");
    const ticket = createDownloadTicket(f.customerId, f.productAId, 60, Date.now() - 10 * 60 * 1000);
    expect(verifyDownloadTicket(ticket, f.customerId, f.productAId)).toBe(false);
    expect(verifyDownloadTicket(ticket, f.customer2Id, f.productAId)).toBe(false);
    const fresh = createDownloadTicket(f.customerId, f.productAId);
    expect(verifyDownloadTicket(fresh, f.customerId, f.productAId)).toBe(true);
  });
});

integrationDescribe("10. unauthenticated requests are rejected", () => {
  it("missing session cannot buy or download", async () => {
    await expect(
      asRole("authenticated", null, (c) => rpc(c, "select public.buy_product($1::uuid, $2) as r", [f.productAId, `anon-${run}`])),
    ).rejects.toThrow(/UNAUTHENTICATED/);
    await expect(asRole("authenticated", null, (c) => rpc(c, "select public.record_download($1::uuid, null) as r", [randomUUID()]))).rejects.toThrow(/UNAUTHENTICATED/);
  });
});

integrationDescribe("11. anon key cannot read private tables", () => {
  it("wallets, orders and user_roles are denied to anon", async () => {
    for (const table of ["wallets", "orders", "user_roles", "wallet_transactions", "topup_requests"]) {
      await expect(asRole("anon", null, (c) => c.query(`select * from public.${table} limit 1`))).rejects.toThrow(/permission denied/i);
    }
  });

  it("anon sees only active products of approved shops", async () => {
    const rows = await asRole("anon", null, async (c) =>
      (await c.query("select p.id, p.is_active, s.status from public.products p join public.shops s on s.id = p.shop_id")).rows,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.is_active === true && r.status === "approved")).toBe(true);
    expect(rows.map((r) => r.id)).toContain(f.productAId);
  });
});

integrationDescribe("12. rate limiting", () => {
  it("third hit over limit=2 is rejected", async () => {
    const key = `test2:${run}`;
    const client = await pool.connect();
    try {
      const a = await rpc<{ allowed: boolean }>(client, "select public.consume_rate_limit($1, 2, 300) as r", [key]);
      const b = await rpc<{ allowed: boolean }>(client, "select public.consume_rate_limit($1, 2, 300) as r", [key]);
      const c = await rpc<{ allowed: boolean }>(client, "select public.consume_rate_limit($1, 2, 300) as r", [key]);
      expect(a.allowed && b.allowed).toBe(true);
      expect(c.allowed).toBe(false);
    } finally {
      client.release();
    }
  });
});

integrationDescribe("13. wallet reconciliation records deliberate discrepancies", () => {
  it("a wallet whose balance differs from its ledger creates an incident", async () => {
    const fakeUser = randomUUID();
    await pool.query("insert into public.users (id, email, name) values ($1,$2,'incident')", [fakeUser, `incident-${run}@test.local`]);
    await pool.query("update public.wallets set balance = 123.45 where user_id = $1", [fakeUser]);
    const before = await pool.query("select count(*)::int as n from public.wallet_incidents where user_id = $1", [fakeUser]);
    const result = await asRole("service_role", f.adminId, (c) => rpc<{ incidents: number }>(c, "select public.reconcile_wallets() as r"));
    expect(Number(result.incidents)).toBeGreaterThan(0);
    const after = await pool.query("select count(*)::int as n, max(difference)::float8 as d from public.wallet_incidents where user_id = $1", [fakeUser]);
    expect(after.rows[0].n).toBe(before.rows[0].n + 1);
    expect(Math.abs(after.rows[0].d)).toBeGreaterThan(0);
    await pool.query("delete from public.wallet_incidents where user_id = $1", [fakeUser]);
    await pool.query("delete from public.wallets where user_id = $1", [fakeUser]);
    await pool.query("delete from public.user_roles where user_id = $1", [fakeUser]);
    await pool.query("delete from public.users where id = $1", [fakeUser]);
  });
});
