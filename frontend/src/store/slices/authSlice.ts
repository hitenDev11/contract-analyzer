import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit"
import { getApiErrorMessage } from "@/services/api"
import { authService } from "@/services/auth.service"
import type {
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  User,
} from "@/types/auth.types"

export interface AuthState {
  user: User | null
  accessToken: string | null
  isAuthenticated: boolean
  isInitializing: boolean
  loading: boolean
  error: string | null
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitializing: true,
  loading: false,
  error: null,
}

export const registerUser = createAsyncThunk<
  AuthResponse,
  RegisterRequest,
  { rejectValue: string }
>("auth/registerUser", async (payload, { rejectWithValue }) => {
  try {
    return await authService.register(payload)
  } catch (error) {
    return rejectWithValue(
      getApiErrorMessage(error, "Registration failed. Please try again.")
    )
  }
})

export const loginUser = createAsyncThunk<
  AuthResponse,
  LoginRequest,
  { rejectValue: string }
>("auth/loginUser", async (payload, { rejectWithValue }) => {
  try {
    return await authService.login(payload)
  } catch (error) {
    return rejectWithValue(
      getApiErrorMessage(error, "Login failed. Please check your credentials.")
    )
  }
})

export const fetchCurrentUser = createAsyncThunk<
  User,
  void,
  { rejectValue: string }
>("auth/fetchCurrentUser", async (_arg, { rejectWithValue }) => {
  try {
    return await authService.getCurrentUser()
  } catch (error) {
    return rejectWithValue(
      getApiErrorMessage(error, "Unable to fetch authenticated user.")
    )
  }
})

/**
 * Restores an authenticated session on page reload using the HttpOnly refresh cookie.
 * Updates accessToken in memory and fetches the user profile via /api/users/get.
 */
export const refreshSession = createAsyncThunk<
  { accessToken: string; user: User },
  void,
  { rejectValue: string }
>("auth/refreshSession", async (_arg, { dispatch, rejectWithValue }) => {
  try {
    const { accessToken } = await authService.refreshAccessToken()
    // Store token before calling getCurrentUser so Axios attaches the Bearer header
    dispatch(setAccessToken(accessToken))
    const user = await authService.getCurrentUser()
    return { accessToken, user }
  } catch (error) {
    return rejectWithValue(
      getApiErrorMessage(error, "Session has expired. Please log in again.")
    )
  }
})

export const logoutUser = createAsyncThunk<void, void>(
  "auth/logoutUser",
  async () => {
    try {
      await authService.logout()
    } catch {
      // Clear local auth state even if server session was already expired or revoked
    }
  }
)

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials: (
      state,
      action: PayloadAction<{ user: User; accessToken: string }>
    ) => {
      state.user = action.payload.user
      state.accessToken = action.payload.accessToken
      state.isAuthenticated = true
      state.isInitializing = false
      state.error = null
    },
    setAccessToken: (state, action: PayloadAction<string | null>) => {
      state.accessToken = action.payload
      state.isAuthenticated = Boolean(action.payload)
    },
    clearAuthState: (state) => {
      state.user = null
      state.accessToken = null
      state.isAuthenticated = false
      state.isInitializing = false
      state.loading = false
      state.error = null
    },
    clearAuthError: (state) => {
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      // Register
      .addCase(registerUser.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.isAuthenticated = true
        state.isInitializing = false
        state.error = null
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload ?? "Registration failed."
      })

      // Login
      .addCase(loginUser.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.isAuthenticated = true
        state.isInitializing = false
        state.error = null
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload ?? "Login failed."
      })

      // Fetch current user
      .addCase(fetchCurrentUser.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload
        state.isAuthenticated = true
        state.error = null
      })
      .addCase(fetchCurrentUser.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload ?? "Unable to fetch user profile."
      })

      // Refresh session (bootstrap / cookie restore)
      .addCase(refreshSession.pending, (state) => {
        state.isInitializing = true
        state.loading = true
        state.error = null
      })
      .addCase(refreshSession.fulfilled, (state, action) => {
        state.loading = false
        state.isInitializing = false
        state.user = action.payload.user
        state.accessToken = action.payload.accessToken
        state.isAuthenticated = true
        state.error = null
      })
      .addCase(refreshSession.rejected, (state) => {
        state.loading = false
        state.isInitializing = false
        state.user = null
        state.accessToken = null
        state.isAuthenticated = false
      })

      // Logout
      .addCase(logoutUser.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.loading = false
        state.isInitializing = false
        state.user = null
        state.accessToken = null
        state.isAuthenticated = false
        state.error = null
      })
  },
})

export const {
  setCredentials,
  setAccessToken,
  clearAuthState,
  clearAuthError,
} = authSlice.actions

export default authSlice.reducer
