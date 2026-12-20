import pathlib
import re
import sqlite3
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0026_unified_media_library.sql"


class Phase17MediaLibraryTests(unittest.TestCase):
    def test_migration_is_additive_and_preserves_legacy_media_table(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
        CREATE TABLE tasks(id TEXT PRIMARY KEY, status TEXT);
        CREATE TABLE agents(id TEXT PRIMARY KEY, code TEXT, status TEXT);
        CREATE TABLE agent_tool_catalog(tool_key TEXT PRIMARY KEY, category TEXT, description TEXT, input_schema_json TEXT, risk_level TEXT, requires_human_approval INTEGER, enabled INTEGER);
        CREATE TABLE agent_tool_permissions(agent_id TEXT, tool_key TEXT, permission TEXT, enabled INTEGER, scope_json TEXT, granted_by TEXT);
        CREATE TABLE d1_migrations(migration_id TEXT PRIMARY KEY, checksum TEXT, description TEXT);
        CREATE TABLE role_permissions(role TEXT, permission_key TEXT, enabled INTEGER, UNIQUE(role,permission_key));
        CREATE TABLE media_assets(id TEXT PRIMARY KEY, owner_id TEXT, kind TEXT);
        INSERT INTO agents VALUES('producer-id','PRODUCER','active');
        """)
        db.executescript(MIGRATION.read_text(encoding="utf-8"))
        tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        for name in ("media_assets", "media_library_assets", "media_asset_analyses", "media_asset_drafts", "media_library_upload_parts"):
            self.assertIn(name, tables)
        permission = db.execute("SELECT enabled FROM agent_tool_permissions WHERE agent_id='producer-id' AND tool_key='media.inspect'").fetchone()
        self.assertEqual(permission, (1,))
        self.assertEqual(db.execute("SELECT migration_id FROM d1_migrations WHERE migration_id='0026_unified_media_library'").fetchone()[0], "0026_unified_media_library")

    def test_media_task_retry_respects_limits_and_permanent_failures(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        helper = library.split("async function requeueFailedMediaTask", 1)[1].split("async function queueWorkflow", 1)[0]
        self.assertIn("PERMANENT:", helper)
        self.assertIn("attempts>=maximum", helper)
        self.assertIn("attempt_count<COALESCE(max_attempts,3)", helper)
        self.assertNotIn("attempt_count=0", library)

    def test_media_library_reports_schema_and_storage_readiness(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("migration_ready", library)
        self.assertIn("required_migration", library)
        self.assertIn("data.migration_ready!==true", html)

    def test_glm_vision_input_contracts_are_checked_before_model_calls(self):
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn('MEDIA_IMAGE_FORMAT_REQUIRES_JPEG_OR_PNG_DERIVATIVE', inspector)
        self.assertIn('MEDIA_IMAGE_EXCEEDS_GLM_LIMIT', inspector)
        self.assertIn('5*1024*1024', inspector)
        self.assertIn('MEDIA_VIDEO_EXCEEDS_GLM_LIMIT', inspector)
        self.assertIn('200*1024*1024', inspector)
        self.assertIn('type:"video_url"', inspector)
        self.assertIn('type:"file_url"', inspector)
        self.assertIn('MEDIA_AUDIO_TRANSCRIPTION_PROVIDER_NOT_ENABLED', inspector)

    def test_browser_normalizes_images_without_replacing_original(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        self.assertIn('createImageBitmap(file)', html)
        self.assertIn('imageBitmap.width>6000', html)
        self.assertIn('file.size>5*1024*1024', html)
        self.assertIn('is_derived:true', html)
        self.assertIn('parent_asset_id:assetId', html)
        self.assertIn('metadata.analysis={', library)
        self.assertIn('state:"stored_only"', library)

    def test_stored_only_reason_survives_refresh_and_is_visible(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        self.assertIn('SELECT a.id,a.kind,a.content_type,a.original_filename,a.size_bytes,a.sha256,a.status,a.parent_asset_id,a.is_derived,a.metadata_json', library)
        self.assertIn('LEFT JOIN media_asset_analyses ma ON ma.asset_id=a.id LEFT JOIN tasks t ON t.id=ma.task_id', library)
        self.assertIn('analysis.state==="stored_only"', html)
        self.assertIn('analysis.reason_label', html)
        self.assertIn('analysis.state==="queued"', html)

    def test_actual_image_dimensions_are_verified_from_stored_bytes_before_vision(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_REQUIRED", library)
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT", library)
        self.assertIn("image_dimensions:options.image_dimensions||null", html)
        self.assertIn("image_dimensions:imageDimensions", html)
        self.assertIn("image_dimensions:derivativeDimensions", html)
        self.assertIn("readActualImageDimensions(bytes,image.content_type)", inspector)
        self.assertIn("readPngDimensions", inspector)
        self.assertIn("readJpegDimensions", inspector)
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_UNVERIFIED", inspector)
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT", inspector)
        self.assertNotIn("imageWithinVisionLimits", inspector)
        self.assertNotIn("imageDimensions(asset)", inspector)

    def test_worker_javascript_syntax(self):
        for relative in ("worker/index.js", "worker/mothership.js", "worker/media-library.js", "worker/media-inspect.js", "worker/r2-presign.js"):
            result = subprocess.run(["node", "--check", str(ROOT / relative)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, f"{relative}: {result.stderr}")

    def test_multipart_upload_and_media_tool_are_guarded(self):
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        index = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        mother = (ROOT / "worker/mothership.js").read_text(encoding="utf-8")
        self.assertIn("createMultipartUpload", library)
        self.assertIn("resumeMultipartUpload", library)
        self.assertIn("MEDIA_PART_SIZE_MISMATCH", library)
        self.assertIn("MEDIA_FILE_SIGNATURE_MISMATCH", library)
        self.assertIn('toolKey==="media.inspect"', index)
        self.assertIn('"media.inspect": ["FOUNDER_ADVISOR", "PRODUCER"]', mother)
        self.assertIn('"media.inspect": ["standard", "advanced"]', mother)
        self.assertIn("external_publication", library)

    def test_admin_inline_script_syntax_and_media_controls(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        scripts = re.findall(r"<script>(.*?)</script>", html, re.DOTALL)
        self.assertTrue(scripts)
        result = subprocess.run(["node", "--check", "--input-type=module", "-"], input=scripts[-1], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        for feature in ("mediaUploadForm", "mediaAssetDetails", "data-media-details", "data-media-review", "mediaMime"):
            self.assertIn(feature, html)

    def test_platform_drafts_are_separate_and_human_reviewable(self):
        migration = MIGRATION.read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        for platform in ("tiktok", "youtube", "instagram", "facebook", "whatsapp"):
            self.assertIn(platform, migration)
            self.assertIn(platform, library)
        self.assertIn("media.draft_edited", library)
        self.assertIn("media.draft_", library)


if __name__ == "__main__":
    unittest.main()
