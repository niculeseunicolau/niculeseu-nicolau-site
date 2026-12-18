import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")


class Phase35StructuredTrainingEvaluationTests(unittest.TestCase):
    def test_gemini_json_mode_uses_a_complete_response_schema(self):
        self.assertIn('responseMimeType:"application/json",responseJsonSchema:options.jsonSchema||TRAINING_ASSESSMENT_JSON_SCHEMA', WORKER)
        self.assertIn('maxOutputTokens:options.maxOutputTokens||(options.jsonMode?5000:6000)', WORKER)
        self.assertIn('thinkingLevel:options.jsonMode?"LOW":"HIGH"', WORKER)

    def test_training_evaluator_passes_the_schema_and_output_budget(self):
        self.assertIn(
            'runModel(env,evaluatorProvider,evaluatorModel,retryPrompt,{allowFallback:false,jsonMode:true,jsonSchema:TRAINING_ASSESSMENT_JSON_SCHEMA,maxOutputTokens:5000,channel:"standard"})',
            WORKER,
        )

    def test_evaluator_prompt_keeps_evidence_bounded_and_json_explicit(self):
        self.assertIn("Devolve exclusivamente um objecto JSON válido", WORKER)
        self.assertIn("evidência observável com até 240 caracteres", WORKER)
        self.assertIn("feedback deve resumir pontos fortes e fracos em até 600 caracteres", WORKER)
        self.assertIn("corrections deve conter no máximo cinco correcções concretas", WORKER)

    def test_invalid_assessment_json_gets_one_evidence_bounded_repair(self):
        self.assertIn("runTrainingAssessmentWithRepair(env,{evaluatorProvider,evaluatorModel,evalPrompt,rubric})", WORKER)
        self.assertIn("ERRO DE FORMATO OU VALIDAÇÃO DETECTADO: "+'"+reason', WORKER)
        self.assertIn("RESPOSTA ANTERIOR NÃO CONFIÁVEL", WORKER)
        self.assertIn("format_repaired:true", WORKER)
        self.assertIn("evaluation_format_repaired:evaluationRepaired", WORKER)

    def test_strict_score_rubric_and_evidence_validation_remains_intact(self):
        self.assertIn("criteria must match the full rubric", WORKER)
        self.assertIn("passed and critical_failure must be boolean", WORKER)
        self.assertIn("Number(item.max)!==100", WORKER)
        self.assertIn("item.evidence.trim().length<8", WORKER)


if __name__ == "__main__":
    unittest.main()
