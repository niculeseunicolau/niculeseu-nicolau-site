import test from "node:test";
import assert from "node:assert/strict";
import { cleanupOperationalRetention } from "../worker/retention.js";

test("retention safely skips an older Worker version when its ledger migration is absent", async () => {
  let insertCalled = false;
  const env = {
    DB: {
      prepare(sql) {
        return {
          async first() {
            assert.match(sql, /sqlite_master/);
            assert.match(sql, /retention_runs/);
            return null;
          },
          bind() {
            insertCalled = true;
            return this;
          },
          async run() {
            insertCalled = true;
            return { meta: { changes: 1 } };
          }
        };
      }
    }
  };
  assert.deepEqual(await cleanupOperationalRetention(env), {
    skipped: "migration_required",
    retention_days: 30
  });
  assert.equal(insertCalled, false);
});
