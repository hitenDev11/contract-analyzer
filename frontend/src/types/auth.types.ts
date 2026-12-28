export interface User {
  _id: string
  name: string
  email: string
  createdAt?: string
  updatedAt?: string
}

export interface RegisterRequest {
  name: string
  email: string
  password: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface AuthResponse {
  success: boolean
  message: string
  accessToken: string
  user: User
}

export interface RefreshTokenResponse {
  success: boolean
  accessToken: string
}

export interface CurrentUserResponse {
  success: boolean
  user: User
}

export interface LogoutResponse {
  success: boolean
  message: string
}

export interface ApiErrorResponse {
  error: string
  retryAfterSeconds?: number
}
