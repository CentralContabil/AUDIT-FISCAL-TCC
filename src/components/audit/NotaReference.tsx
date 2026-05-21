import { useState, type MouseEvent } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Props {
  numero?: string | number | null;
  chave: string | null | undefined;
  emit?: string | null;
  className?: string;
  compact?: boolean;
}

export function NotaReference({
  numero,
  chave,
  emit,
  className = "",
  compact = false,
}: Props) {
  const [copied, setCopied] = useState(false);

  if (!chave) {
    return (
      <span className={`text-slate-500 ${className}`} aria-label="Sem chave">
        {numero != null ? `Nota ${numero}` : "—"}
      </span>
    );
  }

  const short = `${chave.slice(0, 4)}…${chave.slice(-4)}`;

  const copy = async (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(chave);
      setCopied(true);
      toast.success("Chave copiada");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Não foi possível copiar a chave");
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={`group inline-flex items-center gap-2 ${className}`}>
            {numero != null && (
              <span className="font-semibold text-slate-100">
                {compact ? `#${numero}` : `Nota ${numero}`}
              </span>
            )}
            <span className="rounded bg-slate-800/60 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              {short}
            </span>
            <button
              type="button"
              onClick={copy}
              className="text-slate-500 opacity-0 transition hover:text-slate-200 group-hover:opacity-100"
              aria-label="Copiar chave"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-md">
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wide opacity-60">
              Chave de acesso
            </div>
            <div className="break-all font-mono text-xs">{chave}</div>
            {emit && <div className="text-xs opacity-80">Emit.: {emit}</div>}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
