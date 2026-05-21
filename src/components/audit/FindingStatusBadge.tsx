import {
  CheckCircle2,
  Circle,
  Eye,
  MessageCircleWarning,
  ShieldCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { FindingStatus, FindingMetadata } from "@/types/audit-report";

interface StatusStyle {
  label: string;
  short: string;
  icon: LucideIcon;
  bg: string;
  text: string;
  ring: string;
}

const STATUS: Record<FindingStatus, StatusStyle> = {
  aberto: {
    label: "Aberto",
    short: "Aberto",
    icon: Circle,
    bg: "bg-slate-800/60",
    text: "text-slate-300",
    ring: "ring-slate-700/50",
  },
  em_revisao: {
    label: "Em revisão",
    short: "Em revisão",
    icon: Eye,
    bg: "bg-amber-950/60",
    text: "text-amber-300",
    ring: "ring-amber-700/40",
  },
  aceito: {
    label: "Aceito (válido)",
    short: "Aceito",
    icon: CheckCircle2,
    bg: "bg-rose-950/60",
    text: "text-rose-300",
    ring: "ring-rose-700/40",
  },
  contestado: {
    label: "Contestado",
    short: "Contestado",
    icon: MessageCircleWarning,
    bg: "bg-orange-950/60",
    text: "text-orange-300",
    ring: "ring-orange-700/40",
  },
  corrigido: {
    label: "Corrigido",
    short: "Corrigido",
    icon: ShieldCheck,
    bg: "bg-blue-950/60",
    text: "text-blue-300",
    ring: "ring-blue-700/40",
  },
  dispensado: {
    label: "Dispensado (falso positivo)",
    short: "Dispensado",
    icon: XCircle,
    bg: "bg-emerald-950/60",
    text: "text-emerald-300",
    ring: "ring-emerald-700/40",
  },
};

export const FINDING_STATUS_ORDER: FindingStatus[] = [
  "aberto",
  "em_revisao",
  "aceito",
  "contestado",
  "corrigido",
  "dispensado",
];

export const FINDING_STATUS_STYLE = STATUS;

interface Props {
  status: FindingStatus | null | undefined;
  metadata?: FindingMetadata | null;
  size?: "sm" | "md";
  showLabel?: boolean;
  className?: string;
}

export function FindingStatusBadge({
  status,
  metadata,
  size = "sm",
  showLabel = true,
  className = "",
}: Props) {
  const s = STATUS[status ?? "aberto"];
  const Icon = s.icon;
  const hasNote = !!metadata?.audit_note;

  const sizeClass =
    size === "sm"
      ? "h-5 px-1.5 text-[10px] gap-1"
      : "h-7 px-2.5 text-xs gap-1.5";
  const iconSize = size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5";

  const inner = (
    <span
      className={cn(
        "inline-flex items-center rounded-full ring-1 font-medium whitespace-nowrap",
        sizeClass,
        s.bg,
        s.text,
        s.ring,
        className,
      )}
    >
      <Icon className={cn(iconSize, "shrink-0")} />
      {showLabel && <span>{s.short}</span>}
    </span>
  );

  if (!hasNote) return inner;

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{inner}</TooltipTrigger>
        <TooltipContent side="top" className="max-w-md whitespace-normal">
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
              {s.label}
            </div>
            <div className="text-xs leading-relaxed">
              {metadata?.audit_note}
            </div>
            {metadata?.audited_at && (
              <div className="pt-1 text-[10px] opacity-60">
                Auditado em{" "}
                {new Date(metadata.audited_at as string).toLocaleString(
                  "pt-BR",
                  { dateStyle: "short", timeStyle: "short" },
                )}
              </div>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
