"use client";

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useId, useState } from "react";
import { exportRowsToCsv } from "@/api/workspaceHelpers";
import {
  IconArrowDown,
  IconArrowUp,
  IconDownload,
  IconSearch,
  IconSort,
} from "./icons";

export function DataTable<TData>({
  data,
  columns,
  caption,
  searchPlaceholder,
  emptyText = "Tidak ada baris yang cocok dengan pencarian.",
  exportFilename,
  exportHeaders,
  exportRow,
}: {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  caption: string;
  searchPlaceholder?: string;
  emptyText?: string;
  exportFilename?: string;
  exportHeaders?: string[];
  exportRow?: (row: TData) => (string | number)[];
}) {
  const captionId = useId();
  const searchId = useId();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const activeSort = sorting[0];
  const sortAnnouncement = activeSort
    ? `Diurutkan berdasarkan ${activeSort.id}, ${activeSort.desc ? "menurun" : "menaik"}`
    : "";

  const rows = table.getRowModel().rows;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {searchPlaceholder ? (
          <div className="relative w-full max-w-xs">
            <label htmlFor={searchId} className="sr-only">
              {searchPlaceholder}
            </label>
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fk-text-secondary)]" />
            <input
              id={searchId}
              type="search"
              value={globalFilter ?? ""}
              onChange={(event) => setGlobalFilter(event.target.value)}
              placeholder={searchPlaceholder}
              className="fk-input w-full pl-9 pr-3 placeholder:text-[var(--fk-text-secondary)]"
            />
          </div>
        ) : (
          <div />
        )}
        <div className="flex items-center gap-2">
          <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
            {rows.length} baris
          </span>
          {exportFilename && exportHeaders && exportRow ? (
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() =>
                exportRowsToCsv(
                  exportFilename,
                  exportHeaders,
                  rows.map((r) => exportRow(r.original)),
                )
              }
              className="fk-interactive inline-flex h-10 items-center gap-1.5 rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] disabled:opacity-50 sm:h-9"
            >
              <IconDownload className="h-3.5 w-3.5 shrink-0" />
              <span>Ekspor CSV</span>
            </button>
          ) : null}
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </span>

      <div
        className="fk-table-region rounded-[var(--fk-radius-card)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] shadow-[var(--fk-shadow-card)]"
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
      >
        <table className="fk-table text-left text-[13px]">
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[12px] font-medium text-[var(--fk-text-secondary)]"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sortState = header.column.getIsSorted();
                  const ariaSort = !canSort
                    ? undefined
                    : sortState === "asc"
                      ? "ascending"
                      : sortState === "desc"
                        ? "descending"
                        : "none";
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort}
                      className="px-3.5 py-2.5 text-left font-medium whitespace-nowrap first:pl-4 last:pr-4"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="fk-interactive inline-flex items-center gap-1 rounded-[4px] hover:text-[var(--fk-text-primary)]"
                        >
                          <span>
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                          </span>
                          {sortState === "asc" ? (
                            <IconArrowUp className="h-3 w-3 text-[var(--fk-blue-600)]" />
                          ) : sortState === "desc" ? (
                            <IconArrowDown className="h-3 w-3 text-[var(--fk-blue-600)]" />
                          ) : (
                            <IconSort className="h-3 w-3 opacity-60" />
                          )}
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[var(--fk-border-default)]">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-[13px] text-[var(--fk-text-secondary)]"
                >
                  <p>{emptyText}</p>
                  {globalFilter.trim().length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setGlobalFilter("")}
                      className="fk-interactive fk-pressable mt-2.5 inline-flex h-8 items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)]"
                    >
                      Hapus pencarian
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors duration-100 hover:bg-[var(--fk-bg-secondary)]/70"
                >
                  {row.getVisibleCells().map((cell) => {
                    const headerText =
                      typeof cell.column.columnDef.header === "string"
                        ? cell.column.columnDef.header
                        : "";
                    return (
                      <td
                        key={cell.id}
                        data-label={headerText}
                        className="px-3.5 py-2.5 align-middle text-[var(--fk-text-primary)] first:pl-4 last:pr-4"
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
