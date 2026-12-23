"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowDownTrayIcon } from "@/components/ui/icons";
import { downloadLeadsCsv } from "@/lib/api-client/admin-leads";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import type { LeadExportQuery } from "@/lib/validation/lead-query.schema";

interface ExportCsvButtonProps {
  /** The filters the table is currently showing. */
  filters: LeadExportQuery;
  onStart: () => void;
  onExported: (filename: string) => void;
  onError: (message: string) => void;
}

/** Hands the file to the browser as a normal download. */
function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking in the same task can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Downloads every lead matching the current filters, not just the visible
 * page. The server builds the CSV, so the export never depends on what the
 * table has loaded.
 */
export function ExportCsvButton({ filters, onStart, onExported, onError }: ExportCsvButtonProps) {
  const [isExporting, setIsExporting] = useState(false);

  async function handleExport() {
    onStart();
    setIsExporting(true);
    const result = await downloadLeadsCsv(filters);
    setIsExporting(false);

    if (!result.ok) {
      if (result.status === 401) {
        window.location.replace(ADMIN_LOGIN_PATH);
        return;
      }
      onError(`Couldn't export leads: ${result.message}`);
      return;
    }

    saveFile(result.data.blob, result.data.filename);
    onExported(result.data.filename);
  }

  return (
    <Button
      variant="secondary"
      onClick={handleExport}
      isLoading={isExporting}
      loadingText="Exporting…"
    >
      <ArrowDownTrayIcon className="size-4" />
      Export CSV
    </Button>
  );
}
