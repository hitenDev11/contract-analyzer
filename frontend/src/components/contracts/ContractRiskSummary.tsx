import { Link } from "react-router-dom"
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react"

import { FlaggedClauseCard } from "./FlaggedClauseCard"
import type {
  ContractRiskSummary as RiskCounts,
  ContractStatus,
  FlaggedRisk,
  RiskAnalysisStatus,
} from "../../types/contract.types"

interface ContractRiskSummaryProps {
  contractId: string
  contractStatus: ContractStatus
  riskAnalysisStatus: RiskAnalysisStatus
  riskCounts: RiskCounts
  flaggedRisks: FlaggedRisk[]
  isAnalyzing: boolean
  analyzeError: string | null
  onAnalyze: () => void
}

const SEVERITY_PRIORITY: Record<FlaggedRisk["riskLevel"], number> = {
  high: 0,
  medium: 1,
  low: 2,
}

export function ContractRiskSummary({
  contractId,
  contractStatus,
  riskAnalysisStatus,
  riskCounts,
  flaggedRisks,
  isAnalyzing,
  analyzeError,
  onAnalyze,
}: ContractRiskSummaryProps) {
  const totalRisks = riskCounts.high + riskCounts.medium + riskCounts.low
  const effectiveStatus = isAnalyzing ? "processing" : riskAnalysisStatus
  const isContractReady = contractStatus === "ready"

  const topFlaggedClauses = [...flaggedRisks]
    .sort(
      (a, b) =>
        (SEVERITY_PRIORITY[a.riskLevel] ?? 3) -
        (SEVERITY_PRIORITY[b.riskLevel] ?? 3)
    )
    .slice(0, 3)

  return (
    <section
      aria-label="Risk summary"
      className="bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-6 shadow-sm flex flex-col gap-4 sm:gap-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
          Risk Summary
        </h2>
        {isContractReady && (
          <Link
            to={`/risks/${contractId}`}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4F46E5] hover:underline"
          >
            <span>View full risk report</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {analyzeError && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-[8px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002] text-[13px] font-medium"
        >
          <AlertCircle className="w-4 h-4 text-[#BF0715] shrink-0" aria-hidden="true" />
          <span>{analyzeError}</span>
        </div>
      )}

      {!isContractReady ? (
        <div className="rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center flex flex-col items-center gap-2">
          <p className="text-[15px] font-semibold text-[#0F172A]">
            {contractStatus === "processing"
              ? "Contract indexing in progress"
              : "Contract processing failed"}
          </p>
          <p className="text-[13px] text-[#475569] max-w-md">
            {contractStatus === "processing"
              ? "Risk analysis can be run once PDF indexing finishes."
              : "Risk analysis is unavailable because document processing failed."}
          </p>
        </div>
      ) : effectiveStatus === "processing" ? (
        <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center flex flex-col items-center gap-3">
          <Loader2
            className="w-7 h-7 animate-spin text-[#4F46E5]"
            aria-hidden="true"
          />
          <p className="text-[15px] font-semibold text-[#0F172A]">
            Running Risk Analysis...
          </p>
          <p className="text-[13px] text-[#475569] max-w-md">
            Scanning clauses for potential legal and commercial risks.
          </p>
        </div>
      ) : effectiveStatus === "not_started" ? (
        <div className="rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#E2DFFF]/70 text-[#1D00A5] flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-[15px] font-semibold text-[#0F172A]">
            Risk analysis has not been run yet
          </p>
          <p className="text-[13px] text-[#475569] max-w-md">
            Run on-demand risk analysis to extract high, medium, and low-risk
            clauses with supporting contract evidence.
          </p>
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#4F46E5] text-white text-[13px] font-medium hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            <span>Analyze Risks</span>
          </button>
        </div>
      ) : effectiveStatus === "failed" ? (
        <div className="rounded-[8px] border border-[#BF0715]/20 bg-[#FFDAD6]/30 p-8 text-center flex flex-col items-center gap-3">
          <AlertCircle className="w-7 h-7 text-[#BF0715]" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-[#0F172A]">
            Risk Analysis Failed
          </p>
          <p className="text-[13px] text-[#475569] max-w-md">
            {analyzeError ||
              "The last risk analysis attempt failed. You can retry below."}
          </p>
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#4F46E5] text-white text-[13px] font-medium hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry Analysis</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* 4 Severity Count Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
            <div className="rounded-[8px] bg-[#FFDAD6]/50 border border-[#BF0715]/15 p-3 sm:p-4 flex flex-col gap-1 sm:gap-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[12px] font-medium text-[#410002]">
                  High Risk
                </span>
                <AlertCircle
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#BF0715] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <span className="text-[20px] sm:text-[24px] leading-7 sm:leading-8 font-semibold text-[#410002] tabular-nums">
                {riskCounts.high}
              </span>
            </div>

            <div className="rounded-[8px] bg-[#FFDCC3]/50 border border-[#904D00]/15 p-3 sm:p-4 flex flex-col gap-1 sm:gap-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[12px] font-medium text-[#2F1500]">
                  Medium Risk
                </span>
                <AlertTriangle
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#904D00] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <span className="text-[20px] sm:text-[24px] leading-7 sm:leading-8 font-semibold text-[#2F1500] tabular-nums">
                {riskCounts.medium}
              </span>
            </div>

            <div className="rounded-[8px] bg-[#C5FFC8]/50 border border-[#006E2D]/15 p-3 sm:p-4 flex flex-col gap-1 sm:gap-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[12px] font-medium text-[#002109]">
                  Low Risk
                </span>
                <CheckCircle2
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#006E2D] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <span className="text-[20px] sm:text-[24px] leading-7 sm:leading-8 font-semibold text-[#002109] tabular-nums">
                {riskCounts.low}
              </span>
            </div>

            <div className="rounded-[8px] bg-[#F1F5F9] border border-[#E2E8F0] p-3 sm:p-4 flex flex-col gap-1 sm:gap-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[12px] font-medium text-[#475569]">
                  Total Risks
                </span>
                <ShieldAlert
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#4F46E5] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <span className="text-[20px] sm:text-[24px] leading-7 sm:leading-8 font-semibold text-[#0F172A] tabular-nums">
                {totalRisks}
              </span>
            </div>
          </div>

          {/* Top Flagged Clauses */}
          {totalRisks === 0 ? (
            <div className="rounded-[8px] border border-[#006E2D]/20 bg-[#C5FFC8]/30 p-6 text-center flex flex-col items-center gap-2">
              <CheckCircle2
                className="w-6 h-6 text-[#006E2D]"
                aria-hidden="true"
              />
              <p className="text-[15px] font-semibold text-[#002109]">
                No Risks Detected
              </p>
              <p className="text-[13px] text-[#475569]">
                Risk analysis completed and found no flagged clauses in this
                contract.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-4 border-t border-[#E2E8F0]">
              <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">
                Top Flagged Clauses
              </h3>
              <div className="flex flex-col gap-3">
                {topFlaggedClauses.map((risk, idx) => (
                  <FlaggedClauseCard
                    key={risk._id ?? `${risk.category}-${idx}`}
                    contractId={contractId}
                    risk={risk}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
