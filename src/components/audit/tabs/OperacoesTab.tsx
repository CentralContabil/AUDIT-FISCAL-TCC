import { useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtBRL } from "@/lib/format";
import type { Finding, Severidade } from "@/types/audit-report";
import { grupoDoFinding } from "@/lib/grupos";
import { NotaReference } from "../NotaReference";
import { FindingDetailModal } from "../FindingDetailModal";
import { FindingStatusBadge, FINDING_STATUS_ORDER, FINDING_STATUS_STYLE } from "../FindingStatusBadge";

const SEV_BADGE: Record<Severidade, string> = {
  CRITICA: "bg-red-600 text-white",
  ALTA: "bg-orange-500 text-white",
  MEDIA: "bg-amber-600 text-white",
  BAIXA: "bg-blue-600 text-white",
  INFO: "bg-slate-500 text-white",
};

const ALL = "__all__";

interface Props {
  jobId: string;
  findings: Finding[];
}

export function OperacoesTab({ jobId, findings }: Props) {
  const [selected, setSelected] = useState<Finding | null>(null);
  const [filterCat, setFilterCat] = useState(ALL);
  const [filterReg, setFilterReg] = useState(ALL);
  const [filterStatus, setFilterStatus] = useState<string>(ALL);
  const [busca, setBusca] = useState("");

  const operacoes = useMemo(
    () => findings.filter((f) => grupoDoFinding(f.categoria, f.registro, f.campo) === "operacoes"),
    [findings],
  );

  const cats = useMemo(
    () => Array.from(new Set(operacoes.map((f) => f.categoria))).sort(),
    [operacoes],
  );
  const regs = useMemo(
    () =>
      Array.from(new Set(operacoes.map((f) => f.registro).filter(Boolean) as string[])).sort(),
    [operacoes],
  );

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return operacoes.filter((f) => {
      if (filterCat !== ALL && f.categoria !== filterCat) return false;
      if (filterReg !== ALL && f.registro !== filterReg) return false;
      if (filterStatus !== ALL && (f.status ?? "aberto") !== filterStatus) return false;
      if (q && !f.descricao.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [operacoes, filterCat, filterReg, filterStatus, busca]);

  const totalImpacto = operacoes.reduce((s, f) => s + Number(f.impacto_brl ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ArrowLeftRight className="h-5 w-5 text-violet-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Operações</h2>
          <p className="text-xs text-slate-400">
            CFOP × XML, alíquota interestadual, ICMS-ST/MVA, suspensão/diferimento, C190 × C100.
          </p>
        </div>
      </div>

      {operacoes.length > 0 && (
        <Card className="border-violet-900/40 bg-violet-950/30">
          <CardContent className="flex items-center justify-between gap-4 p-4 text-sm">
            <div>
              <div className="font-semibold text-violet-200">
                {operacoes.length} divergência{operacoes.length === 1 ? "" : "s"} operacional{operacoes.length === 1 ? "" : "is"}
              </div>
              <div className="text-xs text-violet-300/80">
                Impacto estimado: {fmtBRL(totalImpacto)}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
        <Select value={filterCat} onValueChange={setFilterCat}>
          <SelectTrigger className="border-slate-800 bg-slate-900">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas categorias</SelectItem>
            {cats.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterReg} onValueChange={setFilterReg}>
          <SelectTrigger className="border-slate-800 bg-slate-900">
            <SelectValue placeholder="Registro" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos registros</SelectItem>
            {regs.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="border-slate-800 bg-slate-900">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos status</SelectItem>
            {FINDING_STATUS_ORDER.map((s) => (
              <SelectItem key={s} value={s}>
                {FINDING_STATUS_STYLE[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder="Buscar na descrição..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="border-slate-800 bg-slate-900"
        />
      </div>

      <Card className="border-slate-800 bg-slate-900">
        <CardHeader>
          <CardTitle className="text-base text-slate-100">
            Divergências operacionais ({filtered.length} de {operacoes.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {operacoes.length === 0
                ? "Nenhuma divergência operacional ✓"
                : "Nenhum resultado para o filtro atual"}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-slate-800 hover:bg-transparent">
                  <TableHead className="text-slate-400">Sev.</TableHead>
                  <TableHead className="text-slate-400">Status</TableHead>
                  <TableHead className="text-slate-400">Categoria</TableHead>
                  <TableHead className="text-slate-400">Reg.</TableHead>
                  <TableHead className="text-slate-400">Referência</TableHead>
                  <TableHead className="text-slate-400">Descrição</TableHead>
                  <TableHead className="text-right text-slate-400">Impacto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((f) => (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer border-slate-800 hover:bg-slate-800/40"
                    onClick={() => setSelected(f)}
                  >
                    <TableCell>
                      <Badge className={SEV_BADGE[f.severidade]}>{f.severidade}</Badge>
                    </TableCell>
                    <TableCell>
                      <FindingStatusBadge status={f.status} metadata={f.metadata} />
                    </TableCell>
                    <TableCell className="text-xs text-slate-300">{f.categoria}</TableCell>
                    <TableCell className="font-mono text-xs text-slate-400">
                      {f.registro ?? "—"}
                    </TableCell>
                    <TableCell>
                      {f.chave ? (
                        <NotaReference chave={f.chave} compact />
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-xl text-sm text-slate-200">
                      <span className="line-clamp-2">{f.descricao}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-100">
                      {fmtBRL(f.impacto_brl)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <FindingDetailModal
        finding={selected}
        jobId={jobId}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </div>
  );
}
