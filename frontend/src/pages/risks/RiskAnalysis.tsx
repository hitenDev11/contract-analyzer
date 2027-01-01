import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  SearchX,
  ShieldAlert,
  Sparkles,
} from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { RiskCard } from "../../components/risks/RiskCard"
import { RiskOverviewSection } from "../../components/risks/RiskOverviewSection"
import { cn } from "../../lib/utilis"
import { getApiErrorMessage } from "../../services/api"
import {
  analyzeContractRisks,
  getContractById,
  getContractRisks,
  getUserContracts,
} from "../../services/contract.service"
import type {
  ContractDetail,
  ContractRisksData,
  ContractSummary,
  RiskLevelFilter,
} from "../../types/contract.types"

const EMPTY_RISKS_DATA: ContractRisksData = {
  riskAnalysisStatus: "not_started",
  riskAnalyzedAt: null,
  flaggedRisks: [],
}

export default function RiskAnalysis() {
  const { contractId } = useParams<{ contractId: string }>()
  const navigate = useNavigate()

  const [contracts, setContracts] = useState<ContractSummary[]>([])
  const [selectedContract, setSelectedContract] =
    useState<ContractDetail | null>(null)
  const [risksData, setRisksData] =
    useState<ContractRisksData>(EMPTY_RISKS_DATA)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [invalidContractError, setInvalidContractError] = useState<
    string | null
  >(null)

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)
  const analyzeInFlightRef = useRef(false)

  const [severityFilter, setSeverityFilter] = useState<RiskLevelFilter>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [reloadTick, setReloadTick] = useState(0)

  // Fetch user's contracts for the contract selector
  useEffect(() => {
    let active = true

    getUserContracts({ page: 1, limit: 50, sort: "newest" })
      .then((res) => {
        if (active) {
          setContracts(res.contracts)
        }
      })
      .catch(() => {
        // Non-fatal: selector falls back to selectedContract if list fails
      })

    return () => {
      active = false
    }
  }, [])

  // Fetch selected contract details & saved risk analysis (never triggers Gemini)
  useEffect(() => {
    let active = true

    if (!contractId) {
      return () => {
        active = false
      }
    }

    Promise.all([getContractById(contractId), getContractRisks(contractId)])
      .then(([contractRes, risksRes]) => {
        if (!active) return
        setSelectedContract(contractRes.contract)
        setRisksData(risksRes.data)
        setLoadError(null)
        setInvalidContractError(null)
      })
      .catch((err) => {
        if (!active) return
        const status = (err as { response?: { status?: number } })?.response
          ?.status
        const message = getApiErrorMessage(
          err,
          "Failed to load contract risk analysis."
        )
        if (status === 400 || status === 404) {
          setInvalidContractError(message)
          setSelectedContract(null)
          setRisksData(EMPTY_RISKS_DATA)
        } else {
          setLoadError(message)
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
  }, [contractId, reloadTick])

  const handleContractSwitch = (nextContractId: string) => {
    if (!nextContractId || nextContractId === contractId) return
    setLoading(true)
    setLoadError(null)
    setInvalidContractError(null)
    setAnalyzeError(null)
    setSeverityFilter("all")
    setSearchQuery("")
    navigate(`/risks/${nextContractId}`)
  }

  const handleRetryLoad = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    setInvalidContractError(null)
    setReloadTick((prev) => prev + 1)
  }, [])

  const handleRunAnalysis = async () => {
    if (!contractId || analyzeInFlightRef.current || isAnalyzing) return

    analyzeInFlightRef.current = true
    setIsAnalyzing(true)
    setAnalyzeError(null)

    try {
      await analyzeContractRisks(contractId)
      const latestRisks = await getContractRisks(contractId)
      setRisksData(latestRisks.data)
    } catch (err) {
      setAnalyzeError(
        getApiErrorMessage(
          err,
          "Risk analysis failed. Please try again later."
        )
      )
      // Refresh saved status in case backend marked it failed
      try {
        const latestRisks = await getContractRisks(contractId)
        setRisksData(latestRisks.data)
      } catch {
        // Ignore secondary refresh error
      }
    } finally {
      analyzeInFlightRef.current = false
      setIsAnalyzing(false)
    }
  }

  const counts = useMemo(() => {
    let high = 0
    let medium = 0
    let low = 0

    for (const risk of risksData.flaggedRisks) {
      if (risk.riskLevel === "high") high += 1
      else if (risk.riskLevel === "medium") medium += 1
      else if (risk.riskLevel === "low") low += 1
    }

    return {
      total: risksData.flaggedRisks.length,
      high,
      medium,
      low,
    }
  }, [risksData.flaggedRisks])

  const filteredRisks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return risksData.flaggedRisks.filter((risk) => {
      if (severityFilter !== "all" && risk.riskLevel !== severityFilter) {
        return false
      }
      if (!query) return true

      const inSummary = risk.clauseSummary.toLowerCase().includes(query)
      const inCategory = (risk.category || "").toLowerCase().includes(query)
      const inExplanation = risk.explanation.toLowerCase().includes(query)
      const inParty = (risk.affectedParty || "").toLowerCase().includes(query)
      const inEvidence = (risk.directEvidence || []).some((e) =>
        e.toLowerCase().includes(query)
      )

      return (
        inSummary || inCategory || inExplanation || inParty || inEvidence
      )
    })
  }, [risksData.flaggedRisks, severityFilter, searchQuery])

  const selectorContracts = useMemo(() => {
    if (
      selectedContract &&
      !contracts.some((c) => c._id === selectedContract._id)
    ) {
      return [
        {
          _id: selectedContract._id,
          fileName: selectedContract.fileName,
          status: selectedContract.status,
          createdAt: selectedContract.createdAt,
          riskAnalysisStatus: risksData.riskAnalysisStatus,
          riskSummary: {
            high: counts.high,
            medium: counts.medium,
            low: counts.low,
          },
        },
        ...contracts,
      ]
    }
    return contracts
  }, [contracts, selectedContract, risksData.riskAnalysisStatus, counts])

  const latestReadyContract = contracts.find((c) => c.status === "ready")
  const effectiveStatus = isAnalyzing
    ? "processing"
    : risksData.riskAnalysisStatus
  const canRunAnalysis =
    Boolean(selectedContract) &&
    selectedContract?.status === "ready" &&
    (effectiveStatus === "not_started" || effectiveStatus === "failed") &&
    !isAnalyzing

  return (
    <AppShell
      latestReadyContractId={
        selectedContract?.status === "ready"
          ? selectedContract._id
          : (latestReadyContract?._id ?? null)
      }
    >
      <div className="flex flex-col gap-6 animate-page-fade">
        {/* Page Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="text-[24px] leading-8 tracking-[-0.4px] font-semibold text-[#0F172A]">
              Risk Analysis
            </h1>
            <p className="text-[14px] leading-5 text-[#475569] truncate">
              {selectedContract
                ? `Reviewing clause risks for ${selectedContract.fileName}`
                : "Inspect AI-flagged contract risks and supporting evidence."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {selectorContracts.length > 0 && (
              <select
                aria-label="Select contract"
                value={contractId ?? ""}
                onChange={(e) => handleContractSwitch(e.target.value)}
                disabled={isAnalyzing}
                className="w-full sm:w-auto sm:max-w-xs min-w-0 rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60 cursor-pointer"
              >
                {selectorContracts.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.fileName}
                  </option>
                ))}
              </select>
            )}

            {selectedContract?.status === "ready" && (
              <Link
                to={`/chat/${selectedContract._id}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] transition-colors duration-150 whitespace-nowrap text-[14px] font-medium"
              >
                <Sparkles
                  className="w-4 h-4 text-[#4F46E5]"
                  aria-hidden="true"
                />
                <span>Ask AI</span>
              </Link>
            )}

            {canRunAnalysis && (
              <button
                type="button"
                onClick={() => void handleRunAnalysis()}
                disabled={isAnalyzing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-[#4F46E5] text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity duration-150 whitespace-nowrap text-[14px] font-medium cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                <span>
                  {effectiveStatus === "failed"
                    ? "Retry Risk Analysis"
                    : "Run Risk Analysis"}
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 h-28 animate-pulse"
                />
              ))}
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 h-48 animate-pulse" />
          </div>
        )}

        {/* Invalid or Unavailable Contract State */}
        {!loading && (!contractId || invalidContractError) && (
          <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center flex flex-col items-center gap-3 shadow-sm">
            <div className="w-12 h-12 rounded-[12px] bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-[18px] font-semibold text-[#0F172A]">
              Contract Not Found
            </h2>
            <p className="text-[14px] text-[#475569] max-w-md">
              {invalidContractError ||
                "The requested contract could not be found or you do not have access to it."}
            </p>
            <Link
              to="/contracts"
              className="mt-2 inline-flex items-center px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium hover:opacity-95 transition-opacity duration-150"
            >
              Back to My Contracts
            </Link>
          </div>
        )}

        {/* API Request Failed State */}
        {!loading && loadError && !invalidContractError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-[12px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle
                className="w-5 h-5 text-[#BF0715] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[14px] font-medium">{loadError}</span>
            </div>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white text-[#410002] border border-[#BF0715]/20 text-[13px] font-medium hover:bg-[#F8FAFC] transition-colors duration-150 self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Contract Not Ready for Analysis */}
        {!loading &&
          !loadError &&
          !invalidContractError &&
          selectedContract &&
          selectedContract.status !== "ready" && (
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center flex flex-col items-center gap-3 shadow-sm">
              <div className="w-12 h-12 rounded-[12px] bg-[#FFDCC3] text-[#904D00] flex items-center justify-center">
                <FileText className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold text-[#0F172A]">
                {selectedContract.status === "processing"
                  ? "Contract Indexing in Progress"
                  : "Contract Processing Failed"}
              </h2>
              <p className="text-[14px] text-[#475569] max-w-md">
                {selectedContract.status === "processing"
                  ? "This contract is still being indexed. Risk analysis will be available once processing finishes."
                  : "This contract failed to process during upload and cannot be analyzed for risks."}
              </p>
              <Link
                to={`/contracts/${selectedContract._id}`}
                className="mt-2 inline-flex items-center px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] text-[14px] font-medium hover:bg-[#F1F5F9]"
              >
                View Contract Details
              </Link>
            </div>
          )}

        {/* Ready Contract Risk Analysis States */}
        {!loading &&
          !loadError &&
          !invalidContractError &&
          selectedContract?.status === "ready" && (
            <>
              {analyzeError && (
                <div
                  role="alert"
                  className="flex items-center gap-2.5 px-4 py-3 rounded-[12px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002]"
                >
                  <AlertCircle
                    className="w-5 h-5 text-[#BF0715] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-[14px] font-medium">
                    {analyzeError}
                  </span>
                </div>
              )}

              {/* Analysis In Progress State */}
              {effectiveStatus === "processing" && (
                <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-12 text-center flex flex-col items-center gap-3 shadow-sm">
                  <div className="w-12 h-12 rounded-[12px] bg-[#E2DFFF] text-[#4F46E5] flex items-center justify-center">
                    <Loader2
                      className="w-6 h-6 animate-spin"
                      aria-hidden="true"
                    />
                  </div>
                  <h2 className="text-[18px] font-semibold text-[#0F172A]">
                    Analyzing Contract Risks...
                  </h2>
                  <p className="text-[14px] text-[#475569] max-w-md">
                    ContractIQ is scanning clauses and verifying direct contract
                    evidence. This may take a moment.
                  </p>
                </div>
              )}

              {/* Not Started State */}
              {effectiveStatus === "not_started" && (
                <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-12 text-center flex flex-col items-center gap-3 shadow-sm">
                  <div className="w-12 h-12 rounded-[12px] bg-[#E2DFFF]/70 text-[#4F46E5] flex items-center justify-center">
                    <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h2 className="text-[18px] font-semibold text-[#0F172A]">
                    Risk Analysis Not Yet Run
                  </h2>
                  <p className="text-[14px] text-[#475569] max-w-md">
                    Risk analysis runs on demand. Click below to scan{" "}
                    <span className="font-medium text-[#0F172A]">
                      {selectedContract.fileName}
                    </span>{" "}
                    for high, medium, and low risk clauses.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunAnalysis()}
                    disabled={isAnalyzing}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity duration-150 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    <span>Run Risk Analysis</span>
                  </button>
                </div>
              )}

              {/* Failed State */}
              {effectiveStatus === "failed" && (
                <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-12 text-center flex flex-col items-center gap-3 shadow-sm">
                  <div className="w-12 h-12 rounded-[12px] bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h2 className="text-[18px] font-semibold text-[#0F172A]">
                    Risk Analysis Failed
                  </h2>
                  <p className="text-[14px] text-[#475569] max-w-md">
                    {analyzeError ||
                      "The previous risk analysis attempt did not complete. You can retry when ready."}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunAnalysis()}
                    disabled={isAnalyzing}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity duration-150 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Retry Risk Analysis</span>
                  </button>
                </div>
              )}

              {/* Completed State */}
              {effectiveStatus === "completed" && (
                <>
                  <RiskOverviewSection
                    totalCount={counts.total}
                    highCount={counts.high}
                    mediumCount={counts.medium}
                    lowCount={counts.low}
                    riskAnalyzedAt={risksData.riskAnalyzedAt}
                  />

                  {counts.total === 0 ? (
                    <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center flex flex-col items-center gap-3 shadow-sm">
                      <div className="w-12 h-12 rounded-[12px] bg-[#C5FFC8] text-[#006E2D] flex items-center justify-center">
                        <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <h2 className="text-[18px] font-semibold text-[#0F172A]">
                        No Flagged Risks Detected
                      </h2>
                      <p className="text-[14px] text-[#475569] max-w-md">
                        Risk analysis completed for this contract and found no
                        flagged risk clauses.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Filter & Search Toolbar */}
                      <section
                        aria-label="Filter and search risks"
                        className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {(
                            [
                              {
                                key: "all",
                                label: `All (${counts.total})`,
                              },
                              {
                                key: "high",
                                label: `High (${counts.high})`,
                              },
                              {
                                key: "medium",
                                label: `Medium (${counts.medium})`,
                              },
                              {
                                key: "low",
                                label: `Low (${counts.low})`,
                              },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.key}
                              type="button"
                              onClick={() => setSeverityFilter(tab.key)}
                              className={cn(
                                "px-3 py-1.5 rounded-[8px] text-[13px] font-medium transition-colors duration-150 cursor-pointer",
                                severityFilter === tab.key
                                  ? "bg-[#4F46E5] text-white"
                                  : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]"
                              )}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        <label className="relative flex items-center md:w-72">
                          <span className="sr-only">Search risks</span>
                          <Search
                            className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search clause, category, or explanation..."
                            className="w-full rounded-[8px] border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none"
                          />
                        </label>
                      </section>

                      {/* Risk Cards List */}
                      {filteredRisks.length === 0 ? (
                        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center flex flex-col items-center gap-3 shadow-sm">
                          <div className="w-11 h-11 rounded-[12px] bg-[#F1F5F9] text-[#475569] flex items-center justify-center">
                            <SearchX className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <p className="text-[16px] font-semibold text-[#0F172A]">
                            No matching risks found
                          </p>
                          <p className="text-[13px] text-[#475569]">
                            Try clearing your search query or switching the
                            severity filter.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSeverityFilter("all")
                              setSearchQuery("")
                            }}
                            className="mt-1 px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] text-[13px] font-medium hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            Clear filters
                          </button>
                        </div>
                      ) : (
                        <section
                          aria-label="Flagged risk clauses"
                          className="flex flex-col gap-4"
                        >
                          {filteredRisks.map((risk, idx) => (
                            <RiskCard
                              key={risk._id ?? `${risk.category}-${idx}`}
                              risk={risk}
                              index={idx}
                            />
                          ))}
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
      </div>
    </AppShell>
  )
}
