import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtCNPJ } from "@/lib/format";
import type { AuditReport } from "@/types/audit-report";
import type { ReactNode } from "react";

interface Props {
  escopo: AuditReport["escopo"];
  actions?: ReactNode;
}

export function EscopoHeader({ escopo, actions }: Props) {
  const stats = [
    `${escopo.xmls_processados} XMLs`,
    `${escopo.qtd_registros} reg SPED`,
    `${escopo.notas_c100} C100`,
    `${escopo.itens_c170} C170`,
    `${escopo.qtd_findings} findings`,
  ];
  return (
    <Card className="border-slate-800 bg-slate-900">
      <CardContent className="flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-100">{escopo.razao_social}</h2>
          <p className="text-sm text-slate-400">
            CNPJ {fmtCNPJ(escopo.cnpj)} · UF {escopo.uf} · Período {escopo.periodo_ini} → {escopo.periodo_fim}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {stats.map((s) => (
              <Badge key={s} variant="secondary" className="bg-slate-800 text-slate-300">
                {s}
              </Badge>
            ))}
          </div>
        </div>
        {actions && <div className="flex gap-2">{actions}</div>}
      </CardContent>
    </Card>
  );
}
