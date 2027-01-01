import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileUp,
  RefreshCw,
  Search,
} from "lucide-react"

import { AppShell } from "../../components/layout/AppShell"
import { ContractsTable } from "../../components/contracts/ContractsTable"
import { DeleteContractDialog } from "../../components/contracts/DeleteContractDialog"
import { getApiErrorMessage } from "../../services/api"
import {
  deleteContract,
  getUserContracts,
} from "../../services/contract.service"
import type {
  ContractPagination,
  ContractSortOrder,
  ContractStatus,
  ContractSummary,
  RiskLevelFilter,
} from "../../types/contract.types"

const PAGE_LIMIT = 10

const INITIAL_PAGINATION: ContractPagination = {
  currentPage: 1,
  limit: PAGE_LIMIT,
  totalContracts: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
}

export default function Contract() {
  const [contracts, setContracts] = useState<ContractSummary[]>([])
  const [pagination, setPagination] =
    useState<ContractPagination>(INITIAL_PAGINATION)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<ContractStatus | "all">(
    "all"
  )
  const [riskLevelFilter, setRiskLevelFilter] =
    useState<RiskLevelFilter>("all")
  const [sortOrder, setSortOrder] = useState<ContractSortOrder>("newest")
  const [page, setPage] = useState(1)
  const [refreshTick, setRefreshTick] = useState(0)

  const [contractToDelete, setContractToDelete] =
    useState<ContractSummary | null>(null)
  const [deletingContractId, setDeletingContractId] = useState<string | null>(
    null
  )
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Debounce filename search input
  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === debouncedSearch) return

    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      setDebouncedSearch(trimmed)
      setPage(1)
    }, 300)

    return () => window.clearTimeout(timer)
  }, [searchInput, debouncedSearch])

  // Fetch contracts whenever query parameters or refreshTick change
  useEffect(() => {
    let active = true

    getUserContracts({
      page,
      limit: PAGE_LIMIT,
      search: debouncedSearch || undefined,
      status: statusFilter === "all" ? undefined : statusFilter,
      riskLevel: riskLevelFilter === "all" ? undefined : riskLevelFilter,
      sort: sortOrder,
    })
      .then((data) => {
        if (!active) return
        setContracts(data.contracts)
        setPagination(data.pagination)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(getApiErrorMessage(err, "Failed to load contracts."))
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [page, debouncedSearch, statusFilter, riskLevelFilter, sortOrder, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setError(null)
    setRefreshTick((prev) => prev + 1)
  }, [])

  const handleStatusChange = (value: string) => {
    setLoading(true)
    setError(null)
    setStatusFilter(value as ContractStatus | "all")
    setPage(1)
  }

  const handleRiskLevelChange = (value: string) => {
    setLoading(true)
    setError(null)
    setRiskLevelFilter(value as RiskLevelFilter)
    setPage(1)
  }

  const handleSortChange = (value: string) => {
    setLoading(true)
    setError(null)
    setSortOrder(value as ContractSortOrder)
    setPage(1)
  }

  const handleClearFilters = () => {
    setLoading(true)
    setError(null)
    setSearchInput("")
    setDebouncedSearch("")
    setStatusFilter("all")
    setRiskLevelFilter("all")
    setPage(1)
  }

  const handleOpenDeleteDialog = (contract: ContractSummary) => {
    setDeleteError(null)
    setContractToDelete(contract)
  }

  const handleCancelDelete = useCallback(() => {
    if (deletingContractId) return
    setDeleteError(null)
    setContractToDelete(null)
  }, [deletingContractId])

  const handleConfirmDelete = async () => {
    if (!contractToDelete) return

    const targetId = contractToDelete._id
    setDeletingContractId(targetId)
    setDeleteError(null)

    try {
      await deleteContract(targetId)
      setContractToDelete(null)
      setLoading(true)
      setError(null)

      if (contracts.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1))
      } else {
        setRefreshTick((prev) => prev + 1)
      }
    } catch (err) {
      setDeleteError(
        getApiErrorMessage(err, "Failed to delete contract. Please try again.")
      )
    } finally {
      setDeletingContractId(null)
    }
  }

  const latestReadyContract = contracts.find((c) => c.status === "ready")
  const hasActiveFilters =
    debouncedSearch !== "" ||
    statusFilter !== "all" ||
    riskLevelFilter !== "all"

  const startItem =
    pagination.totalContracts === 0
      ? 0
      : (pagination.currentPage - 1) * pagination.limit + 1
  const endItem = Math.min(
    pagination.currentPage * pagination.limit,
    pagination.totalContracts
  )

  return (
    <AppShell latestReadyContractId={latestReadyContract?._id ?? null}>
      <div className="flex flex-col gap-6 animate-page-fade">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[24px] leading-8 tracking-[-0.4px] font-semibold text-[#0F172A]">
              My Contracts
            </h1>
            <p className="text-[14px] leading-5 text-[#475569]">
              Search, filter, and manage your uploaded PDF contracts.
            </p>
          </div>
          <Link
            to="/contracts/upload"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#4F46E5] text-white shadow-sm hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] transition-opacity duration-150 whitespace-nowrap text-[14px] font-medium leading-5 self-start sm:self-auto"
          >
            <FileUp className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Upload Contract</span>
          </Link>
        </header>

        {/* Search and Filter Toolbar */}
        <section
          aria-label="Search and filter contracts"
          className="bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-3"
        >
          <label className="flex-1 relative flex items-center min-w-0">
            <span className="sr-only">Search contracts</span>
            <Search
              className="w-[18px] h-[18px] text-[#64748B] absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search contracts by filename..."
              maxLength={100}
              className="w-full rounded-[8px] border border-[#E2E8F0] bg-white pl-10 pr-3.5 py-2 text-[14px] leading-5 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none transition-colors duration-150"
            />
          </label>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
            <select
              aria-label="Filter by risk level"
              value={riskLevelFilter}
              onChange={(e) => handleRiskLevelChange(e.target.value)}
              disabled={loading || deletingContractId !== null}
              className="w-full sm:w-auto rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60 cursor-pointer"
            >
              <option value="all">All Risk Levels</option>
              <option value="high">High Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="low">Low Risk</option>
            </select>

            <select
              aria-label="Filter by processing status"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              disabled={loading || deletingContractId !== null}
              className="w-full sm:w-auto rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="ready">Ready</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>

            <select
              aria-label="Sort contracts"
              value={sortOrder}
              onChange={(e) => handleSortChange(e.target.value)}
              disabled={loading || deletingContractId !== null}
              className="col-span-2 sm:col-span-1 w-full sm:w-auto rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </section>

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
              onClick={triggerReload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white text-[#410002] border border-[#BF0715]/20 text-[13px] font-medium hover:bg-[#F8FAFC] transition-colors duration-150 self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Contracts Table */}
        <ContractsTable
          contracts={contracts}
          loading={loading}
          hasActiveFilters={hasActiveFilters}
          deletingContractId={deletingContractId}
          onClearFilters={handleClearFilters}
          onDeleteClick={handleOpenDeleteDialog}
        />

        {/* Pagination Controls */}
        {!loading && pagination.totalContracts > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-1">
            <p className="text-[13px] text-[#475569] tabular-nums">
              Showing{" "}
              <span className="font-medium text-[#0F172A]">{startItem}</span>–
              <span className="font-medium text-[#0F172A]">{endItem}</span> of{" "}
              <span className="font-medium text-[#0F172A]">
                {pagination.totalContracts}
              </span>{" "}
              contracts
            </p>

            {pagination.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!pagination.hasPreviousPage || loading}
                  onClick={() => {
                    setLoading(true)
                    setPage((prev) => Math.max(1, prev - 1))
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="px-2 text-[13px] font-medium text-[#475569] tabular-nums">
                  Page {pagination.currentPage} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={!pagination.hasNextPage || loading}
                  onClick={() => {
                    setLoading(true)
                    setPage((prev) => prev + 1)
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <DeleteContractDialog
        contract={contractToDelete}
        isDeleting={deletingContractId !== null}
        error={deleteError}
        onCancel={handleCancelDelete}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AppShell>
  )
}
