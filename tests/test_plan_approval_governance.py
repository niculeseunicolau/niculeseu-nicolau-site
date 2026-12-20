from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKER = (ROOT / "worker" / "index.js").read_text(encoding="utf-8")
ADMIN = (ROOT / "admin.html").read_text(encoding="utf-8")


def section(source: str, start: str, end: str) -> str:
    start_at = source.index(start)
    end_at = source.index(end, start_at)
    return source[start_at:end_at]


class ExplicitPlanApprovalGovernanceTests(unittest.TestCase):
    def test_orchestration_only_creates_a_hashed_approval_draft(self):
        route = section(
            WORKER,
            'if(url.pathname==="/api/admin/orchestrate"&&request.method==="POST"){',
            "const agentMatch=url.pathname.match",
        )
        self.assertIn("action_type", route)
        self.assertIn('kind:"task_plan"', route)
        self.assertIn("INSERT INTO human_approvals", route)
        self.assertIn("INSERT INTO approval_integrity", route)
        self.assertIn("payloadHash", route)
        self.assertIn("pending_approval", route)
        self.assertIn("Ainda não foram criadas tarefas", route)
        self.assertNotIn("INSERT INTO tasks", route)
        self.assertNotIn("executeTask(", route)

    def test_only_founder_can_approve_a_task_plan(self):
        route = section(
            WORKER,
            "const approvalMatch=url.pathname.match",
            'if(url.pathname==="/api/admin/department-messages"&&request.method==="GET"){',
        )
        self.assertIn('isTaskPlanApproval&&session.role!=="founder"', route)
        self.assertIn("currentHash", route)
        self.assertIn("approval.payload_hash", route)
        self.assertIn("approval.expires_at", route)

    def test_tasks_are_inserted_only_inside_atomic_approval_decision(self):
        route = section(
            WORKER,
            "const approvalMatch=url.pathname.match",
            'if(url.pathname==="/api/admin/department-messages"&&request.method==="GET"){',
        )
        self.assertIn("env.DB.batch([", route)
        self.assertIn("UPDATE human_approvals SET status='approved'", route)
        self.assertIn("INSERT INTO tasks", route)
        self.assertIn("h.action_type='sensitive' AND json_extract(h.payload_json,'$.kind')='task_plan' AND h.status='approved'", route)
        self.assertIn("i.consumed_at IS NULL", route)
        self.assertIn("UPDATE approval_integrity SET decision_session_hash", route)
        self.assertIn("consumed_at=strftime", route)
        self.assertIn("created_by", route)
        self.assertIn("'founder_approved_plan'", route)

    def test_scheduler_cannot_bypass_plan_approval_or_run_legacy_mother_tasks(self):
        scheduler = section(WORKER, "const candidates=await env.DB.prepare(", "const candidate=(candidates.results||[])")
        self.assertIn("t.created_by<>'ia_mother'", scheduler)
        self.assertIn("t.created_by<>'founder_approved_plan' OR EXISTS", scheduler)
        self.assertIn("h.status='approved'", scheduler)
        self.assertIn("i.consumed_at IS NOT NULL", scheduler)

    def test_task_execution_rechecks_plan_approval_before_claiming(self):
        self.assertIn('if(task.created_by==="founder_approved_plan")', WORKER)
        self.assertIn("TASK_PLAN_APPROVAL_REQUIRED", WORKER)
        self.assertIn('planApproval.status!=="approved"', WORKER)
        self.assertIn("!planApproval.consumed_at", WORKER)
        self.assertIn('if(task.created_by==="ia_mother")', WORKER)
        self.assertIn("LEGACY_TASK_REQUIRES_FOUNDER_PLAN_APPROVAL", WORKER)

    def test_interface_describes_proposal_and_not_immediate_distribution(self):
        self.assertIn("Preparar plano para aprovação", ADMIN)
        self.assertIn("Aguarda aprovação explícita do Fundador", ADMIN)
        self.assertIn("Ainda não há tarefas na fila", ADMIN)
        self.assertIn('a.action_type==="sensitive"&&parsedPayload?.kind==="task_plan"', ADMIN)
        self.assertIn("Ver conteúdo integral da aprovação", ADMIN)
        self.assertIn("não autoriza, por si só, publicação, pagamentos, contratos ou contactos externos", ADMIN)


if __name__ == "__main__":
    unittest.main()
