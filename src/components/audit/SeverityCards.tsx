import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fmtBRL } from "@/lib/format";
import type { AuditReport, Severidade } from "@/types/audit-report";

const SEVS: { key: Severidade; label: string; border: string; ring: string }[] = [
  { key: "CRITICA", label: "Crítica", border: "border-l-red-600", ring: "ring-red-600/40" },
  { key: "ALTA", label: "Alta", border: "border-l-orange-500", ring: "ring-orange-500/40" },
  { key: "MEDIA", label: "Média", border: "border-l-yellow-500", ring: "ring-yellow-500/40" },
  { key: "BAIXA", label: "Baixa", border: "border-l-blue-500", ring: "ring-blue-500/40" },
];

interface Props {
  data: AuditReport["findings_por_severidade"];
  selected: Severidade | null;
  onSelect: (sev: Severidade | null) => void;
}

export function SeverityCards({ data, selected, onSelect }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {SEVS.map(({ key, label, border, ring }) => {
        const stats = data[key] ?? { qtd: 0, impacto: 0 };
        const active = selected === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(active ? null : key)}
            className="text-left"
          >
            <Card
              className={cn(
                "border-slate-800 bg-slate-900 transition-all hover:bg-slate-800/70",
                "border-l-4",
                border,
                active && "border-l-[6px] ring-2",
                active && ring,
              )}
            >
              <CardContent className="p-5">
                <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
                <div className="mt-1 text-3xl font-semibold text-slate-100">{stats.qtd}</div>
                <div className="mt-1 text-sm text-slate-400">{fmtBRL(stats.impacto)}</div>
              </CardContent>
            </Card>
          </button>
        );
      })}
    </div>
  );
}
