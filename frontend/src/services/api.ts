import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios"
import type { ApiErrorResponse, RefreshTokenResponse } from "@/types/auth.types"

const API_BASE_URL = "http://192.168.29.15:5000/api"

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

interface AuthBridgeHandlers {
  getAccessToken: () => string | null
  onTokenRefreshed: (accessToken: string) => void
  onAuthFailure: () => void
}

let authHandlers: AuthBridgeHandlers | null = null
let refreshPromise: Promise<RefreshTokenResponse> | null = null

const NO_REFRESH_PATHS = ["/auth/login", "/auth/register", "/auth/refresh"]

const shouldSkipRefresh = (url?: string): boolean => {
  if (!url) return false
  return NO_REFRESH_PATHS.some((path) => url.includes(path))
}

/**
 * Connects Redux store token getters/actions to Axios without introducing
 * a circular module import between `services/api` and `store`.
 */
export const registerAuthHandlers = (handlers: AuthBridgeHandlers): void => {
  authHandlers = handlers
}

export const getApiErrorMessage = (
  error: unknown,
  fallback = "An unexpected error occurred."
): string => {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const serverError = error.response?.data?.error
    if (typeof serverError === "string" && serverError.trim().length > 0) {
      return serverError
    }
    if (error.message) {
      return error.message
    }
  } else if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}

// Separate Axios instance without interceptors so refresh calls never recurse
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
})

/**
 * Executes a single-flight POST /auth/refresh request using the HttpOnly cookie.
 * Concurrent callers await the same in-flight promise so refresh token rotation
 * on the backend is never triggered twice with the same token.
 */
export const executeSingleFlightRefresh = (): Promise<RefreshTokenResponse> => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<RefreshTokenResponse>("/auth/refresh")
      .then((response) => {
        const data = response.data
        authHandlers?.onTokenRefreshed(data.accessToken)
        return data
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
})

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.data instanceof FormData) {
      config.headers.delete("Content-Type")
    }

    const token = authHandlers?.getAccessToken() ?? null
    if (token && !shouldSkipRefresh(config.url)) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
) 

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined

    if (
      !originalRequest ||
      error.response?.status !== 401 ||
      originalRequest._retry ||
      shouldSkipRefresh(originalRequest.url)
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      const { accessToken } = await executeSingleFlightRefresh()
      originalRequest.headers.Authorization = `Bearer ${accessToken}`
      return api(originalRequest)
    } catch (refreshError) {
      authHandlers?.onAuthFailure()
      return Promise.reject(refreshError)
    }
  }
)

export default api
