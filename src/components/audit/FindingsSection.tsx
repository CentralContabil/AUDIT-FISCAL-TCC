import { useMemo, useState } from "react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Card, CardContent } from "@/components/ui/card";
import { fmtBRL } from "@/lib/format";
import type { AuditReport, Finding, Severidade } from "@/types/audit-report";
import { FindingDetailModal } from "./FindingDetailModal";

const SEV_BADGE: Record<Severidade, string> = {
  CRITICA: "bg-red-600 text-white",
  ALTA: "bg-orange-500 text-white",
  MEDIA: "bg-yellow-600 text-white",
  BAIXA: "bg-blue-600 text-white",
  INFO: "bg-gray-500 text-white",
};

const ALL = "__all__";

interface Props {
  report: AuditReport;
  severidadeFilter: Severidade | null;
  onSeveridadeChange: (sev: Severidade | null) => void;
}

function truncate(s: string, n = 80) {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

export function FindingsSection({ report, severidadeFilter, onSeveridadeChange }: Props) {
  const [categoria, setCategoria] = useState<string>(ALL);
  const [registro, setRegistro] = useState<string>(ALL);
  const [busca, setBusca] = useState("");
  const [selected, setSelected] = useState<Finding | null>(null);

  const sevOptions = Object.keys(report.findings_por_severidade) as Severidade[];
  const catOptions = Object.keys(report.findings_por_categoria);
  const regOptions = useMemo(
    () => Array.from(new Set(report.top_findings.map((f) => f.registro).filter(Boolean) as string[])),
    [report.top_findings],
  );

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return report.top_findings.filter((f) => {
      if (severidadeFilter && f.severidade !== severidadeFilter) return false;
      if (categoria !== ALL && f.categoria !== categoria) return false;
      if (registro !== ALL && f.registro !== registro) return false;
      if (q && !f.descricao.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [report.top_findings, severidadeFilter, categoria, registro, busca]);

  if (report.top_findings.length === 0) {
    return (
      <Card className="border-green-800 bg-green-950/40">
        <CardContent className="p-6 text-center text-green-300">
          Nenhuma divergência encontrada ✓
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
        <Select
          value={severidadeFilter ?? ALL}
          onValueChange={(v) => onSeveridadeChange(v === ALL ? null : (v as Severidade))}
        >
          <SelectTrigger className="bg-slate-900 border-slate-800"><SelectValue placeholder="Severidade" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas severidades</SelectItem>
            {sevOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={categoria} onValueChange={setCategoria}>
          <SelectTrigger className="bg-slate-900 border-slate-800"><SelectValue placeholder="Categoria" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas categorias</SelectItem>
            {catOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={registro} onValueChange={setRegistro}>
          <SelectTrigger className="bg-slate-900 border-slate-800"><SelectValue placeholder="Registro" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos registros</SelectItem>
            {regOptions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input
          placeholder="Buscar na descrição..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="bg-slate-900 border-slate-800"
        />
      </div>

      <Card className="border-slate-800 bg-slate-900">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhum finding com esses filtros
            </div>
          ) : (
            <TooltipProvider>
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-800 hover:bg-transparent">
                    <TableHead>Severidade</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Registro</TableHead>
                    <TableHead>Campo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Impacto R$</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f) => (
                    <TableRow
                      key={f.id}
                      className="cursor-pointer border-slate-800"
                      onClick={() => setSelected(f)}
                    >
                      <TableCell><Badge className={SEV_BADGE[f.severidade]}>{f.severidade}</Badge></TableCell>
                      <TableCell className="text-slate-300">{f.categoria}</TableCell>
                      <TableCell className="text-slate-300">{f.registro ?? "—"}</TableCell>
                      <TableCell className="text-slate-300">{f.campo ?? "—"}</TableCell>
                      <TableCell className="max-w-md text-slate-200">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span>{truncate(f.descricao)}</span>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-md">{f.descricao}</TooltipContent>
                        </Tooltip>
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-100">{fmtBRL(f.impacto_brl)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TooltipProvider>
          )}
        </CardContent>
      </Card>

      <FindingDetailModal
        finding={selected}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}
