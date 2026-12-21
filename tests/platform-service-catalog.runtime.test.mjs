import test from "node:test";
import assert from "node:assert/strict";
import { listPlatformServiceCatalog } from "../worker/platform-service-catalog.js";

function mockDb(results) {
  let captured = null;
  return {
    get captured() { return captured; },
    prepare(sql) {
      captured = { sql, bindings: [] };
      return {
        bind(...values) {
          captured.bindings = values;
          return { all: async () => ({ results }) };
        },
        all: async () => ({ results })
      };
    }
  };
}

test("catalog returns D1 records with safely parsed task tags", async () => {
  const DB = mockDb([{
    id: "db-d1",
    kind: "database",
    name: "Cloudflare D1",
    task_tags_json: '["SQL","CRM",4]',
    operational_state: "active"
  }]);
  const result = await listPlatformServiceCatalog({ DB });
  assert.equal(result.source, "d1_curated_catalog");
  assert.equal(result.total, 1);
  assert.deepEqual(result.items[0].task_tags, ["SQL", "CRM"]);
  assert.match(DB.captured.sql, /ORDER BY sort_order ASC/);
});

test("catalog filters by kind and binds search text instead of interpolating it", async () => {
  const DB = mockDb([]);
  const params = new URLSearchParams({ kind: "tool", q: "x' OR 1=1 --" });
  const result = await listPlatformServiceCatalog({ DB }, params);
  assert.equal(result.total, 0);
  assert.match(DB.captured.sql, /kind = \?/);
  assert.match(DB.captured.sql, /LOWER\(name\) LIKE \?/);
  assert.deepEqual(DB.captured.bindings, [
    "tool",
    "%x' or 1=1 --%",
    "%x' or 1=1 --%",
    "%x' or 1=1 --%",
    "%x' or 1=1 --%"
  ]);
  assert.equal(DB.captured.sql.includes("x' OR 1=1 --"), false);
});

test("catalog rejects unsupported kind filters", async () => {
  await assert.rejects(
    () => listPlatformServiceCatalog({ DB: mockDb([]) }, new URLSearchParams({ kind: "credential" })),
    /PLATFORM_CATALOG_KIND_INVALID/
  );
});

test("catalog reports a missing D1 binding instead of returning fake results", async () => {
  await assert.rejects(
    () => listPlatformServiceCatalog({}, new URLSearchParams()),
    /PLATFORM_CATALOG_DATABASE_UNAVAILABLE/
  );
});
