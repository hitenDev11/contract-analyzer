import { useEffect } from "react"
import { RouterProvider } from "react-router-dom"
import { useAppDispatch } from "@/hooks/redux"
import { refreshSession } from "@/store/slices/authSlice"
import { router } from "./routes/index"

// Module-level guard prevents React 19 StrictMode double-mounting from issuing
// duplicate POST /api/auth/refresh calls against single-use refresh token rotation.
let hasStartedSessionInit = false

function App() {
  const dispatch = useAppDispatch()

  useEffect(() => {
    if (hasStartedSessionInit) {
      return
    }
    hasStartedSessionInit = true
    void dispatch(refreshSession())
  }, [dispatch])

  return <RouterProvider router={router} />
}

export default App
