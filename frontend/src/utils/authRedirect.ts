interface StoredLocation {
  pathname?: string
  search?: string
  hash?: string
}

interface AuthLocationState {
  from?: StoredLocation
}

const AUTH_ROUTES = new Set(["/login", "/register"])

/**
 * Extracts a safe, in-app redirect path from React Router `location.state.from`.
 * Prevents open redirects and redirect loops back to `/login` or `/register`.
 */
export const getPostAuthRedirectPath = (state: unknown): string => {
  if (!state || typeof state !== "object" || !("from" in state)) {
    return "/"
  }

  const from = (state as AuthLocationState).from
  if (!from || typeof from.pathname !== "string") {
    return "/"
  }

  const { pathname, search = "", hash = "" } = from

  // Reject protocol-relative ("//evil.com") or non-leading-slash paths
  if (!pathname.startsWith("/") || pathname.startsWith("//")) {
    return "/"
  }

  if (AUTH_ROUTES.has(pathname)) {
    return "/"
  }

  return `${pathname}${search}${hash}`
}
