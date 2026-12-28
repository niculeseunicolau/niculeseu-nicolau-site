from pathlib import Path
import tomllib
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Phase3AuthGovernanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.worker = (ROOT / "worker/index.js").read_text(encoding="utf-8")
        cls.admin = (ROOT / "admin.html").read_text(encoding="utf-8")
        cls.config = tomllib.loads((ROOT / "wrangler.toml").read_text(encoding="utf-8"))

    def test_password_only_founder_legacy_login_is_fail_closed(self):
        route = self.worker.split('if(url.pathname==="/api/auth/login"', 1)[1].split('if(url.pathname==="/api/auth/logout"', 1)[0]
        gate = 'FOUNDER_LEGACY_LOGIN_ENABLED||"").trim().toLowerCase()!=="true"'
        self.assertIn(gate, route)
        self.assertLess(route.index(gate), route.index('constantEqual(password,env.ADMIN_TOKEN)'))
        self.assertEqual(self.config["vars"]["FOUNDER_LEGACY_LOGIN_ENABLED"], "false")
        self.assertEqual(self.config["previews"]["vars"]["FOUNDER_LEGACY_LOGIN_ENABLED"], "false")

    def test_founder_and_operator_account_login_require_totp_or_recovery_code(self):
        route = self.worker.split('if(loginBody.email){', 1)[1].split('if(String(env.FOUNDER_LEGACY_LOGIN_ENABLED', 1)[0]
        self.assertIn('user.mfa_enabled)!==1', route)
        self.assertIn('verifyTotp(secret,code)', route)
        self.assertIn('tokenHash("recovery:"+code.toUpperCase())', route)
        self.assertIn('createAdminSession(env,user.role,user.id,user.id,true)', route)

    def test_security_audit_actor_type_preserves_authenticated_non_founder_role(self):
        audit = self.worker.split("async function logSecurity(env,event){", 1)[1].split("const statuses=", 1)[0]
        self.assertIn('event.actor_type==="founder"&&event.role&&event.role!=="founder"?event.role', audit)
        self.assertIn('.bind(uuid(),event.type,actorType,event.actor_id||null,event.role||null', audit)

    def test_document_deletion_uses_destructive_permission_not_read_permission(self):
        self.assertIn('if(m==="DELETE"&&/^\\/api\\/admin\\/documents\\/[0-9a-f-]{36}$/i.test(path))return "tasks.archive";', self.worker)

    def test_unregistered_admin_routes_and_methods_fail_closed(self):
        self.assertIn('if(!url.pathname.startsWith("/api/admin/"))return json({error:"Not found."},404);', self.worker)
        self.assertIn('const requiredPermission=permissionFor(request.method,url.pathname);', self.worker)
        self.assertIn('if(!requiredPermission||!await hasPermission(env,session.role,requiredPermission)){', self.worker)
        self.assertIn('reason:requiredPermission||"route_not_registered"', self.worker)
        self.assertIn('return json({error:"Forbidden",detail:"A sessão não possui permissão para esta operação."},403);', self.worker)

    def test_logout_audit_uses_verified_session_identity_not_hardcoded_founder(self):
        route = self.worker.split('if(url.pathname==="/api/auth/logout"', 1)[1].split('if(url.pathname==="/api/contact"', 1)[0]
        self.assertIn('const session=await getSession(request,env).catch(()=>null);', route)
        self.assertIn('actor_type:session?.role||"unknown"', route)
        self.assertIn('actor_id:session?.actor_id||null,role:session?.role||null', route)
        self.assertIn('reason:session?null:"invalid_or_expired_session"', route)
        self.assertNotIn('actor_id:"founder",role:"founder"', route)

    def test_task_creation_records_authenticated_actor_role(self):
        route = self.worker.split('if(url.pathname==="/api/admin/tasks"&&request.method==="POST")', 1)[1].split('const taskMatch=', 1)[0]
        self.assertIn("VALUES(?,?,?,?,?,'pending',?,?)", route)
        self.assertIn('priority,session.role,requestedChannel', route)
        self.assertNotIn("'pending','founder'", route)

    def test_manual_task_status_updates_cannot_bypass_founder_review(self):
        route = self.worker.split('if(taskMatch&&request.method==="PATCH")', 1)[1].split('if(url.pathname==="/api/admin/ai/chat"', 1)[0]
        self.assertIn('if(session.role!=="founder")return json({error:"Only the Founder may make a manual task status correction."},403);', route)
        self.assertIn('if(status==="completed")return json({error:"TASK_COMPLETION_REQUIRES_VERIFICATION"', route)
        self.assertIn('WHERE id=? AND status=? AND archived_at IS NULL', route)
        self.assertIn('Task changed before update; reload and retry.', route)

    def test_archived_knowledge_can_only_return_as_a_new_draft_version(self):
        update = self.worker.split('if(knowledgeMatch&&request.method==="PATCH")', 1)[1].split('const knowledgeReview=', 1)[0]
        review = self.worker.split('if(knowledgeReview&&request.method==="POST")', 1)[1].split('if(url.pathname==="/api/admin/memory"', 1)[0]
        self.assertIn("status='draft'", update)
        self.assertIn('const next=expected+1', update)
        self.assertIn("if(status===\"approved\"&&", review)
        self.assertIn('if(item.status==="archived")return json({error:"Archived knowledge cannot be reviewed again"},409);', review)

    def test_login_ui_requires_an_account_email_and_mfa(self):
        self.assertIn('id="loginEmail" name="username" class="field" type="email" autocomplete="username"', self.admin)
        self.assertIn('id="loginCode" name="one-time-code" class="field" type="text"', self.admin)
        self.assertIn('maxlength="128" placeholder="Código de 6 dígitos ou código de recuperação" aria-describedby="loginError" required', self.admin)
        login_form = self.admin.split('<form id="loginForm"', 1)[1].split('>', 1)[0]
        self.assertNotIn('novalidate', login_form)
        self.assertNotIn('deixe vazio para o fundador', self.admin.lower())
        self.assertIn('showPage("command")', self.admin)


if __name__ == "__main__":
    unittest.main()
