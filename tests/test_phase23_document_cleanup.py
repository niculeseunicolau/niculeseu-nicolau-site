import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Phase23DocumentCleanupTests(unittest.TestCase):
    def test_founder_can_delete_artifact_without_deleting_task_history(self):
        worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn('request.method==="DELETE"', worker)
        self.assertIn('session.role!=="founder"', worker)
        self.assertIn('DELETE FROM documents WHERE id=?', worker)
        self.assertIn('task_history_preserved:true', worker)
        self.assertIn('data-document-delete', html)
        self.assertIn('currentSessionRole==="founder"', html)
        self.assertIn('method:"DELETE"', html)

    def test_document_delete_is_audited_before_mutation(self):
        worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        handler = worker.split('if(documentMatch&&request.method==="DELETE"){', 1)[1].split('if(documentMatch&&request.method==="GET"){', 1)[0]
        self.assertLess(handler.index("document.artifact_delete_requested"), handler.index("DELETE FROM documents"))
        self.assertIn("document.artifact_deleted", handler)

    def test_confirmation_explains_task_and_run_history_are_preserved(self):
        html = (ROOT / "admin.html").read_text(encoding="utf-8")
        self.assertIn("A tarefa, a execução e o histórico do agente serão preservados.", html)


if __name__ == "__main__":
    unittest.main()
