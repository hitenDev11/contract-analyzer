import { useCallback, useEffect, useState } from "react"
import { AlertCircle, RefreshCw } from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { AccountActions } from "../../components/profile/AccountActions"
import { AccountSecurity } from "../../components/profile/AccountSecurity"
import { PersonalInformation } from "../../components/profile/PersonalInformation"
import { ProfileOverview } from "../../components/profile/ProfileOverview"
import { useAppDispatch, useAppSelector } from "../../hooks/redux"
import { useLogout } from "../../hooks/useLogout"
import { fetchCurrentUser } from "../../store/slices/authSlice"

export default function Profile() {
  const dispatch = useAppDispatch()
  const handleLogout = useLogout()
  const { user, isAuthenticated } = useAppSelector((state) => state.auth)

  const needsProfileFetch = !user || !user.createdAt
  const [profileLoading, setProfileLoading] = useState(needsProfileFetch)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  useEffect(() => {
    if (!needsProfileFetch) return

    let active = true

    dispatch(fetchCurrentUser())
      .unwrap()
      .then(() => {
        if (active) {
          setProfileError(null)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setProfileError(
            typeof err === "string"
              ? err
              : "Failed to load profile information."
          )
        }
      })
      .finally(() => {
        if (active) {
          setProfileLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [dispatch, needsProfileFetch, retryTick])

  const handleRetryProfile = useCallback(() => {
    setProfileLoading(true)
    setProfileError(null)
    setRetryTick((prev) => prev + 1)
  }, [])

  const onLogoutClick = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    setLogoutError(null)
    try {
      await handleLogout()
    } catch {
      setLogoutError("Unable to sign out right now. Please try again.")
      setIsLoggingOut(false)
    }
  }

  return (
    <AppShell mainClassName="bg-[#F1F5F9]">
      <div className="max-w-4xl mx-auto flex flex-col gap-6 animate-page-fade">
        {/* Page Header */}
        <header className="flex flex-col gap-1">
          <h1 className="text-[24px] leading-8 tracking-[-0.4px] font-semibold text-[#0F172A]">
            Profile &amp; Settings
          </h1>
          <p className="text-[14px] leading-5 text-[#475569]">
            Manage your personal information and account security.
          </p>
        </header>

        {/* Loading State */}
        {profileLoading && !user && (
          <div className="flex flex-col gap-6">
            <div className="bg-white border border-[#CBD5E1] rounded-[12px] p-6 h-28 shadow-[0_2px_6px_rgba(15,23,42,0.05)] animate-pulse" />
            <div className="bg-white border border-[#CBD5E1] rounded-[12px] p-6 h-52 shadow-[0_2px_6px_rgba(15,23,42,0.05)] animate-pulse" />
          </div>
        )}

        {/* API Error State */}
        {profileError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-[12px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="w-5 h-5 text-[#BF0715] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[14px] font-medium">{profileError}</span>
            </div>
            <button
              type="button"
              onClick={handleRetryProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white text-[#410002] border border-[#BF0715]/20 text-[13px] font-medium hover:bg-[#F8FAFC] self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Missing Profile State */}
        {!profileLoading && !profileError && !user && (
          <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-8 text-center flex flex-col items-center gap-3 shadow-sm">
            <AlertCircle
              className="w-7 h-7 text-[#904D00]"
              aria-hidden="true"
            />
            <p className="text-[15px] font-semibold text-[#0F172A]">
              Profile information is unavailable
            </p>
            <button
              type="button"
              onClick={handleRetryProfile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload Profile</span>
            </button>
          </div>
        )}

        {/* Profile Sections */}
        {user && (
          <>
            <ProfileOverview
              name={user.name}
              email={user.email}
              isAuthenticated={isAuthenticated}
            />

            <PersonalInformation
              name={user.name}
              email={user.email}
              createdAt={user.createdAt}
            />

            <AccountSecurity isAuthenticated={isAuthenticated} />

            <AccountActions
              isLoggingOut={isLoggingOut}
              logoutError={logoutError}
              onLogout={() => void onLogoutClick()}
            />
          </>
        )}
      </div>
    </AppShell>
  )
}
