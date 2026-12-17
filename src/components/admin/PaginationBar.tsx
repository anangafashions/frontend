"use client";

import styles from "@/app/admin/page.module.css";

type PaginationBarProps = {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onSizeChange?: (nextSize: number) => void;
  sizeOptions?: number[];
};

export default function PaginationBar({
  page,
  size,
  totalElements,
  totalPages,
  onPageChange,
  onSizeChange,
  sizeOptions = [10, 20, 50],
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const start = totalElements === 0 ? 0 : page * size + 1;
  const end = Math.min(totalElements, (page + 1) * size);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
        marginTop: "1rem",
        paddingTop: "0.85rem",
        borderTop: "1px solid #ece5db",
        fontSize: "0.82rem",
        color: "#4d5a55",
      }}
    >
      <div>
        Showing <strong>{start}–{end}</strong> of <strong>{totalElements}</strong>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
        {onSizeChange && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <span>Rows:</span>
            <select
              className={styles.input}
              style={{ padding: "0.3rem 0.5rem", fontSize: "0.8rem" }}
              value={size}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
            >
              {sizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          className={styles.secondaryBtn}
          style={{ padding: "0.35rem 0.7rem", fontSize: "0.78rem" }}
          disabled={page <= 0}
          onClick={() => onPageChange(Math.max(0, page - 1))}
        >
          ← Previous
        </button>

        <span style={{ padding: "0 0.25rem" }}>
          Page <strong>{page + 1}</strong> of <strong>{safeTotalPages}</strong>
        </span>

        <button
          type="button"
          className={styles.secondaryBtn}
          style={{ padding: "0.35rem 0.7rem", fontSize: "0.78rem" }}
          disabled={page + 1 >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages - 1, page + 1))}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
