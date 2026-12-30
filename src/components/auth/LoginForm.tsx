"use client";

import { useActionState, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  UserCheck,
} from "lucide-react";
import { loginAction, type LoginActionState } from "@/actions/auth";
import { clearSessionTimeoutStorage } from "@/components/auth/SessionTimeoutGuard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface LoginFormProps {
  ispName: string;
  reason?: string;
}

function getReasonBannerMessage(reason?: string): string | null {
  switch (reason) {
    case "timeout":
      return "Your session expired due to inactivity. Please sign in again.";
    case "deactivated":
      return "Your account has been deactivated. Please contact the platform administrator.";
    case "org_suspended":
      return "Your ISP organization has been suspended. Please contact the platform administrator.";
    case "session_invalid":
      return "Your account has been deactivated or your ISP organization is suspended. Please contact the platform administrator.";
    default:
      return null;
  }
}

export function LoginForm({ ispName, reason }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState<
    LoginActionState | undefined,
    FormData
  >(loginAction, undefined);
  const [showPassword, setShowPassword] = useState(false);

  const reasonMessage = getReasonBannerMessage(reason);

  useEffect(() => {
    clearSessionTimeoutStorage();
  }, []);

  return (
    <Card className="w-full max-w-md border border-slate-200 bg-white shadow-sm ring-0 py-0">
      <CardHeader className="space-y-2 border-b border-slate-100 px-6 pt-6 pb-5 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
          <UserCheck className="h-5 w-5" />
        </div>
        <CardTitle className="text-xl font-semibold tracking-tight text-slate-900">
          {ispName}
        </CardTitle>
        <CardDescription className="text-sm text-slate-500">
          Staff Billing &amp; Cash Recovery Portal
        </CardDescription>
      </CardHeader>

      <CardContent className="px-6 py-6">
        <form action={formAction} className="space-y-4">
          {reasonMessage && !state?.error && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800"
            >
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{reasonMessage}</span>
            </div>
          )}

          {state?.error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{state.error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="identifier" className="text-sm font-medium text-slate-700">
              Email or Phone
            </Label>
            <Input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              placeholder="admin@isp.local or 03001111111"
              required
              disabled={isPending}
              className="h-10 border-slate-200 bg-white text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-sm font-medium text-slate-700">
              Password
            </Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                disabled={isPending}
                className="h-10 border-slate-200 bg-white pr-10 text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isPending}
            className="h-10 w-full bg-blue-600 text-white hover:bg-blue-700"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Sign In
              </>
            )}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Internal staff access only. Contact your administrator for password resets.
        </p>
      </CardContent>
    </Card>
  );
}
