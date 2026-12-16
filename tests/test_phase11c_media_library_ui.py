import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


class MediaLibraryInterfaceTests(unittest.TestCase):
    def test_media_navigation_is_founder_only(self):
        self.assertIn('data-page="media" data-founder-only', ADMIN)

    def test_upload_form_exposes_supported_media_inputs_and_status(self):
        for marker in (
            'id="mediaUploadForm"',
            'id="mediaKind"',
            'id="mediaFile"',
            'id="mediaUploadButton"',
            'id="mediaUploadNotice"',
            'id="mediaAssetRows"',
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, ADMIN)

    def test_upload_is_disabled_until_private_storage_is_confirmed(self):
        self.assertIn('id="mediaUploadButton" class="btn" type="submit" disabled', ADMIN)
        self.assertIn('mediaStorageReady=d.storage_ready===true', ADMIN)
        self.assertIn('uploadButton.disabled=!mediaStorageReady', ADMIN)
        self.assertIn('catch(e){mediaStorageReady=false;uploadButton.disabled=true', ADMIN)

    def test_same_file_retry_reuses_idempotency_key(self):
        self.assertIn('mediaUploadRequestId=""', ADMIN)
        self.assertIn('$("mediaFile").addEventListener("change",()=>{mediaUploadRequestId=', ADMIN)
        upload_handler = ADMIN.split('$("mediaUploadForm").addEventListener("submit",async e=>{', 1)[1].split("async function loadTraining", 1)[0]
        self.assertIn('X-Request-Id":mediaUploadRequestId', upload_handler)
        self.assertNotIn('X-Request-Id":crypto.randomUUID()', upload_handler)

    def test_private_image_and_audio_previews_use_authenticated_content_route(self):
        self.assertIn('alt="Pré-visualização do ficheiro privado"', ADMIN)
        self.assertIn('<audio controls preload="none"', ADMIN)
        self.assertIn("/api/admin/media-assets/'+encodeURIComponent(x.id)+'/content", ADMIN)

    def test_delete_requires_confirmation_and_supports_quarantine_retry(self):
        self.assertIn('confirm("Remover este ficheiro privado? Esta acção não pode ser desfeita.")', ADMIN)
        self.assertIn('method:"DELETE"', ADMIN)
        self.assertIn('x.status==="quarantined"?"Repetir remoção":"Remover"', ADMIN)
        self.assertIn('x.status==="stored"||x.status==="quarantined"', ADMIN)

    def test_upload_failure_refreshes_quarantine_and_delete_resets_upload_key(self):
        self.assertIn('notice.textContent=error.message+" · A configuração de produção pode ainda estar bloqueada.";await loadMediaAssets()', ADMIN)
        self.assertIn('$("mediaFile").value="";mediaUploadRequestId="";await loadMediaAssets()', ADMIN)

    def test_deleted_or_quarantined_assets_are_not_offered_for_download(self):
        self.assertIn('x.status==="stored"?\'<a class="btn ghost"', ADMIN)
        self.assertIn('mediaStorageReady?"Sem ficheiro activo":"Armazenamento indisponível"', ADMIN)


if __name__ == "__main__":
    unittest.main()
