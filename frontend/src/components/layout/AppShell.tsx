import { useState, type ReactNode } from "react"
import { Link, NavLink, useLocation } from "react-router-dom"
import {
  FileUp,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react"

import { useAppSelector } from "../../hooks/redux"
import { useLogout } from "../../hooks/useLogout"
import { cn } from "../../lib/utilis"

interface AppShellProps {
  children: ReactNode
  latestReadyContractId?: string | null
  mainClassName?: string
}

function getInitials(name?: string | null): string {
  if (!name) return "U"
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "U"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function AppShell({
  children,
  latestReadyContractId,
  mainClassName,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const user = useAppSelector((state) => state.auth.user)
  const handleLogout = useLogout()
  const location = useLocation()

  const chatTarget = latestReadyContractId
    ? `/chat/${latestReadyContractId}`
    : "/contracts"
  const risksTarget = latestReadyContractId
    ? `/risks/${latestReadyContractId}`
    : "/contracts"

  const navItems = [
    {
      label: "Dashboard",
      to: "/",
      icon: LayoutDashboard,
      end: true,
      activeOverride: location.pathname === "/",
    },
    {
      label: "My Contracts",
      to: "/contracts",
      icon: FolderOpen,
      end: true,
      activeOverride:
        location.pathname === "/contracts" ||
        (location.pathname.startsWith("/contracts/") &&
          location.pathname !== "/contracts/upload"),
    },
    {
      label: "Upload Contract",
      to: "/contracts/upload",
      icon: FileUp,
      end: true,
      activeOverride: location.pathname === "/contracts/upload",
    },
    {
      label: "AI Contract Chat",
      to: chatTarget,
      icon: MessageSquare,
      end: false,
      activeOverride: location.pathname.startsWith("/chat/"),
    },
    {
      label: "Risk Analysis",
      to: risksTarget,
      icon: ShieldAlert,
      end: false,
      activeOverride: location.pathname.startsWith("/risks/"),
    },
  ]

  const closeMobileMenu = () => setMobileMenuOpen(false)

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
        <Link
          to="/"
          className="flex items-center gap-2.5"
          onClick={closeMobileMenu}
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#4F46E5] text-white flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
          </div>
          <span className="text-[16px] font-semibold tracking-[-0.1px] text-[#0F172A]">
            ContractIQ
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          aria-expanded={mobileMenuOpen}
          className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] text-[#475569] hover:bg-[#F1F5F9] transition-colors duration-150"
        >
          {mobileMenuOpen ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Menu className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/40 z-30 lg:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      {/* Persistent Sidebar Navigation */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 w-60 max-w-[85vw] overflow-y-auto bg-white border-r border-[#E2E8F0] p-4 z-40 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 lg:min-h-screen lg:flex-shrink-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col gap-6">
          {/* Brand Mark */}
          <Link
            to="/"
            onClick={closeMobileMenu}
            className="flex items-center gap-3 px-2 py-1"
          >
            <div className="w-9 h-9 rounded-[8px] bg-[#4F46E5] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-[16px] font-semibold tracking-[-0.1px] leading-6 text-[#0F172A]">
                ContractIQ
              </span>
              <span className="text-[12px] font-semibold tracking-[0.2px] leading-[14px] text-[#64748B]">
                Legal AI Workspace
              </span>
            </div>
          </Link>

          {/* Primary Navigation */}
          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  onClick={closeMobileMenu}
                  className={() =>
                    cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-[14px] font-medium leading-5 transition-colors duration-150",
                      item.activeOverride
                        ? "bg-[#E2DFFF]/60 text-[#1D00A5]"
                        : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                    )
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </nav>
        </div>

        {/* Bottom Account & Settings */}
        <div className="flex flex-col gap-3 pt-4 border-t border-[#E2E8F0]">
          <NavLink
            to="/profile"
            onClick={closeMobileMenu}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-[14px] font-medium leading-5 transition-colors duration-150",
                isActive
                  ? "bg-[#E2DFFF]/60 text-[#1D00A5]"
                  : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              )
            }
          >
            <Settings className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Profile &amp; Settings</span>
          </NavLink>

          <div className="flex items-center justify-between gap-2 px-2 py-2 rounded-[8px] bg-[#F1F5F9]/70">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#E2DFFF] text-[#1D00A5] flex items-center justify-center flex-shrink-0">
                <span className="text-[12px] font-medium">
                  {getInitials(user?.name)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium leading-4 text-[#0F172A] truncate">
                  {user?.name || "Account"}
                </p>
                <p className="text-[12px] leading-4 text-[#475569] truncate">
                  {user?.email || ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              aria-label="Logout"
              className="p-1.5 rounded-[6px] text-[#64748B] hover:text-[#BF0715] hover:bg-white transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={cn("flex-1 min-w-0 p-4 sm:p-6 lg:p-8", mainClassName)}>
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  )
}
