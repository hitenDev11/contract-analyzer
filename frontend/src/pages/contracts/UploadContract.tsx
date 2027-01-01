import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react"
import { Link } from "react-router-dom"
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { ProcessingQueueCard } from "../../components/contracts/ProcessingQueueCard"
import { cn } from "../../lib/utilis"
import { getApiErrorMessage } from "../../services/api"
import {
  getUserContracts,
  uploadContract,
} from "../../services/contract.service"
import type {
  ContractSummary,
  UploadContractResponse,
} from "../../types/contract.types"

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB (matches backend upload.middleware.ts)

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function validatePdfFile(file: File): string | null {
  const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf")
  const normalizedMime = file.type.toLowerCase()
  const isPdfMime = normalizedMime === "application/pdf"

  if (!hasPdfExtension || !isPdfMime) {
    return "Invalid file format. Only PDF documents (.pdf) are supported."
  }

  if (file.size <= 0) {
    return "The selected PDF file is empty."
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "File exceeds the 10 MB maximum upload limit."
  }

  return null
}

export default function UploadContract() {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const uploadInFlightRef = useRef(false)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const [isUploading, setIsUploading] = useState(false)
  const [uploadPercent, setUploadPercent] = useState(0)
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(
    null
  )
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadResult, setUploadResult] =
    useState<UploadContractResponse | null>(null)

  const [contracts, setContracts] = useState<ContractSummary[]>([])
  const [chunksByContractId, setChunksByContractId] = useState<
    Record<string, number>
  >({})
  const [queueLoading, setQueueLoading] = useState(true)
  const [queueError, setQueueError] = useState<string | null>(null)
  const [queueRefreshTick, setQueueRefreshTick] = useState(0)

  useEffect(() => {
    let active = true

    getUserContracts({ page: 1, limit: 50, sort: "newest" })
      .then((res) => {
        if (!active) return
        setContracts(res.contracts)
        setQueueError(null)
      })
      .catch((err) => {
        if (!active) return
        setQueueError(
          getApiErrorMessage(err, "Failed to load uploaded contracts.")
        )
      })
      .finally(() => {
        if (active) {
          setQueueLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [queueRefreshTick])

  const handleRefreshQueue = useCallback(() => {
    setQueueLoading(true)
    setQueueError(null)
    setQueueRefreshTick((prev) => prev + 1)
  }, [])

  const applySelectedFile = (file: File | undefined | null) => {
    if (!file || isUploading) return
    setUploadError(null)
    setUploadResult(null)

    const errorMsg = validatePdfFile(file)
    if (errorMsg) {
      setSelectedFile(null)
      setValidationError(errorMsg)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
      return
    }

    setValidationError(null)
    setSelectedFile(file)
  }

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    applySelectedFile(event.target.files?.[0])
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!isUploading) {
      setIsDragging(true)
    }
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (isUploading) return
    applySelectedFile(event.dataTransfer.files?.[0])
  }

  const handleRemoveSelectedFile = () => {
    if (isUploading) return
    setSelectedFile(null)
    setValidationError(null)
    setUploadError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleUpload = async () => {
    if (!selectedFile || uploadInFlightRef.current || isUploading) {
      if (!selectedFile) {
        setValidationError("Please select a PDF contract to upload.")
      }
      return
    }

    const errorMsg = validatePdfFile(selectedFile)
    if (errorMsg) {
      setValidationError(errorMsg)
      return
    }

    uploadInFlightRef.current = true
    setIsUploading(true)
    setUploadPercent(0)
    setUploadingFileName(selectedFile.name)
    setValidationError(null)
    setUploadError(null)
    setUploadResult(null)

    try {
      const response = await uploadContract(selectedFile, (percent) => {
        setUploadPercent(percent)
      })

      setUploadPercent(100)
      setUploadResult(response)
      setChunksByContractId((prev) => ({
        ...prev,
        [response.contractId]: response.chunksCount,
      }))
      setSelectedFile(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
      handleRefreshQueue()
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response
        ?.status
      const message = getApiErrorMessage(
        err,
        "Contract upload failed. Please check the queue before retrying."
      )
      setUploadError(message)

      // Check backend outcome on uncertain/network or server errors without auto-retrying
      if (!status || status >= 500) {
        handleRefreshQueue()
      }
    } finally {
      uploadInFlightRef.current = false
      setIsUploading(false)
    }
  }

  const latestReadyContract = contracts.find((c) => c.status === "ready")

  return (
    <AppShell latestReadyContractId={latestReadyContract?._id ?? null}>
      <div className="flex flex-col gap-6 animate-page-fade">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[24px] leading-8 tracking-[-0.4px] font-semibold text-[#0F172A]">
              Upload Contract
            </h1>
            <p className="text-[14px] leading-5 text-[#475569]">
              Upload a PDF contract (up to 10 MB) to extract text and index it
              for AI Q&amp;A.
            </p>
          </div>
          <Link
            to="/contracts"
            className="inline-flex items-center justify-center px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors duration-150 self-start sm:self-auto"
          >
            Back to My Contracts
          </Link>
        </header>

        {/* Main Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Upload Card */}
          <section
            aria-label="PDF Upload"
            className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-6 shadow-sm flex flex-col gap-4 sm:gap-5"
          >
            {/* Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={cn(
                "rounded-[12px] border-2 border-dashed p-5 sm:p-8 text-center flex flex-col items-center justify-center gap-3 transition-colors duration-150",
                isDragging
                  ? "border-[#4F46E5] bg-[#E2DFFF]/25"
                  : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#4F46E5]/60",
                isUploading && "opacity-60 pointer-events-none"
              )}
            >
              <div className="w-12 h-12 rounded-[12px] bg-[#E2DFFF]/70 text-[#4F46E5] flex items-center justify-center">
                <UploadCloud className="w-6 h-6" aria-hidden="true" />
              </div>

              <div className="flex flex-col gap-1">
                <p className="text-[15px] font-semibold text-[#0F172A]">
                  Drag and drop your PDF contract here
                </p>
                <p className="text-[13px] text-[#475569]">
                  Only <span className="font-mono">.pdf</span> files up to 10
                  MB are supported.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileInputChange}
                disabled={isUploading}
                className="sr-only"
                id="contract-pdf-input"
              />

              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#0F172A] shadow-sm hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
              >
                <FileUp className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                <span>Browse PDF</span>
              </button>
            </div>

            {/* Validation Error */}
            {validationError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 px-4 py-3 rounded-[10px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002] text-[13px] font-medium"
              >
                <AlertCircle
                  className="w-4 h-4 text-[#BF0715] shrink-0"
                  aria-hidden="true"
                />
                <span>{validationError}</span>
              </div>
            )}

            {/* Selected File Preview */}
            {selectedFile && (
              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[8px] bg-[#E2DFFF]/70 text-[#4F46E5] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-medium text-[#0F172A] truncate">
                      {selectedFile.name}
                    </span>
                    <span className="text-[12px] text-[#64748B] tabular-nums">
                      {formatFileSize(selectedFile.size)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRemoveSelectedFile}
                  disabled={isUploading}
                  aria-label="Remove selected file"
                  className="p-2 rounded-[8px] text-[#64748B] hover:text-[#BF0715] hover:bg-[#FFDAD6]/50 disabled:opacity-50 transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Browser Upload Progress & Server Processing Wait */}
            {isUploading && (
              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[#0F172A] truncate">
                    {uploadPercent < 100
                      ? `Uploading ${uploadingFileName ?? "contract"}...`
                      : `Processing ${uploadingFileName ?? "contract"} on server...`}
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-[#4F46E5] tabular-nums shrink-0">
                    {uploadPercent}% uploaded
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    style={{ width: `${uploadPercent}%` }}
                    className="h-full bg-[#4F46E5] transition-all duration-150"
                  />
                </div>

                {uploadPercent === 100 && (
                  <div className="flex items-center gap-2 text-[12px] text-[#475569]">
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin text-[#4F46E5]"
                      aria-hidden="true"
                    />
                    <span>
                      File transferred. Waiting for PDF extraction, chunking,
                      and Gemini embeddings...
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Upload Error */}
            {uploadError && (
              <div
                role="alert"
                className="flex flex-col gap-2 px-4 py-3 rounded-[10px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="w-4 h-4 text-[#BF0715] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-[13px] font-medium">{uploadError}</span>
                </div>
              </div>
            )}

            {/* Upload Success */}
            {uploadResult && (
              <div
                role="status"
                className="rounded-[10px] bg-[#C5FFC8]/60 border border-[#006E2D]/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#002109]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2
                    className="w-5 h-5 text-[#006E2D] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[14px] font-semibold truncate">
                      {uploadResult.fileName} uploaded &amp; indexed
                    </span>
                    <span className="text-[12px] tabular-nums">
                      Status: {uploadResult.status} • {uploadResult.chunksCount}{" "}
                      chunks created
                    </span>
                  </div>
                </div>

                <Link
                  to={`/contracts/${uploadResult.contractId}`}
                  className="inline-flex items-center justify-center px-3.5 py-2 rounded-[8px] bg-[#006E2D] text-white text-[13px] font-medium hover:opacity-95 transition-opacity duration-150 shrink-0"
                >
                  View Details
                </Link>
              </div>
            )}

            {/* Submit Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[12px] text-[#64748B]">
                Risk analysis is not run automatically on upload.
              </p>
              <button
                type="button"
                disabled={!selectedFile || isUploading}
                onClick={() => void handleUpload()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-[#4F46E5] text-white text-[14px] font-medium shadow-sm hover:opacity-95 disabled:opacity-50 disabled:pointer-events-none transition-opacity duration-150 cursor-pointer shrink-0"
              >
                {isUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileUp className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{isUploading ? "Uploading..." : "Upload Contract"}</span>
              </button>
            </div>
          </section>

          {/* Processing Queue */}
          <div className="xl:col-span-5">
            <ProcessingQueueCard
              contracts={contracts}
              chunksByContractId={chunksByContractId}
              loading={queueLoading}
              error={queueError}
              onRefresh={handleRefreshQueue}
            />
          </div>
        </div>
      </div>
    </AppShell>
  )
}
