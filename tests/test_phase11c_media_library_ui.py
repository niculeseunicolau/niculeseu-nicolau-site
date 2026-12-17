import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")
LIBRARY = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")


class MediaLibraryInterfaceTests(unittest.TestCase):
    def test_media_navigation_is_founder_only(self):
        self.assertIn('["media","Biblioteca multimédia"]', ADMIN)
        self.assertIn('id!=="media"||currentSessionRole==="founder"', ADMIN)
        self.assertIn('page==="media"&&currentSessionRole!=="founder"', ADMIN)

    def test_unified_upload_form_exposes_supported_media_inputs_and_status(self):
        for marker in ('id="mediaUploadForm"', 'id="mediaFile"', 'id="mediaUploadButton"', 'id="mediaUploadNotice"', 'id="mediaAssetRows"', 'id="mediaAssetDetails"', 'accept=".jpg,.jpeg,.png,.webp,.gif,.avif,.pdf'):
            with self.subTest(marker=marker):
                self.assertIn(marker, ADMIN)

    def test_upload_is_disabled_until_private_storage_is_confirmed(self):
        self.assertIn('id="mediaUploadButton" class="btn" type="submit" disabled', ADMIN)
        self.assertIn('mediaStorageReady=data.storage_ready===true;button.disabled=!mediaStorageReady', ADMIN)
        self.assertIn('mediaStorageReady=false;button.disabled=true', ADMIN)
        self.assertIn('MEDIA_STORAGE_NOT_CONFIGURED', LIBRARY)

    def test_same_file_retry_reuses_idempotency_key(self):
        self.assertIn('mediaUploadRequestId=""', ADMIN)
        self.assertIn('$("mediaFile").addEventListener("change",()=>{mediaUploadRequestId=', ADMIN)
        self.assertIn('options.requestId||mediaUploadRequestId||crypto.randomUUID()', ADMIN)
        self.assertIn('"X-Request-Id":requestId', ADMIN)
        self.assertIn('requestId:originalRequestId+":derived"', ADMIN)

    def test_failed_chunk_response_keeps_server_session_metadata_for_resume_decision(self):
        self.assertIn('error.status=response.status;error.data=data;throw error', ADMIN)
        self.assertIn('error.data?.upload_state==="pending_upload"', ADMIN)

    def test_private_previews_use_authenticated_content_routes(self):
        self.assertIn('function mediaContentUrl(id){return API+"/api/admin/media-library/assets/"+encodeURIComponent(id)+"/content"}', ADMIN)
        self.assertIn('<audio controls preload="none"', ADMIN)
        self.assertIn('/api/admin/media-assets/"+encodeURIComponent(x.id)+"/content', ADMIN)

    def test_delete_requires_confirmation_and_supports_quarantine_retry(self):
        self.assertIn('confirm("Apagar definitivamente este ficheiro e os respectivos metadados?")', ADMIN)
        self.assertIn('method:"DELETE"', ADMIN)
        self.assertIn('data-media-delete', ADMIN)
        self.assertIn('x.status==="stored"||x.status==="pending_upload"||x.status==="quarantined"', ADMIN)
        self.assertIn('status=\'quarantined\'', LIBRARY)

    def test_upload_failure_only_claims_resume_when_server_confirms_pending_session(self):
        self.assertIn('options.onSession?.(start.asset_id,start)', ADMIN)
        self.assertIn('error.data?.upload_state==="pending_upload"', ADMIN)
        self.assertIn('error.data=d;throw error', ADMIN)
        self.assertIn('mediaUploadRequestId="";notice.textContent=error.message', ADMIN)
        self.assertIn('finally{imageBitmap?.close?.();fileInput.disabled=false;button.disabled=!mediaStorageReady}', ADMIN)

    def test_deleted_or_quarantined_assets_are_not_offered_for_download(self):
        self.assertIn('x.status==="stored"?(x.kind==="image"', ADMIN)
        self.assertIn('x.status==="stored"?', ADMIN)
        self.assertIn('if(asset.status!=="stored")return reply(json,{error:"MEDIA_ASSET_NOT_AVAILABLE"},404)', LIBRARY)

    def test_upload_picker_lists_supported_image_and_file_types(self):
        marker = 'accept=".jpg,.jpeg,.png,.webp,.gif,.avif,.pdf'
        self.assertIn(marker, ADMIN)
        for content_type in ("image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "application/pdf", "audio/mpeg", "video/mp4", "video/quicktime"):
            self.assertIn(content_type, ADMIN)


if __name__ == "__main__":
    unittest.main()
