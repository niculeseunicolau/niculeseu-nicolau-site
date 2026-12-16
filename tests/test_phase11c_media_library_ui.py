import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class MediaLibraryInterfaceTests(unittest.TestCase):
    def test_media_navigation_is_founder_only(self):
        self.assertIn('data-page="media" data-founder-only', ADMIN)

    def test_unified_upload_form_exposes_supported_media_inputs_and_status(self):
        for marker in (
            'id="mediaUploadForm"',
            'id="mediaFile"',
            'id="mediaUploadButton"',
            'id="mediaUploadNotice"',
            'id="mediaAssetRows"',
            'id="mediaAssetDetails"',
            'accept=".jpg,.jpeg,.png,.pdf',
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, ADMIN)

    def test_upload_is_disabled_until_private_storage_is_confirmed(self):
        self.assertIn('id="mediaUploadButton" class="btn" type="submit" disabled', ADMIN)
        self.assertIn('mediaStorageReady=data.storage_ready===true;button.disabled=!mediaStorageReady', ADMIN)
        self.assertIn('catch(error){\n  mediaStorageReady=false;button.disabled=true', ADMIN)
        self.assertIn('MEDIA_STORAGE_NOT_CONFIGURED', (ROOT / "worker/media-library.js").read_text(encoding="utf-8"))

    def test_same_file_retry_reuses_idempotency_key(self):
        self.assertIn('mediaUploadRequestId=""', ADMIN)
        self.assertIn('$("mediaFile").addEventListener("change",()=>{mediaUploadRequestId=', ADMIN)
        self.assertIn('options.requestId||mediaUploadRequestId||crypto.randomUUID()', ADMIN)
        self.assertIn('"X-Request-Id":requestId', ADMIN)
        self.assertIn('requestId:mediaUploadRequestId+":derived"', ADMIN)

    def test_private_previews_use_authenticated_content_route(self):
        self.assertIn('alt="Pré-visualização privada"', ADMIN)
        self.assertIn('<audio controls preload="none"', ADMIN)
        self.assertIn('function mediaContentUrl(id){return API+"/api/admin/media-library/assets/"+encodeURIComponent(id)+"/content"}', ADMIN)

    def test_delete_requires_confirmation_and_supports_retry(self):
        self.assertIn('confirm("Apagar definitivamente este ficheiro e os respectivos metadados?")', ADMIN)
        self.assertIn('method:"DELETE"', ADMIN)
        self.assertIn('data-media-delete', ADMIN)
        self.assertIn('x.status==="stored"||x.status==="pending_upload"||x.status==="quarantined"', ADMIN)

    def test_upload_failure_preserves_idempotency_key_for_retry(self):
        self.assertIn('catch(error){notice.textContent=error.message+" · O envio pode ser retomado usando a mesma sessão enquanto não expirar."}', ADMIN)
        self.assertIn('$("mediaFile").value="";mediaUploadRequestId="";await loadMediaAssets()', ADMIN)

    def test_deleted_or_quarantined_assets_are_not_offered_for_download(self):
        self.assertIn('x.status==="stored"?(x.kind==="image"', ADMIN)
        self.assertIn('x.status==="stored"?', ADMIN)
        self.assertIn('storage_ready:Boolean(env.MEDIA_BUCKET', (ROOT / "worker/media-library.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
