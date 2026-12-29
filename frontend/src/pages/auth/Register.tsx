import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { z } from "zod"
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  User,
} from "lucide-react"
import { AuthLayout } from "@/components/layout/AuthLayout"
import { Button } from "@/components/ui/button"
import { useAppDispatch, useAppSelector } from "@/hooks/redux"
import { clearAuthError, registerUser } from "@/store/slices/authSlice"
import { getPostAuthRedirectPath } from "@/utils/authRedirect"
import { createZodResolver } from "@/utils/zodResolver"

const registerSchema = z
  .object({
    name: z.string().trim().min(1, "Full name is required."),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required.")
      .email("Please provide a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .max(128, "Password cannot exceed 128 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
    termsAccepted: z.boolean().refine((checked) => checked, {
      message: "Please accept the Terms and Conditions to create your account.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match. Please re-enter to continue.",
  })

type RegisterFormValues = z.infer<typeof registerSchema>

const RegisterIllustration = () => (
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
              Vendor_SaaS_Agreement.pdf
            </p>
            <p className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B]">
              24 pages · RAG indexed in 3.2s
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#9CF2E8] text-[#00201D] shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold">
            Analyzed
          </span>
        </span>
      </div>

      {/* Highlighted AI Q&A Snippet */}
      <div className="mt-3.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[12px] leading-[16px] font-medium text-[#4F46E5]">
            AI Contract Chat · Direct Evidence
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E2DFFF] text-[#1D00A5]">
            <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold tabular-nums">
              98% Match
            </span>
          </span>
        </div>
        <div className="rounded-lg bg-[#F1F5F9]/80 border border-[#E2E8F0] p-3">
          <p className="text-[13px] leading-[18px] text-[#475569] text-pretty">
            &ldquo;Service Credits issued under Exhibit B shall not exceed ten
            percent (10%) of the Monthly Recurring Fee.&rdquo;
          </p>
        </div>
      </div>
    </div>

    {/* Secondary Floating Cards Row */}
    <div className="grid grid-cols-2 gap-3.5 relative z-10">
      <div className="animate-float-delayed bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 shadow-sm flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <ShieldAlert
            className="w-4 h-4 text-[#904D00]"
            aria-hidden="true"
          />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#904D00]">
            Medium Risk
          </span>
        </div>
        <p className="text-[13px] leading-[18px] text-[#0F172A]">
          SLA credits capped as sole remedy
        </p>
        <span className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B]">
          Exhibit B · Sec 2.4
        </span>
      </div>

      <div
        className="animate-float-slow bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 shadow-sm flex flex-col gap-1.5"
        style={{ animationDelay: "0.7s" }}
      >
        <div className="flex items-center gap-1.5">
          <BadgeCheck
            className="w-4 h-4 text-[#006A63]"
            aria-hidden="true"
          />
          <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#006A63]">
            Standard Clause
          </span>
        </div>
        <p className="text-[13px] leading-[18px] text-[#0F172A]">
          Delaware governing law &amp; venue
        </p>
        <span className="font-mono text-[12px] leading-[16px] font-medium text-[#64748B]">
          Sec 14.1 · Page 16
        </span>
      </div>
    </div>
  </div>
)

const Register = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const { loading, error: authError, isAuthenticated } = useAppSelector(
    (state) => state.auth
  )

  const redirectTo = getPostAuthRedirectPath(location.state)

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: createZodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      termsAccepted: false,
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

  const onSubmit = async (values: RegisterFormValues) => {
    dispatch(clearAuthError())

    const result = await dispatch(
      registerUser({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      })
    )

    if (registerUser.fulfilled.match(result)) {
      navigate(redirectTo, { replace: true })
    }
  }

  const isBusy = loading || isSubmitting

  return (
    <AuthLayout
      subtitle="Upload PDF agreements, ask natural-language questions with verifiable citations, and spot high-risk clauses before you sign."
      illustration={<RegisterIllustration />}
    >
      {/* Form Header */}
      <header className="flex flex-col gap-1.5 mb-6 animate-field stagger-1">
        <h2 className="text-[24px] leading-[32px] tracking-[-0.4px] font-semibold text-[#0F172A]">
          Create Your Account
        </h2>
        <p className="text-[14px] leading-[20px] text-[#475569] text-pretty">
          Start understanding your contracts with intelligent AI-powered
          analysis.
        </p>
      </header>

      {/* Register Form */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
        noValidate
      >
        {/* Full Name Input */}
        <div className="flex flex-col gap-1.5 animate-field stagger-2">
          <label
            htmlFor="register-name"
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#0F172A]"
          >
            Full name
          </label>
          <div className="relative flex items-center">
            <User
              aria-hidden="true"
              className="w-[18px] h-[18px] text-[#64748B] absolute left-3.5 pointer-events-none"
            />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Enter you name"
              aria-invalid={Boolean(errors.name)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-3.5 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("name", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
                },
              })}
            />
          </div>
          {errors.name && (
            <p className="text-[12px] leading-[16px] text-[#BF0715]" role="alert">
              {errors.name.message}
            </p>
          )}
        </div>

        {/* Email Address Input */}
        <div className="flex flex-col gap-1.5 animate-field stagger-3">
          <label
            htmlFor="register-email"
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
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="Enter you email"
              aria-invalid={Boolean(errors.email)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-3.5 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("email", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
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
        <div className="flex flex-col gap-1.5 animate-field stagger-4">
          <label
            htmlFor="register-password"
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
              id="register-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              aria-invalid={Boolean(errors.password)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-11 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("password", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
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

        {/* Confirm Password Input with Show/Hide Toggle */}
        <div className="flex flex-col gap-1.5 animate-field stagger-5">
          <label
            htmlFor="register-confirm-password"
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#0F172A]"
          >
            Confirm password
          </label>
          <div className="relative flex items-center">
            <Lock
              aria-hidden="true"
              className="w-[18px] h-[18px] text-[#64748B] absolute left-3.5 pointer-events-none"
            />
            <input
              id="register-confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(errors.confirmPassword)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-10 pr-11 py-2.5 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150 disabled:opacity-60 aria-invalid:border-[#BF0715]"
              {...register("confirmPassword", {
                onChange: () => {
                  if (authError) dispatch(clearAuthError())
                },
              })}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              aria-pressed={showConfirmPassword}
              className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-[#4F46E5] transition-colors duration-150"
            >
              {showConfirmPassword ? (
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
          {errors.confirmPassword && (
            <p className="text-[12px] leading-[16px] text-[#BF0715]" role="alert">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        {/* Terms and Conditions Checkbox */}
        <div className="pt-0.5 animate-field stagger-6 flex flex-col gap-1.5">
          <label className="inline-flex items-start gap-2.5 cursor-pointer select-none">
            <input
              id="terms-checkbox"
              type="checkbox"
              disabled={isBusy}
              className="mt-0.5 w-4 h-4 rounded-[4px] border-[#E2E8F0] accent-[#4F46E5] focus:ring-[#4F46E5]/30 focus:ring-2 transition-colors duration-150"
              {...register("termsAccepted")}
            />
            <span className="text-[13px] leading-[18px] text-[#475569] text-pretty">
              I agree to the{" "}
              <a
                href="#terms"
                onClick={(e) => e.preventDefault()}
                className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#4F46E5] hover:underline"
              >
                Terms and Conditions
              </a>{" "}
              and{" "}
              <a
                href="#privacy"
                onClick={(e) => e.preventDefault()}
                className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#4F46E5] hover:underline"
              >
                Privacy Policy
              </a>
              .
            </span>
          </label>
          {errors.termsAccepted && (
            <p className="text-[12px] leading-[16px] text-[#BF0715]" role="alert">
              {errors.termsAccepted.message}
            </p>
          )}
        </div>

        {/* Backend Error Banner */}
        {authError && (
          <div
            role="alert"
            className="rounded-lg px-3 py-2 text-[13px] leading-[18px] bg-[#FFDAD6] text-[#410002]"
          >
            {authError}
          </div>
        )}

        {/* Primary Create Account Button */}
        <div className="pt-1 animate-field stagger-7">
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
                  Creating Account...
                </span>
              </>
            ) : (
              <>
                <span className="text-[14px] leading-[20px] font-medium">
                  Create Account
                </span>
                <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Bottom Switch to Login */}
      <footer className="mt-6 pt-5 border-t border-[#E2E8F0] text-center animate-field stagger-7">
        <p className="text-[13px] leading-[18px] text-[#475569]">
          Already have an account?{" "}
          <Link
            to="/login"
            state={location.state}
            className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#4F46E5] hover:underline ml-1"
          >
            Sign in.
          </Link>
        </p>
      </footer>
    </AuthLayout>
  )
}

export default Register
