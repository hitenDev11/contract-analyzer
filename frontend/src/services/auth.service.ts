import api, { executeSingleFlightRefresh } from "./api"
import type {
  AuthResponse,
  CurrentUserResponse,
  LoginRequest,
  LogoutResponse,
  RefreshTokenResponse,
  RegisterRequest,
  User,
} from "@/types/auth.types"

export const register = async (
  payload: RegisterRequest
): Promise<AuthResponse> => {
  const { data } = await api.post<AuthResponse>("/auth/register", payload)
  return data
}

export const login = async (payload: LoginRequest): Promise<AuthResponse> => {
  const { data } = await api.post<AuthResponse>("/auth/login", payload)
  return data
}

export const refreshAccessToken = async (): Promise<RefreshTokenResponse> => {
  return executeSingleFlightRefresh()
}

export const logout = async (): Promise<LogoutResponse> => {
  const { data } = await api.post<LogoutResponse>("/auth/logout")
  return data
}

export const getCurrentUser = async (): Promise<User> => {
  const { data } = await api.get<CurrentUserResponse>("/users/get")
  return data.user
}

export const authService = {
  register,
  login,
  refreshAccessToken,
  logout,
  getCurrentUser,
}

export default authService
