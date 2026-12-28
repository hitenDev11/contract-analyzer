import { configureStore } from "@reduxjs/toolkit"
import { registerAuthHandlers } from "@/services/api"
import authReducer, {
  clearAuthState,
  setAccessToken,
} from "./slices/authSlice"

export const store = configureStore({
  reducer: {
    auth: authReducer,
  },
})

registerAuthHandlers({
  getAccessToken: () => store.getState().auth.accessToken,
  onTokenRefreshed: (accessToken) => {
    store.dispatch(setAccessToken(accessToken))
  },
  onAuthFailure: () => {
    store.dispatch(clearAuthState())
  },
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
