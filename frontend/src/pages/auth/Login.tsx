import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { z } from "zod"
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Loader2,
  Lock,
  Mail,
  Sparkles,
} from "lucide-react"
import { AuthLayout } from "@/components/layout/AuthLayout"
import { Button } from "@/components/ui/button"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { clearAuthError, loginUser } from "@/store/slices/authSlice"
import { getPostAuthRedirectPath } from "@/utils/authRedirect"
import { createZodResolver } from "@/utils/zodResolver"

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
  rememberMe: z.boolean(),
})

type LoginFormValues = z.infer<typeof loginSchema>

const LoginIllustration = () => (
  <div className="relative flex flex-col gap-4">
    {/* Primary Floating Contract Document Card */}
    <div className="animate-float-slow bg-white border border-[#E2E8F0] rounded-[12px] p-5 shadow-sm relative z-20">
      <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#E2DFFF] text-[#1D00A5] flex items-center justify-center shrink-0">
            <FileText className="w-[18px] h-[18px]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[16px] leading-[24px] tracking-[-0.1px] font-semibold text-[#0F172A] truncate">
              Acme_Corp_MSA_2026.pdf
            </p>
            <p className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B]">
              18 pages · 14 clauses indexed
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFDAD6] text-[#410002] shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold">
            High Risk
          </span>
        </span>
      </div>

      {/* Highlighted Clause Snippet */}
      <div className="mt-3.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] leading-[16px] font-medium text-[#4F46E5]">
            Section 11.2 · Indemnification
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9CF2E8] text-[#00201D]">
            <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold tabular-nums">
              96% Confidence
            </span>
          </span>
        </div>
        <div className="rounded-lg bg-[#F1F5F9]/80 border border-[#E2E8F0] p-3">
          <p className="text-[13px] leading-[18px] text-[#475569] text-pretty">
            &ldquo;Nothing in Section 11.1 (Limitation of Liability) shall limit
            or exclude either Party&apos;s indemnification obligations under
            Section 10.&rdquo;
          </p>
        </div>
      </div>
    </div>

    {/* Secondary Floating Cards Row */}
    <div className="grid grid-cols-2 gap-3.5 relative z-10">
      <div className="animate-float-delayed bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 shadow-sm flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <FileCheck2
            className="w-4 h-4 text-[#006A63]"
            aria-hidden="true"
          />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#006A63]">
            Source Citation
          </span>
        </div>
        <p className="text-[13px] leading-[18px] text-[#0F172A]">
          90-day auto-renewal notice window
        </p>
        <span className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B]">
          Sec 8.1 · Page 9
        </span>
      </div>

      <div
        className="animate-float-slow bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 shadow-sm flex flex-col gap-1.5"
        style={{ animationDelay: "0.7s" }}
      >
        <div className="flex items-center gap-1.5">
          <Sparkles
            className="w-4 h-4 text-[#4F46E5]"
            aria-hidden="true"
          />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#4F46E5]">
            AI Risk Posture
          </span>
        </div>
        <p className="text-[13px] leading-[18px] text-[#0F172A]">
          Recommended: 2x annual fee cap
        </p>
        <span className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B] tabular-nums">
          Score 72 / 100
        </span>
      </div>
    </div>
  </div>
)

const Login = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const { loading, error: authError, isAuthenticated } = useAppSelector(
    (state) => state.auth
  )

  const redirectTo = getPostAuthRedirectPath(location.state)

  const [showPassword, setShowPassword] = useState(false)
  const [infoNotice, setInfoNotice] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: createZodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
  })

  useEffect(() => {
    dispatch(clearAuthError())
    return () => {
      dispatch(clearAuthError())
    }
  }, [dispatch])

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true })
    }
  }, [isAuthenticated, navigate, redirectTo])

  const onSubmit = async (values: LoginFormValues) => {
    setInfoNotice(null)
    dispatch(clearAuthError())

    const result = await dispatch(
      loginUser({
        email: values.email.trim(),
        password: values.password,
      })
    )

    if (loginUser.fulfilled.match(result)) {
      navigate(redirectTo, { replace: true })
    }
  }

  const isBusy = loading || isSubmitting

  return (
    <AuthLayout
      subtitle="Surface hidden liability clauses, query agreements with source-grounded AI search, and review risk posture across every PDF in seconds."
      illustration={<LoginIllustration />}
    >
      {/* Form Header */}
      <header className="flex flex-col gap-1.5 mb-6 animate-field stagger-1">
        <h2 className="text-[24px] leading-[32px] tracking-[-0.4px] font-semibold text-[#0F172A]">
          Welcome Back
        </h2>
        <p className="text-[14px] leading-[20px] text-[#475569] text-pretty">
          Sign in to continue managing and understanding your contracts.
        </p>
      </header>

      {/* Login Form */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
        noValidate
      >
        {/* Email Address Input */}
        <div className="flex flex-col gap-1.5 animate-field stagger-2">
          <label
            htmlFor="login-email"
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#0F172A]"
          >
            Email address
          </label>
          <div className="relative flex items-center">
            <Mail
              aria-hidden="true"
              className="w-[18px] h-[18px] text-[#64748B] absolute left-3.5 pointer-events-none"
            />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="Enter you email"
              aria-invalid={Boolean(errors.email)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-3.5 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("email", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
                  if (infoNotice) setInfoNotice(null)
                },
              })}
            />
          </div>
          {errors.email && (
            <p className="text-[12px] leading-[16px] text-[#BF0715]" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        {/* Password Input with Show/Hide Toggle */}
        <div className="flex flex-col gap-1.5 animate-field stagger-3">
          <label
            htmlFor="login-password"
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#0F172A]"
          >
            Password
          </label>
          <div className="relative flex items-center">
            <Lock
              aria-hidden="true"
              className="w-[18px] h-[18px] text-[#64748B] absolute left-3.5 pointer-events-none"
            />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-11 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("password", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
                  if (infoNotice) setInfoNotice(null)
                },
              })}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-[#4F46E5] transition-colors duration-150"
            >
              {showPassword ? (
                <EyeOff
                  className="w-[18px] h-[18px] transition-transform duration-150"
                  aria-hidden="true"
                />
              ) : (
                <Eye
                  className="w-[18px] h-[18px] transition-transform duration-150"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-[12px] leading-[16px] text-[#BF0715]" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Remember Me & Forgot Password */}
        <div className="flex items-center justify-between gap-3 pt-0.5 animate-field stagger-4">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              id="remember-me"
              type="checkbox"
              disabled={isBusy}
              className="w-4 h-4 rounded-[4px] border-[#E2E8F0] accent-[#4F46E5] focus:ring-[#4F46E5]/30 focus:ring-2 transition-colors duration-150"
              {...register("rememberMe")}
            />
            <span className="text-[13px] leading-[18px] text-[#475569]">
              Remember me
            </span>
          </label>
          <button
            type="button"
            onClick={() =>
              setInfoNotice(
                "Password reset links are not yet enabled. Please contact support if you need help signing in."
              )
            }
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#4F46E5] hover:underline focus-visible:outline-2 focus-visible:outline-[#4F46E5] rounded-[4px]"
          >
            Forgot password?
          </button>
        </div>

        {/* Inline Backend Error or Informational Notice */}
        {authError && (
          <div
            role="alert"
            className="rounded-lg px-3 py-2 text-[13px] leading-[18px] bg-[#FFDAD6] text-[#410002]"
          >
            {authError}
          </div>
        )}

        {!authError && infoNotice && (
          <div
            role="status"
            className="rounded-lg px-3 py-2 text-[13px] leading-[18px] bg-[#E2DFFF]/60 text-[#1D00A5]"
          >
            {infoNotice}
          </div>
        )}

        {/* Primary Sign In Button */}
        <div className="pt-1 animate-field stagger-5">
          <Button
            type="submit"
            disabled={isBusy}
            className="w-full h-auto px-4 py-3 rounded-lg bg-[#4F46E5] text-white shadow-sm hover:bg-[#4F46E5]/95 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-150"
          >
            {isBusy ? (
              <>
                <Loader2
                  className="w-[18px] h-[18px] animate-spin"
                  aria-hidden="true"
                />
                <span className="text-[14px] leading-[20px] font-medium">
                  Signing In...
                </span>
              </>
            ) : (
              <>
                <span className="text-[14px] leading-[20px] font-medium">
                  Sign In
                </span>
                <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>

        {/* Divider */}
        <div className="relative flex items-center gap-3 py-1 animate-field stagger-5">
          <div className="flex-1 h-px bg-[#E2E8F0]" />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#64748B]">
            or continue with
          </span>
          <div className="flex-1 h-px bg-[#E2E8F0]" />
        </div>

        {/* Google Sign-In Button (Visual parity with Stitch; informs user OAuth is not wired) */}
        <div className="animate-field stagger-6">
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() =>
              setInfoNotice(
                "Google Sign-In is not configured on the backend yet. Please sign in with your email and password."
              )
            }
            className="w-full h-auto px-4 py-2.5 rounded-lg bg-white text-[#0F172A] border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-150"
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            <span className="text-[14px] leading-[20px] font-medium">
              Continue with Google
            </span>
          </Button>
        </div>
      </form>

      {/* Bottom Switch to Register */}
      <footer className="mt-6 pt-5 border-t border-[#E2E8F0] text-center animate-field stagger-6">
        <p className="text-[13px] leading-[18px] text-[#475569]">
          Don&apos;t have an account?{" "}
          <Link
            to="/register"
            state={location.state}
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#4F46E5] hover:underline ml-1"
          >
            Create one.
          </Link>
        </p>
      </footer>
    </AuthLayout>
  )
}

export default Login
