import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AlertCircle, RefreshCw } from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { ContractHeader } from "../../components/contracts/ContractHeader"
import { ContractPDFViewer } from "../../components/contracts/ContractPDFViewer"
import { ContractRiskSummary } from "../../components/contracts/ContractRiskSummary"
import { ContractSummary as ContractSummarySection } from "../../components/contracts/ContractSummary"
import { DeleteContractDialog } from "../../components/contracts/DeleteContractDialog"
import { DocumentInformation } from "../../components/contracts/DocumentInformation"
import { getApiErrorMessage } from "../../services/api"
import {
  analyzeContractRisks,
  deleteContract,
  getContractById,
  getContractDownloadUrl,
  getContractRisks,
} from "../../services/contract.service"
import type {
  ContractDetail,
  ContractRisksData,
  ContractSummary,
} from "../../types/contract.types"

const EMPTY_RISKS: ContractRisksData = {
  riskAnalysisStatus: "not_started",
  riskAnalyzedAt: null,
  flaggedRisks: [],
}

export default function ContractDetails() {
  const { contractId } = useParams<{ contractId: string }>()
  const navigate = useNavigate()

  const [contract, setContract] = useState<ContractDetail | null>(null)
  const [risksData, setRisksData] = useState<ContractRisksData>(EMPTY_RISKS)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notFoundError, setNotFoundError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfUrlLoading, setPdfUrlLoading] = useState(false)
  const [pdfUrlError, setPdfUrlError] = useState<string | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)
  const analyzeInFlightRef = useRef(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Fetch contract details & saved risks (never triggers Gemini automatically)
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
        setContract(contractRes.contract)
        setRisksData(risksRes.data)
        setLoadError(null)
        setNotFoundError(null)
      })
      .catch((err) => {
        if (!active) return
        const status = (err as { response?: { status?: number } })?.response
          ?.status
        const message = getApiErrorMessage(
          err,
          "Failed to load contract details."
        )
        if (status === 400 || status === 404) {
          setNotFoundError(message)
          setContract(null)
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

  // Fetch signed PDF download URL once contract is loaded
  useEffect(() => {
    let active = true

    if (!contractId || !contract) {
      return () => {
        active = false
      }
    }

    Promise.resolve()
      .then(() => {
        if (!active) return null
        setPdfUrlLoading(true)
        setPdfUrlError(null)
        return getContractDownloadUrl(contractId)
      })
      .then((res) => {
        if (!active || !res) return
        setPdfUrl(res.downloadUrl)
      })
      .catch((err) => {
        if (!active) return
        setPdfUrl(null)
        setPdfUrlError(
          getApiErrorMessage(err, "PDF preview URL is unavailable.")
        )
      })
      .finally(() => {
        if (active) {
          setPdfUrlLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [contractId, contract])

  const handleRetryLoad = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    setNotFoundError(null)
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

  const resolveSignedUrl = async (): Promise<string | null> => {
    if (pdfUrl) return pdfUrl
    if (!contractId) return null
    try {
      const res = await getContractDownloadUrl(contractId)
      setPdfUrl(res.downloadUrl)
      return res.downloadUrl
    } catch (err) {
      setPdfUrlError(
        getApiErrorMessage(err, "Failed to retrieve PDF download link.")
      )
      return null
    }
  }

  const handleOpenPdfInNewTab = async () => {
    setIsDownloading(true)
    try {
      const url = await resolveSignedUrl()
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer")
      }
    } finally {
      setIsDownloading(false)
    }
  }

  const handleDownloadPdf = async () => {
    if (!contract) return
    setIsDownloading(true)
    try {
      const url = await resolveSignedUrl()
      if (!url) return

      try {
        const response = await fetch(url)
        if (!response.ok) throw new Error("Download failed")
        const blob = await response.blob()
        const objectUrl = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = objectUrl
        link.download = contract.fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(objectUrl)
      } catch {
        window.open(url, "_blank", "noopener,noreferrer")
      }
    } finally {
      setIsDownloading(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!contractId) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteContract(contractId)
      setDeleteDialogOpen(false)
      navigate("/contracts", { replace: true })
    } catch (err) {
      setDeleteError(
        getApiErrorMessage(err, "Failed to delete contract. Please try again.")
      )
    } finally {
      setIsDeleting(false)
    }
  }

  const riskCounts = useMemo(() => {
    let high = 0
    let medium = 0
    let low = 0

    for (const risk of risksData.flaggedRisks) {
      if (risk.riskLevel === "high") high += 1
      else if (risk.riskLevel === "medium") medium += 1
      else if (risk.riskLevel === "low") low += 1
    }

    return { high, medium, low }
  }, [risksData.flaggedRisks])

  const contractSummaryForDelete: ContractSummary | null = contract
    ? {
        _id: contract._id,
        fileName: contract.fileName,
        status: contract.status,
        createdAt: contract.createdAt,
        riskAnalysisStatus: risksData.riskAnalysisStatus,
        riskSummary: riskCounts,
      }
    : null

  return (
    <AppShell
      latestReadyContractId={
        contract?.status === "ready" ? contract._id : null
      }
    >
      <div className="flex flex-col gap-8 animate-page-fade">
        {/* Loading State */}
        {loading && (
          <div className="flex flex-col gap-6">
            <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 h-36 animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-[12px] p-6 h-72 animate-pulse" />
              <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-6 h-72 animate-pulse" />
            </div>
          </div>
        )}

        {/* Not Found / Invalid Contract State */}
        {!loading && (!contractId || notFoundError) && (
          <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center flex flex-col items-center gap-3 shadow-sm">
            <div className="w-12 h-12 rounded-[12px] bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-[20px] font-semibold text-[#0F172A]">
              Contract Not Found
            </h1>
            <p className="text-[14px] text-[#475569] max-w-md">
              {notFoundError ||
                "The requested contract does not exist or you do not have access to it."}
            </p>
            <Link
              to="/contracts"
              className="mt-2 inline-flex items-center px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium hover:opacity-95"
            >
              Back to My Contracts
            </Link>
          </div>
        )}

        {/* API Error State */}
        {!loading && loadError && !notFoundError && (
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white text-[#410002] border border-[#BF0715]/20 text-[13px] font-medium hover:bg-[#F8FAFC] self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Main Content */}
        {!loading && !loadError && !notFoundError && contract && (
          <>
            <ContractHeader
              contract={contract}
              riskAnalysisStatus={risksData.riskAnalysisStatus}
              riskCounts={riskCounts}
              isAnalyzing={isAnalyzing}
              pdfUrl={pdfUrl}
              isDownloading={isDownloading}
              onAnalyze={() => void handleRunAnalysis()}
              onOpenPdf={() => void handleOpenPdfInNewTab()}
              onDownloadPdf={() => void handleDownloadPdf()}
              onDeleteClick={() => {
                setDeleteError(null)
                setDeleteDialogOpen(true)
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 flex flex-col gap-6">
                <ContractRiskSummary
                  contractId={contract._id}
                  contractStatus={contract.status}
                  riskAnalysisStatus={risksData.riskAnalysisStatus}
                  riskCounts={riskCounts}
                  flaggedRisks={risksData.flaggedRisks}
                  isAnalyzing={isAnalyzing}
                  analyzeError={analyzeError}
                  onAnalyze={() => void handleRunAnalysis()}
                />

                <ContractSummarySection summary={contract.summary} />
              </div>

              <DocumentInformation contract={contract} />
            </div>

            <ContractPDFViewer
              fileName={contract.fileName}
              pdfUrl={pdfUrl}
              urlLoading={pdfUrlLoading}
              urlError={pdfUrlError}
              isDownloading={isDownloading}
              onOpenInNewTab={() => void handleOpenPdfInNewTab()}
              onDownloadPdf={() => void handleDownloadPdf()}
            />
          </>
        )}
      </div>

      <DeleteContractDialog
        contract={deleteDialogOpen ? contractSummaryForDelete : null}
        isDeleting={isDeleting}
        error={deleteError}
        onCancel={() => {
          if (isDeleting) return
          setDeleteError(null)
          setDeleteDialogOpen(false)
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AppShell>
  )
}
