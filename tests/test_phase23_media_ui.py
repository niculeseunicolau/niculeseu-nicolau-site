import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase23MediaUiTests(unittest.TestCase):
    def test_image_upload_sends_dimensions_and_defers_unsupported_images(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("createImageBitmap(file)", html)
        self.assertIn("image_dimensions:imageDimensions", html)
        self.assertIn("image_dimensions:derivativeDimensions", html)
        self.assertIn("defer_analysis:needsDerivative", html)
        self.assertIn("analysis_reason_label", html)

    def test_image_bitmap_is_closed_from_finally_scope(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        handler = html.split('$("mediaUploadForm").addEventListener("submit"', 1)[1].split(
            '$("mediaAssetRows").addEventListener("click"', 1
        )[0]
        self.assertLess(handler.index("let imageBitmap=null,activeUploadAssetId=null,uploadSessionConfirmed=false;"), handler.index("try{"))
        self.assertIn("finally{imageBitmap?.close?.();", handler)

    def test_original_image_is_preserved_and_derived_jpeg_is_linked(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        self.assertIn('parent_asset_id:assetId,is_derived:true', html)
        self.assertIn('is_derived', library)
        self.assertIn('isDerived?1:0', library)
        self.assertIn('stored_only', library)

    def test_actual_dimensions_are_verified_before_vision_inference(self):
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn("readActualImageDimensions", inspector)
        self.assertIn("readPngDimensions", inspector)
        self.assertIn("readJpegDimensions", inspector)
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_EXCEED_GLM_LIMIT", inspector)
        self.assertIn("MEDIA_IMAGE_DIMENSIONS_UNVERIFIED", inspector)

    def test_pdf_uses_file_url_and_video_uses_signed_video_url(self):
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn('type:"file_url",file_url:{url:', inspector)
        self.assertIn('type:"video_url",video_url:{url:', inspector)
        self.assertNotIn('type:"file",file:', inspector)

    def test_office_and_jsonl_formats_are_accepted_for_file_url_analysis(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        for extension in (".docx", ".xlsx", ".pptx", ".jsonl"):
            self.assertIn(extension, html)
        for mime in (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/jsonl",
        ):
            self.assertIn(mime, library)
        self.assertIn("FILE_URL_TYPES", inspector)
        self.assertIn('type:"file_url"', inspector)

    def test_deleted_media_is_removed_from_ui_and_upload_retry_message_is_truthful(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        self.assertIn('status<>\'deleted\'', library)
        self.assertIn('error.data?.upload_state==="pending_upload"', html)
        self.assertNotIn('O envio pode ser retomado usando a mesma sessão enquanto não expirar.', html)
        self.assertIn('Ficheiro removido da biblioteca.', html)
        self.assertIn('error.data=d;throw error', html)

    def test_upload_uses_bounded_retries_for_transient_failures(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("async function retryMediaOperation(label,operation,attempts=3)", html)
        self.assertIn("await retryMediaOperation(\"Envio da parte \"+(index+1)", html)
        self.assertIn("error.data?.retryable!==false", html)
        self.assertIn("await retryMediaOperation(\"Conclusão do upload\"", html)

    def test_analysis_panel_exposes_task_status_and_failure_reason(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker" / "media-library.js").read_text(encoding="utf-8")
        self.assertIn("data-media-refresh", html)
        self.assertIn("analysis?.task_error||analysis?.review_note", html)
        self.assertIn("t.last_error AS task_error", library)
        self.assertIn("t.status AS task_status", library)

    def test_audio_transcription_uses_only_the_free_gemini_adapter(self):
        inspector = (ROOT / "worker/media-inspect.js").read_text(encoding="utf-8")
        self.assertIn("gemini-3.5-flash-lite:generateContent", inspector)
        self.assertIn("mediaCapabilityStatus(env,\"transcription\")", (ROOT / "worker/media-library.js").read_text(encoding="utf-8"))
        self.assertIn("AUDIO_TRANSCRIPTION_PROVIDER_NOT_ENABLED", (ROOT / "worker/media-library.js").read_text(encoding="utf-8"))

    def test_upload_delete_and_analysis_states_are_visible(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        library = (ROOT / "worker/media-library.js").read_text(encoding="utf-8")
        self.assertIn('data-media-delete', html)
        self.assertIn('method:"DELETE"', html)
        self.assertIn('analysis.state==="stored_only"', html)
        self.assertIn('analysis.state==="queued"', html)
        self.assertIn('MEDIA_DELETE_RECOVERY_REQUIRED', library)


if __name__ == "__main__":
    unittest.main()
