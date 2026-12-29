import { createBrowserRouter } from "react-router-dom"

import { ProtectedRoute } from "./ProtectedRoute"
import { PublicRoute } from "./PublicRoute"
import Login from "../pages/auth/Login"
import Register from "../pages/auth/Register"
import Dashboard from "../pages/dashboard/Dashboard"
import Contracts from "../pages/contracts/Contract"
import UploadContract from "../pages/contracts/UploadContract"
import ContractDetails from "../pages/contracts/ContractDetails"
import ContractChat from "../pages/chat/ContractChat"
import RiskAnalysis from "../pages/risks/RiskAnalysis"
import Profile from "../pages/profile/Profile"

export const router = createBrowserRouter([
  {
    element: <PublicRoute />,
    children: [
      {
        path: "/login",
        element: <Login />,
      },
      {
        path: "/register",
        element: <Register />,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        element: <Dashboard />,
      },
      {
        path: "/contracts",
        element: <Contracts />,
      },
      {
        path: "/contracts/upload",
        element: <UploadContract />,
      },
      {
        path: "/contracts/:contractId",
        element: <ContractDetails />,
      },
      {
        path: "/chat/:contractId",
        element: <ContractChat />,
      },
      {
        path: "/risks/:contractId",
        element: <RiskAnalysis />,
      },
      {
        path: "/profile",
        element: <Profile />,
      },
    ],
  },
])
