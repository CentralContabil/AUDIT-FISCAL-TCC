import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { friendlyError } from "@/lib/format";
import {
  fetchFindings,
  fetchJobResumo,
  type JobResumo,
} from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Finding } from "@/types/audit-report";
import { GRUPOS, grupoDoFinding, type GrupoId } from "@/lib/grupos";
import { cn } from "@/lib/utils";

import { VisaoGeralTab } from "./tabs/VisaoGeralTab";
import { InsightsTab } from "./tabs/InsightsTab";
import { ApuracaoIcmsTab } from "./tabs/ApuracaoIcmsTab";
import { CancelamentosTab } from "./tabs/CancelamentosTab";
import { OmissoesTab } from "./tabs/OmissoesTab";
import { CadastrosTab } from "./tabs/CadastrosTab";
import { OperacoesTab } from "./tabs/OperacoesTab";
import { CreditosTab } from "./tabs/CreditosTab";
import { EventosTab } from "./tabs/EventosTab";
import { AnaliticasTab } from "./tabs/AnaliticasTab";
import { RelatorioTab } from "./tabs/RelatorioTab";

interface Props {
  jobId: string;
  /** valor que muda quando o job é reauditado — força re-fetch do resumo/findings */
  refreshKey?: string | number;
}

export function AuditTabsView({ jobId, refreshKey }: Props) {
  const [active, setActive] = useState<GrupoId>("visao_geral");
  const [resumo, setResumo] = useState<JobResumo | null>(null);
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    setResumo(null);
    setFindings(null);
    setError(null);

    const fetchAll = async () => {
      try {
        const [r, f] = await Promise.all([
          fetchJobResumo(jobId),
          fetchFindings(jobId),
        ]);
        if (cancel) return;
        setResumo(r);
        setFindings(f);
      } catch (e) {
        if (cancel) return;
        setError(friendlyError(e));
      }
    };

    // Fetch inicial imediato
    void fetchAll();

    // Refetch debounced: cada evento agenda nova busca 1.5s depois (cancela anterior).
    // Quando paramos de receber eventos por 1.5s = inserts estabilizaram.
    const scheduleRefetch = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!cancel) void fetchAll();
      }, 1500);
    };

    // Realtime: escuta INSERTs/UPDATEs em xml_docs e em jobs (status changes)
    // só pra esse job_id específico.
    const channel = supabase
      .channel(`job-${jobId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "audit_fiscal",
          table: "xml_docs",
          filter: `job_id=eq.${jobId}`,
        },
        scheduleRefetch,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "audit_fiscal",
          table: "jobs",
          filter: `id=eq.${jobId}`,
        },
        scheduleRefetch,
      )
      .subscribe();

    // Fallback de segurança: refetch após 30s caso Realtime tenha falhado silenciosamente
    const fallbackTimer = setTimeout(() => {
      if (!cancel) void fetchAll();
    }, 30000);

    return () => {
      cancel = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      clearTimeout(fallbackTimer);
      void supabase.removeChannel(channel);
    };
  }, [jobId, refreshKey]);

  if (error) {
    return (
      <Card className="border-red-800 bg-red-950/40">
        <CardContent className="p-6 text-sm text-red-300">{error}</CardContent>
      </Card>
    );
  }

  if (!resumo || findings === null) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full bg-slate-800" />
        <Skeleton className="h-64 w-full bg-slate-800" />
      </div>
    );
  }

  // Conta findings por grupo (para badges na sidebar)
  const counts: Record<GrupoId, number> = {
    visao_geral: findings.length,
    insights: 0,
    apuracao_icms: 0,
    cancelamentos: 0,
    omissoes: 0,
    cadastros: 0,
    operacoes: 0,
    creditos: 0,
    eventos: 0,
    analiticas: 0,
    relatorio: findings.length,
  };
  for (const f of findings) {
    const g = grupoDoFinding(f.categoria, f.registro, f.campo);
    counts[g] += 1;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      {/* Sidebar vertical (desktop) / horizontal scroll (mobile) */}
      <nav className="flex gap-2 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-2 lg:flex-col lg:overflow-visible lg:p-3">
        {GRUPOS.map((g) => {
          const Icon = g.icon;
          const isActive = active === g.id;
          const count = counts[g.id];
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActive(g.id)}
              className={cn(
                "group flex shrink-0 items-center justify-between gap-3 rounded-md border border-transparent px-3 py-2.5 text-left text-sm transition lg:shrink",
                isActive
                  ? "border-slate-700 bg-slate-800 text-slate-100 shadow-sm"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200",
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-slate-100" : "text-slate-500 group-hover:text-slate-300",
                  )}
                />
                <span className="whitespace-nowrap font-medium">{g.short}</span>
              </span>
              {count > 0 && g.id !== "relatorio" && (
                <span
                  className={cn(
                    "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold",
                    isActive
                      ? "bg-slate-700 text-slate-100"
                      : "bg-slate-800 text-slate-400 group-hover:text-slate-300",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Painel ativo */}
      <main className="min-w-0">
        {active === "visao_geral" && (
          <VisaoGeralTab resumo={resumo} findings={findings} onSelectGrupo={setActive} />
        )}
        {active === "insights" && <InsightsTab jobId={jobId} />}
        {active === "apuracao_icms" && (
          <ApuracaoIcmsTab jobId={jobId} findings={findings} />
        )}
        {active === "cancelamentos" && (
          <CancelamentosTab jobId={jobId} findings={findings} />
        )}
        {active === "omissoes" && <OmissoesTab jobId={jobId} />}
        {active === "cadastros" && <CadastrosTab jobId={jobId} findings={findings} />}
        {active === "operacoes" && <OperacoesTab jobId={jobId} findings={findings} />}
        {active === "creditos" && <CreditosTab jobId={jobId} findings={findings} />}
        {active === "eventos" && <EventosTab jobId={jobId} findings={findings} />}
        {active === "analiticas" && <AnaliticasTab jobId={jobId} />}
        {active === "relatorio" && (
          <RelatorioTab jobId={jobId} resumo={resumo} findings={findings} />
        )}
      </main>
    </div>
  );
}
