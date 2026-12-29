import type { ReactNode } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { AuthLoadingScreen } from "@/components/layout/AuthLoadingScreen"
import { useAppSelector } from "@/hooks/redux"
import { getPostAuthRedirectPath } from "@/utils/authRedirect"

interface PublicRouteProps {
  children?: ReactNode
}

/**
 * Wraps public authentication routes (`/login`, `/register`).
 * - Waits for initial session verification so no premature redirect occurs.
 * - Redirects already-authenticated users to their intended destination or `/`.
 */
export function PublicRoute({ children }: PublicRouteProps) {
  const location = useLocation()
  const { isAuthenticated, isInitializing } = useAppSelector(
    (state) => state.auth
  )

  if (isInitializing) {
    return <AuthLoadingScreen />
  }

  if (isAuthenticated) {
    const redirectTo = getPostAuthRedirectPath(location.state)
    return <Navigate to={redirectTo} replace />
  }

  return children ? <>{children}</> : <Outlet />
}
