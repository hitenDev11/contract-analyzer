import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  RefreshCw,
  Sparkles,
} from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { MetricCard } from "../../components/dashboard/MetricCard"
import { RecentContractsTable } from "../../components/dashboard/RecentContractsTable"
import { useAppSelector } from "../../hooks/redux"
import { getApiErrorMessage } from "../../services/api"
import { getDashboardMetrics } from "../../services/contract.service"
import type { DashboardMetrics } from "../../types/contract.types"

const INITIAL_METRICS: DashboardMetrics = {
  totalContracts: 0,
  readyContracts: 0,
  processingContracts: 0,
  totalHighRiskClauses: 0,
  recentContracts: [],
}

function getFirstName(fullName?: string | null): string {
  if (!fullName) return "there"
  const first = fullName.trim().split(/\s+/)[0]
  return first || "there"
}

export default function Dashboard() {
  const user = useAppSelector((state) => state.auth.user)
  const [metrics, setMetrics] = useState<DashboardMetrics>(INITIAL_METRICS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDashboardData = useCallback(async () => {
    try {
      const data = await getDashboardMetrics()
      setMetrics(data)
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load dashboard data."))
    } finally {
      setLoading(false)
    }
  }, [])

  const handleRetry = useCallback(() => {
    setLoading(true)
    setError(null)
    void fetchDashboardData()
  }, [fetchDashboardData])

  useEffect(() => {
    let active = true

    getDashboardMetrics()
      .then((data) => {
        if (active) {
          setMetrics(data)
        }
      })
      .catch((err) => {
        if (active) {
          setError(getApiErrorMessage(err, "Failed to load dashboard data."))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  const latestReadyContract = metrics.recentContracts.find(
    (contract) => contract.status === "ready"
  )
  const askAiTarget = latestReadyContract
    ? `/chat/${latestReadyContract._id}`
    : "/contracts"

  const readyPercentage =
    metrics.totalContracts > 0
      ? ((metrics.readyContracts / metrics.totalContracts) * 100).toFixed(1)
      : "0.0"

  return (
    <AppShell latestReadyContractId={latestReadyContract?._id ?? null}>
      <div className="flex flex-col gap-5 sm:gap-8 animate-page-fade">
        {/* Welcome Section & Quick Actions */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="text-[22px] sm:text-[24px] leading-7 sm:leading-8 tracking-[-0.4px] font-semibold text-[#0F172A] text-balance">
              Welcome back, {getFirstName(user?.name)}
            </h1>
            <p className="text-[13px] sm:text-[14px] leading-5 text-[#475569] text-pretty">
              Monitor contract risk exposure, review AI-extracted clauses, and
              query your document repository.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 flex-shrink-0">
            <Link
              to={askAiTarget}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-[#4F46E5] transition-colors duration-150 whitespace-nowrap text-[14px] font-medium leading-5"
            >
              <Sparkles
                className="w-[18px] h-[18px] text-[#4F46E5]"
                aria-hidden="true"
              />
              <span>Ask AI</span>
            </Link>
            <Link
              to="/contracts/upload"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white shadow-sm hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] transition-opacity duration-150 whitespace-nowrap text-[14px] font-medium leading-5"
            >
              <FileUp className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Upload Contract</span>
            </Link>
          </div>
        </header>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-[12px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="w-5 h-5 text-[#BF0715] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[14px] font-medium">{error}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white text-[#410002] border border-[#BF0715]/20 text-[13px] font-medium hover:bg-[#F8FAFC] transition-colors duration-150 self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Key Metrics Grid */}
        <section
          aria-label="Contract metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-6 items-stretch"
        >
          <MetricCard
            title="Total Uploaded Contracts"
            value={metrics.totalContracts}
            icon={<FileText className="w-5 h-5" aria-hidden="true" />}
            iconContainerClassName="bg-[#E2DFFF]/50 text-[#4F46E5]"
            metaText="View repository"
            metaClassName="text-[#4F46E5]"
            metaLinkTo="/contracts"
            loading={loading}
          />

          <MetricCard
            title="Ready Contracts"
            value={metrics.readyContracts}
            icon={<CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
            iconContainerClassName="bg-[#9CF2E8]/60 text-[#006A63]"
            metaText={`${readyPercentage}% indexed`}
            metaClassName="text-[#475569]"
            loading={loading}
          />

          <MetricCard
            title="Processing Contracts"
            value={metrics.processingContracts}
            icon={<Clock className="w-5 h-5" aria-hidden="true" />}
            iconContainerClassName="bg-[#FFDCC3] text-[#904D00]"
            metaText={
              metrics.processingContracts === 0
                ? "All caught up"
                : "In embedding pipeline"
            }
            metaClassName={
              metrics.processingContracts === 0
                ? "text-[#006E2D]"
                : "text-[#904D00]"
            }
            loading={loading}
          />

          <MetricCard
            title="High-Risk Clauses Detected"
            value={metrics.totalHighRiskClauses}
            icon={<AlertTriangle className="w-5 h-5" aria-hidden="true" />}
            iconContainerClassName="bg-[#FFDAD6] text-[#BF0715]"
            metaText={
              metrics.totalHighRiskClauses > 0
                ? "Review findings"
                : "Across analyzed contracts"
            }
            metaClassName={
              metrics.totalHighRiskClauses > 0
                ? "text-[#BF0715]"
                : "text-[#475569]"
            }
            metaLinkTo={
              metrics.totalHighRiskClauses > 0
                ? latestReadyContract
                  ? `/risks/${latestReadyContract._id}`
                  : "/contracts"
                : undefined
            }
            loading={loading}
          />
        </section>

        {/* Recent Contracts Table */}
        <RecentContractsTable
          contracts={metrics.recentContracts}
          loading={loading}
        />
      </div>
    </AppShell>
  )
}
