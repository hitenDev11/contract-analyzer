import type { ReactNode } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { AuthLoadingScreen } from "@/components/layout/AuthLoadingScreen"
import { useAppSelector } from "@/hooks/redux"

interface ProtectedRouteProps {
  children?: ReactNode
}

/**
 * Guards authenticated routes.
 * - Shows a loading screen while initial refreshSession() is running.
 * - Redirects unauthenticated visitors to `/login`, preserving the target URL in `state.from`.
 * - Renders nested routes or explicit children when authenticated.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const location = useLocation()
  const { isAuthenticated, isInitializing } = useAppSelector(
    (state) => state.auth
  )

  if (isInitializing) {
    return <AuthLoadingScreen />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return children ? <>{children}</> : <Outlet />
}
