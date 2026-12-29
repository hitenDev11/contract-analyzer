import { useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { useAppDispatch } from "@/hooks/redux"
import { logoutUser } from "@/store/slices/authSlice"

/**
 * Revokes the backend session via POST /api/auth/logout, clears Redux auth state,
 * and redirects cleanly to `/login`.
 */
export const useLogout = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  return useCallback(async () => {
    await dispatch(logoutUser())
    navigate("/login", { replace: true, state: null })
  }, [dispatch, navigate])
}
