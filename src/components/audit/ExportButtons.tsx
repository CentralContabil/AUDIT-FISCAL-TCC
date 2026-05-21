import { Button } from "@/components/ui/button";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { exportToExcel, exportToPDF } from "@/lib/export-report";
import type { AuditReport } from "@/types/audit-report";

export function ExportButtons({ report }: { report: AuditReport }) {
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => exportToPDF(report)}>
        <FileDown className="mr-2 h-4 w-4" /> PDF
      </Button>
      <Button variant="outline" size="sm" onClick={() => exportToExcel(report)}>
        <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
      </Button>
    </>
  );
}
