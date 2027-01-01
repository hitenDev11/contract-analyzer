import { useEffect, useRef, useState } from "react"
import * as pdfjsLib from "pdfjs-dist"
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Minus,
  Plus,
} from "lucide-react"

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker

interface ContractPDFViewerProps {
  fileName: string
  pdfUrl: string | null
  urlLoading: boolean
  urlError: string | null
  isDownloading: boolean
  onOpenInNewTab: () => void
  onDownloadPdf: () => void
}

const MIN_ZOOM = 0.75
const MAX_ZOOM = 2.0
const ZOOM_STEP = 0.25

export function ContractPDFViewer({
  fileName,
  pdfUrl,
  urlLoading,
  urlError,
  isDownloading,
  onOpenInNewTab,
  onDownloadPdf,
}: ContractPDFViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [pageNumber, setPageNumber] = useState(1)
  const [zoom, setZoom] = useState(1.0)
  const [docLoading, setDocLoading] = useState(false)
  const [renderError, setRenderError] = useState<string | null>(null)

  // Load PDF document when pdfUrl changes
  useEffect(() => {
    if (!pdfUrl) {
      return
    }

    let cancelled = false
    let loadedDoc: PDFDocumentProxy | null = null

    const loadingTask = pdfjsLib.getDocument({ url: pdfUrl })

    Promise.resolve()
      .then(() => {
        if (cancelled) return null
        setDocLoading(true)
        setRenderError(null)
        return loadingTask.promise
      })
      .then((doc) => {
        if (!doc) return
        if (cancelled) {
          void doc.cleanup()
          return
        }
        loadedDoc = doc
        setPdfDoc(doc)
        setNumPages(doc.numPages)
        setPageNumber(1)
      })
      .catch(() => {
        if (!cancelled) {
          setPdfDoc(null)
          setNumPages(0)
          setRenderError(
            "The inline PDF viewer could not render this file. You can open or download the original document directly."
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDocLoading(false)
        }
      })

    return () => {
      cancelled = true
      void loadingTask.destroy()
      if (loadedDoc) {
        void loadedDoc.cleanup()
      }
    }
  }, [pdfUrl])

  // Render active page onto canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || pageNumber < 1) return

    let cancelled = false
    let renderTask: RenderTask | null = null

    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled || !canvasRef.current) return
        const viewport = page.getViewport({ scale: zoom * 1.25 })
        const canvas = canvasRef.current
        const context = canvas.getContext("2d")
        if (!context) return

        canvas.height = viewport.height
        canvas.width = viewport.width

        renderTask = page.render({
          canvasContext: context,
          canvas,
          viewport,
        })

        return renderTask.promise
      })
      .catch((err: unknown) => {
        const name = (err as { name?: string })?.name
        if (name === "RenderingCancelledException" || cancelled) return
        setRenderError("Failed to render the selected PDF page.")
      })

    return () => {
      cancelled = true
      if (renderTask) {
        renderTask.cancel()
      }
    }
  }, [pdfDoc, pageNumber, zoom])

  const isLoading = urlLoading || docLoading
  const showUnavailable = !isLoading && (!pdfUrl || Boolean(urlError) || Boolean(renderError))

  return (
    <section
      id="document-preview"
      aria-label="Document preview"
      className="bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm overflow-hidden flex flex-col"
    >
      {/* Preview Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[8px] bg-[#FFDAD6]/70 text-[#410002] flex items-center justify-center flex-shrink-0">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
              Document Preview
            </h2>
            <p className="font-mono text-[12px] text-[#475569] truncate">
              {fileName}
              {numPages > 0 ? ` · ${numPages} pages` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
          <button
            type="button"
            disabled={!pdfUrl && isDownloading}
            onClick={onOpenInNewTab}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 text-[14px] font-medium cursor-pointer"
          >
            <ExternalLink className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Open in New Tab</span>
          </button>

          <button
            type="button"
            disabled={isDownloading}
            onClick={onDownloadPdf}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 text-[14px] font-medium cursor-pointer"
          >
            <Download className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>{isDownloading ? "Preparing..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="bg-[#F8FAFC] p-12 flex flex-col items-center justify-center gap-3">
          <Loader2
            className="w-7 h-7 animate-spin text-[#4F46E5]"
            aria-hidden="true"
          />
          <p className="text-[14px] font-medium text-[#475569]">
            Loading PDF preview...
          </p>
        </div>
      )}

      {/* Unavailable / Error Fallback */}
      {showUnavailable && (
        <div className="bg-[#F1F5F9]/50 p-10 flex flex-col items-center text-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[#FFDAD6]/60 text-[#410002] flex items-center justify-center">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 max-w-md">
            <h3 className="text-[16px] font-semibold text-[#0F172A]">
              Document preview is unavailable.
            </h3>
            <p className="text-[13px] text-[#475569]">
              {urlError ||
                renderError ||
                "No signed PDF URL is available for this contract."}
            </p>
          </div>
          {pdfUrl && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onOpenInNewTab}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] text-[14px] font-medium cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Open Original Document</span>
              </button>
              <button
                type="button"
                onClick={onDownloadPdf}
                disabled={isDownloading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[8px] bg-white text-[#0F172A] border border-[#E2E8F0] shadow-sm hover:bg-[#F1F5F9] text-[14px] font-medium cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Ready PDF Viewer */}
      {!isLoading && !showUnavailable && pdfDoc && (
        <div className="flex flex-col">
          {/* Toolbar */}
          <div className="px-4 sm:px-6 py-2.5 bg-[#F1F5F9] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#E2E8F0]/50 disabled:opacity-40 transition-colors duration-150 cursor-pointer"
              >
                <ChevronLeft className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
              <span className="font-mono text-[12px] font-medium text-[#0F172A] tabular-nums px-1.5">
                Page {pageNumber} of {numPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#E2E8F0]/50 disabled:opacity-40 transition-colors duration-150 cursor-pointer"
              >
                <ChevronRight
                  className="w-[18px] h-[18px]"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() =>
                  setZoom((z) =>
                    Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2)))
                  )
                }
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#E2E8F0]/50 disabled:opacity-40 transition-colors duration-150 cursor-pointer"
              >
                <Minus className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
              <span className="font-mono text-[12px] font-medium text-[#0F172A] tabular-nums min-w-[3.25rem] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() =>
                  setZoom((z) =>
                    Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2)))
                  )
                }
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#E2E8F0]/50 disabled:opacity-40 transition-colors duration-150 cursor-pointer"
              >
                <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Canvas Container */}
          <div className="bg-[#E2E8F0]/60 p-3 sm:p-8 flex justify-center overflow-x-auto overflow-y-auto max-h-[75vh] sm:max-h-[760px] w-full">
            <canvas
              ref={canvasRef}
              className={
                zoom <= 1
                  ? "bg-white border border-[#E2E8F0] rounded-[8px] shadow-sm max-w-full h-auto"
                  : "bg-white border border-[#E2E8F0] rounded-[8px] shadow-sm max-w-none"
              }
            />
          </div>
        </div>
      )}
    </section>
  )
}
