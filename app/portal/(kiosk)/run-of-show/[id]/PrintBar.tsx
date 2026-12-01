"use client";

import { useState } from "react";

/** Toolbar above the printable overview — hidden by print CSS. */
export function PrintBar({
  backHref,
  publicUrl,
}: {
  backHref: string;
  /** Absolute-path public share link, or null while unpublished. */
  publicUrl: string | null;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div
      className="ros-no-print"
      style={{
        display: "flex",
        gap: "10px",
        alignItems: "center",
        padding: "12px 30px",
        background: "#efe9d8",
        borderBottom: "1px solid #ddd5bd",
        fontFamily: "'Archivo', -apple-system, sans-serif",
      }}
    >
      <a
        href={backHref}
        style={{ color: "#5c6450", fontSize: "12.5px", fontWeight: 700, textDecoration: "none" }}
      >
        ← Back to editor
      </a>
      <span style={{ flex: 1 }} />
      {publicUrl ? (
        <button
          type="button"
          onClick={() => {
            navigator.clipboard
              .writeText(`${window.location.origin}${publicUrl}`)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => {});
          }}
          style={{
            background: "#fff",
            border: "1px solid #ddd5bd",
            color: "#5c6450",
            borderRadius: "8px",
            padding: "7px 14px",
            fontSize: "12.5px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {copied ? "Copied ✓" : "Copy share link"}
        </button>
      ) : (
        <span style={{ fontSize: "12px", color: "#8a8468" }}>
          Share link is off — publish it from the editor.
        </span>
      )}
      <button
        type="button"
        onClick={() => window.print()}
        style={{
          background: "#16382a",
          border: "none",
          color: "#f3eeda",
          borderRadius: "8px",
          padding: "7px 16px",
          fontSize: "12.5px",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Print
      </button>
    </div>
  );
}
