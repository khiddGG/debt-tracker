import { Suspense } from "react";
import LoginForm from "./LoginForm";
import { APP_NAME } from "@/lib/constants";

export default function LoginPage() {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <p className="small-label mb-2">Private Access</p>
        <h1 className="auth-title">{APP_NAME}</h1>
        <p className="auth-sub">Sign in to manage your financial records.</p>
        <Suspense fallback={<div className="auth-loading">Preparing sign in...</div>}>
          <LoginForm />
        </Suspense>
        <p className="auth-note mt-4 mb-0">
          Authorized owner access only. Public registration is disabled. Currency: PHP. Timezone: Asia/Manila.
        </p>
      </div>
    </div>
  );
}
