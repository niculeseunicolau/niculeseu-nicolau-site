import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0020_social_hub_dispatch.sql"
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
SOCIAL_DISPATCH = (ROOT / "worker" / "social-dispatch.js").read_text(encoding="utf-8")


class Phase15SocialHubTests(unittest.TestCase):
    def database(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE editorial_packages(
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        CREATE TABLE role_permissions(
          role TEXT NOT NULL,
          permission_key TEXT NOT NULL,
          enabled INTEGER NOT NULL,
          PRIMARY KEY(role,permission_key)
        );
        CREATE TABLE d1_migrations(
          migration_id TEXT PRIMARY KEY,
          checksum TEXT,
          description TEXT NOT NULL
        );
        INSERT INTO editorial_packages(id,title,status) VALUES('pkg-1','Approved package','approved');
        """)
        return db

    def test_migration_creates_provider_outbox_and_per_channel_ledger(self):
        db = self.database()
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        providers = dict(db.execute("SELECT provider_key,status FROM social_hub_providers"))
        self.assertEqual(providers["metricool"], "manual_handoff_only")
        self.assertEqual(providers["buffer"], "not_configured")
        self.assertEqual(providers["zernio"], "not_configured")
        db.execute(
            "INSERT INTO social_dispatch_jobs(id,editorial_package_id,provider_key,idempotency_key,payload_hash,channels_json,scheduled_for,created_by) VALUES('job-1','pkg-1','metricool','idem-1','hash-1','[\"youtube\",\"pinterest\"]','2026-12-20T10:00:00+01:00','founder')"
        )
        db.execute(
            "INSERT INTO social_dispatch_channels(id,job_id,channel) VALUES('ch-1','job-1','youtube')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO social_dispatch_channels(id,job_id,channel) VALUES('ch-2','job-1','youtube')"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute(
                "INSERT INTO social_dispatch_jobs(id,editorial_package_id,provider_key,idempotency_key,payload_hash,channels_json,scheduled_for,created_by) VALUES('job-2','pkg-1','metricool','idem-1','hash-2','[\"youtube\"]','2026-12-20T10:00:00+01:00','founder')"
            )
        self.assertEqual(
            db.execute(
                "SELECT enabled FROM role_permissions WHERE role='founder' AND permission_key='social_hub.authorize'"
            ).fetchone(),
            (1,),
        )
        self.assertEqual(
            db.execute(
                "SELECT enabled FROM role_permissions WHERE role='operator' AND permission_key='social_hub.read'"
            ).fetchone(),
            (1,),
        )

    def test_worker_uses_founder_gates_idempotency_and_no_automatic_publish(self):
        self.assertIn('return "social_hub.create"', WORKER)
        self.assertIn('return "social_hub.authorize"', WORKER)
        self.assertIn('return "social_hub.record"', WORKER)
        self.assertIn('if(session.role!=="founder")return json({error:"Only Founder may authorize external social handoff."},403)', WORKER)
        self.assertIn('confirm_exact_payload!==true', WORKER)
        self.assertIn('const idempotencyKey=await tokenHash("social-dispatch:"+packageId+":"+payloadHash)', WORKER)
        self.assertIn('if(existing)return json({ok:true,id:existing.id,status:existing.status,idempotent_reuse:true},200)', WORKER)
        self.assertIn('import { persistSocialDispatch } from "./social-dispatch.js"', WORKER)
        self.assertIn('const persisted=await persistSocialDispatch(env,{', WORKER)
        social_dispatch = (ROOT / "worker" / "social-dispatch.js").read_text(encoding="utf-8")
        self.assertIn('const statements = [', social_dispatch)
        self.assertIn('await env.DB.batch(statements)', social_dispatch)
        self.assertIn('WHERE idempotency_key=?', social_dispatch)
        self.assertIn('if (raced) return { id: raced.id, status: raced.status, created: false }', social_dispatch)
        self.assertIn('idempotent_reuse:true},200)', WORKER)
        self.assertIn('external_publish:false', WORKER)
        self.assertIn('SOURCE_USAGE_RIGHTS_UNCONFIRMED', WORKER)
        self.assertIn('const phase15Required=["0020_social_hub_dispatch"]', WORKER)

    def test_editorial_packages_support_five_channels_and_source_rights(self):
        self.assertIn('"pinterest"', WORKER)
        self.assertIn('visual_search_keywords.length!==3', WORKER)
        self.assertIn('usage_rights:usageRights', WORKER)
        self.assertIn('license_name:String(item.license_name||"")', WORKER)
        self.assertIn('publisher="",observed_at=""', ADMIN)
        self.assertIn('observed_at', ADMIN)
        self.assertIn('JSON.stringify(item.channels)', WORKER)
        self.assertIn('id="editorialVisualKeywords"', ADMIN)
        self.assertIn('id="socialChannels"', ADMIN)
        self.assertIn('id="page-socialhub"', ADMIN)
        self.assertIn('data-social-authorize', ADMIN)
        self.assertIn('data-social-result', ADMIN)

    def test_social_hub_describes_metricool_as_assisted_chatgpt_connector(self):
        self.assertIn("Metricool is available through the ChatGPT connector", MIGRATION.read_text(encoding="utf-8"))
        self.assertIn("the Pechoty Worker has no direct Metricool API connection", MIGRATION.read_text(encoding="utf-8"))
        self.assertIn("conector oficial (MCP)", ADMIN)
        self.assertIn("pré-visualização final por rede", ADMIN)
        self.assertIn("data-social-copy", ADMIN)
        self.assertIn("p.content_json AS package_content_json", WORKER)
        self.assertIn("Não cries rascunhos nem alteres dados no Metricool", ADMIN)
        self.assertIn("instrução explícita posterior do Fundador", ADMIN)


    def test_social_job_creation_delegates_to_atomic_d1_persistence(self):
        route = WORKER.split('if(url.pathname==="/api/admin/social-hub/jobs"&&request.method==="POST"){', 1)[1].split("const socialAuthorizeMatch", 1)[0]
        self.assertIn('import { persistSocialDispatch } from "./social-dispatch.js";', WORKER)
        self.assertIn("persistSocialDispatch(env,{", route)
        self.assertIn("await env.DB.batch(statements)", SOCIAL_DISPATCH)
        self.assertIn("idempotencyKey", SOCIAL_DISPATCH)
        self.assertIn("idempotent_reuse:true", route)
        self.assertNotIn("for(const channel of channels)await env.DB.prepare", route)


if __name__ == "__main__":
    unittest.main()
