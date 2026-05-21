import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { FileWarning, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { fmtBRL, friendlyError, formatCnpj } from "@/lib/format";
import {
  fetchSpedSemXml,
  fetchXmlSemSped,
  type SpedSemXml,
  type XmlSemSped,
} from "@/lib/queries";
import { NotaReference } from "../NotaReference";

const COD_SIT_LABEL: Record<string, string> = {
  "00": "Normal",
  "01": "Extemporâneo",
  "02": "Cancelado",
  "03": "Cancelado extemporâneo",
  "04": "Denegado",
  "05": "Inutilizado",
  "06": "Complementar",
  "08": "Regime especial",
};

interface Props {
  jobId: string;
}

export function OmissoesTab({ jobId }: Props) {
  const [xmlList, setXmlList] = useState<XmlSemSped[] | null>(null);
  const [spedList, setSpedList] = useState<SpedSemXml[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setXmlList(null);
    setSpedList(null);
    (async () => {
      try {
        const [xs, ss] = await Promise.all([
          fetchXmlSemSped(jobId),
          fetchSpedSemXml(jobId),
        ]);
        if (cancel) return;
        setXmlList(xs);
        setSpedList(ss);
      } catch (e) {
        if (!cancel) setError(friendlyError(e));
      }
    })();
    return () => {
      cancel = true;
    };
  }, [jobId]);

  const xmlTotal = (xmlList ?? []).reduce((s, x) => s + Number(x.vnf ?? 0), 0);
  const spedTotal = (spedList ?? []).reduce((s, x) => s + Number(x.vl_doc ?? 0), 0);

  // Breakdown por direção (entrada vs saída) — distingue "upload incompleto"
  // (entradas faltantes) de "ocultação fiscal" (saídas faltantes).
  const spedBreakdown = useMemo(() => {
    const list = spedList ?? [];
    let entradaQtd = 0, entradaVlr = 0;
    let saidaQtd = 0, saidaVlr = 0;
    let outraQtd = 0, outraVlr = 0;
    let nfeQtd = 0, cteQtd = 0;
    for (const s of list) {
      const v = Number(s.vl_doc ?? 0);
      if (s.ind_oper === "0") { entradaQtd++; entradaVlr += v; }
      else if (s.ind_oper === "1") { saidaQtd++; saidaVlr += v; }
      else { outraQtd++; outraVlr += v; }
      if (s.modelo === "55") nfeQtd++;
      else if (s.modelo === "57") cteQtd++;
    }
    const pctEntrada = list.length > 0 ? (entradaQtd / list.length) * 100 : 0;
    return {
      entradaQtd, entradaVlr,
      saidaQtd, saidaVlr,
      outraQtd, outraVlr,
      nfeQtd, cteQtd,
      pctEntrada,
      tudoEntrada: list.length > 0 && saidaQtd === 0 && outraQtd === 0,
      maioriaEntrada: pctEntrada >= 80,
    };
  }, [spedList]);

  if (error) {
    return (
      <Card className="border-red-800 bg-red-950/40">
        <CardContent className="p-6 text-sm text-red-300">{error}</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <FileWarning className="h-5 w-5 text-emerald-300" />
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Omissões de escrituração</h2>
          <p className="text-xs text-slate-400">
            Documentos com discrepância entre o que foi autorizado pela SEFAZ e o que foi escriturado no SPED.
          </p>
        </div>
      </div>

      <Tabs defaultValue="xml_sem_sped">
        <TabsList className="bg-slate-900">
          <TabsTrigger value="xml_sem_sped">
            XML sem SPED ({xmlList?.length ?? "…"})
          </TabsTrigger>
          <TabsTrigger value="sped_sem_xml">
            SPED sem XML ({spedList?.length ?? "…"})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="xml_sem_sped" className="space-y-3">
          <Card className="border-emerald-900/60 bg-emerald-950/30">
            <CardContent className="p-4 text-sm">
              <div className="font-semibold text-emerald-200">
                {xmlList?.length ?? 0} XMLs autorizados não foram escriturados
              </div>
              <div className="text-xs text-emerald-300/80">
                Valor total não escriturado: {fmtBRL(xmlTotal)}
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Cada um desses XMLs existe na SEFAZ mas não tem C100/D100 correspondente. Provável omissão de escrituração.
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900">
            <CardContent className="p-0">
              {xmlList === null ? (
                <div className="space-y-2 p-4">
                  <Skeleton className="h-10 w-full bg-slate-800" />
                  <Skeleton className="h-10 w-full bg-slate-800" />
                </div>
              ) : xmlList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  Nenhum XML órfão ✓
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">Nota</TableHead>
                      <TableHead className="text-slate-400">Modelo</TableHead>
                      <TableHead className="text-slate-400">Emissão</TableHead>
                      <TableHead className="text-slate-400">Emitente</TableHead>
                      <TableHead className="text-slate-400">Destinatário</TableHead>
                      <TableHead className="text-right text-slate-400">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {xmlList.map((x) => (
                      <TableRow key={x.chave} className="border-slate-800 hover:bg-slate-800/40">
                        <TableCell>
                          <NotaReference
                            numero={x.numero}
                            chave={x.chave}
                            emit={x.emit_xnome ?? undefined}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">{x.modelo}</TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {x.dh_emi ? format(new Date(x.dh_emi), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate text-sm text-slate-200">
                          <div className="font-medium">{x.emit_xnome ?? "—"}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {x.emit_cnpj ? formatCnpj(x.emit_cnpj) : ""} {x.emit_uf}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate text-xs text-slate-300">
                          {x.dest_xnome ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-100">
                          {fmtBRL(x.vnf)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sped_sem_xml" className="space-y-3">
          {spedBreakdown.tudoEntrada || spedBreakdown.maioriaEntrada ? (
            <Card className="border-sky-700/60 bg-sky-950/40">
              <CardContent className="flex items-start gap-3 p-4 text-sm">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
                <div className="space-y-2">
                  <div className="font-semibold text-sky-100">
                    Provavelmente upload incompleto — não é irregularidade da empresa
                  </div>
                  <p className="text-xs leading-relaxed text-sky-200/90">
                    {spedBreakdown.tudoEntrada
                      ? "Todos os "
                      : `${spedBreakdown.pctEntrada.toFixed(0)}% dos `}
                    {spedList?.length} lançamentos sem XML correspondente são
                    de <strong className="text-sky-100">entrada</strong>
                    {spedBreakdown.nfeQtd > 0 && spedBreakdown.cteQtd > 0
                      ? ` (${spedBreakdown.nfeQtd} NFe + ${spedBreakdown.cteQtd} CT-e)`
                      : spedBreakdown.nfeQtd > 0
                        ? ` (${spedBreakdown.nfeQtd} NFe modelo 55)`
                        : spedBreakdown.cteQtd > 0
                          ? ` (${spedBreakdown.cteQtd} CT-e modelo 57)`
                          : ""}
                    , ou seja, são XMLs <strong>recebidos de terceiros</strong> que não
                    foram enviados no upload. O SPED escritura tudo certo — falta apenas o acervo de
                    XMLs de fornecedores. Para análise fiscal completa de entrada
                    (créditos ICMS, manifestação do destinatário, validação de CFOP/NCM),
                    solicite os XMLs de NF-e e CT-e recebidos.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1 text-xs text-sky-300/80">
                    <span>
                      <span className="font-mono font-bold text-sky-100">{spedBreakdown.entradaQtd}</span> entradas
                      ({fmtBRL(spedBreakdown.entradaVlr)})
                    </span>
                    {spedBreakdown.saidaQtd > 0 && (
                      <span>
                        <span className="font-mono font-bold text-amber-300">
                          {spedBreakdown.saidaQtd}
                        </span>{" "}
                        saídas ({fmtBRL(spedBreakdown.saidaVlr)})
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-blue-900/60 bg-blue-950/30">
              <CardContent className="p-4 text-sm">
                <div className="font-semibold text-blue-200">
                  {spedList?.length ?? 0} lançamentos no SPED sem XML correspondente
                </div>
                <div className="text-xs text-blue-300/80">
                  Valor total: {fmtBRL(spedTotal)}
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Notas escrituradas mas cujos XMLs não foram enviados. Pode indicar XML faltante no upload ou inconsistência de chave.
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                  <span>
                    Entradas: <span className="font-mono text-slate-200">{spedBreakdown.entradaQtd}</span>{" "}
                    ({fmtBRL(spedBreakdown.entradaVlr)})
                  </span>
                  <span>
                    Saídas: <span className="font-mono text-amber-300">{spedBreakdown.saidaQtd}</span>{" "}
                    ({fmtBRL(spedBreakdown.saidaVlr)})
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-slate-800 bg-slate-900">
            <CardContent className="p-0">
              {spedList === null ? (
                <div className="space-y-2 p-4">
                  <Skeleton className="h-10 w-full bg-slate-800" />
                  <Skeleton className="h-10 w-full bg-slate-800" />
                </div>
              ) : spedList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  Todos os lançamentos do SPED têm XML correspondente ✓
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">Nota</TableHead>
                      <TableHead className="text-slate-400">Direção</TableHead>
                      <TableHead className="text-slate-400">Modelo</TableHead>
                      <TableHead className="text-slate-400">Série</TableHead>
                      <TableHead className="text-slate-400">Data</TableHead>
                      <TableHead className="text-slate-400">Situação</TableHead>
                      <TableHead className="text-right text-slate-400">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {spedList.map((s) => (
                      <TableRow
                        key={`${s.chave}-${s.num_doc}`}
                        className="border-slate-800 hover:bg-slate-800/40"
                      >
                        <TableCell>
                          <NotaReference numero={s.num_doc} chave={s.chave} />
                        </TableCell>
                        <TableCell>
                          {s.ind_oper === "0" ? (
                            <Badge variant="outline" className="border-sky-700/60 text-sky-300">
                              Entrada
                            </Badge>
                          ) : s.ind_oper === "1" ? (
                            <Badge variant="outline" className="border-amber-700/60 text-amber-300">
                              Saída
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {s.modelo}{" "}
                          <span className="text-[10px] text-slate-500">
                            {s.modelo === "55" ? "NFe" : s.modelo === "57" ? "CT-e" : ""}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">{s.ser ?? "—"}</TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {s.dt_doc ? format(new Date(s.dt_doc), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-slate-700 text-slate-300">
                            {s.cod_sit} · {COD_SIT_LABEL[s.cod_sit] ?? "?"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-100">
                          {fmtBRL(s.vl_doc)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
