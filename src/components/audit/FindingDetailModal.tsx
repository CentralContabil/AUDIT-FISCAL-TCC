import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { fmtBRL, fmtChaveNFe, formatCnpj } from "@/lib/format";
import {
  fetchFindingContext,
  type FindingContext,
} from "@/lib/queries";
import type { Finding, Severidade } from "@/types/audit-report";
import { FindingStatusBadge, FINDING_STATUS_STYLE } from "./FindingStatusBadge";
import { NotaReference } from "./NotaReference";

const SEV_BADGE: Record<Severidade, string> = {
  CRITICA: "bg-red-600 text-white",
  ALTA: "bg-orange-500 text-white",
  MEDIA: "bg-amber-600 text-white",
  BAIXA: "bg-blue-600 text-white",
  INFO: "bg-gray-500 text-white",
};

interface Props {
  finding: Finding | null;
  jobId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FindingDetailModal({ finding, jobId, open, onOpenChange }: Props) {
  const [ctx, setCtx] = useState<FindingContext | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(false);

  useEffect(() => {
    let cancel = false;
    if (!finding || !open || !jobId) {
      setCtx(null);
      return;
    }
    setCtx(null);
    setLoadingCtx(true);
    (async () => {
      try {
        const c = await fetchFindingContext(finding, jobId);
        if (!cancel) setCtx(c);
      } catch {
        if (!cancel) setCtx(null);
      } finally {
        if (!cancel) setLoadingCtx(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [finding, jobId, open]);

  if (!finding) return null;
  const hasDiv =
    finding.valor_sped !== null ||
    finding.valor_xml !== null ||
    finding.diferenca !== null ||
    finding.impacto_brl !== null;

  const audit = finding.metadata?.audit_note ? finding.metadata : null;
  const status = finding.status ?? "aberto";
  const statusStyle = FINDING_STATUS_STYLE[status];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto border-slate-800 bg-slate-900 text-slate-200">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={SEV_BADGE[finding.severidade]}>{finding.severidade}</Badge>
            <FindingStatusBadge status={status} size="md" />
            <DialogTitle className="text-base text-slate-100">
              {finding.categoria} · {finding.registro ?? "—"} · {finding.campo ?? "—"}
            </DialogTitle>
          </div>
        </DialogHeader>

        {audit && (
          <section className={`space-y-2 rounded-md border ${statusStyle.ring} ${statusStyle.bg} p-4`}>
            <div className={`text-xs font-semibold uppercase tracking-wide ${statusStyle.text}`}>
              Resultado da auditoria · {statusStyle.label}
            </div>
            <p className={`text-sm leading-relaxed ${statusStyle.text}`}>{audit.audit_note}</p>
            <div className="flex flex-wrap gap-4 pt-1 text-[10px] opacity-70">
              {audit.audited_by && (
                <span>
                  por <span className="font-mono">{audit.audited_by as string}</span>
                </span>
              )}
              {audit.audited_at && (
                <span>
                  em{" "}
                  {new Date(audit.audited_at as string).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              )}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h4 className="text-xs uppercase text-slate-500">Identificação</h4>
          <div className="rounded border border-slate-800 bg-slate-950 p-3 text-sm">
            {finding.chave ? (
              <div className="font-mono text-xs text-slate-300">{fmtChaveNFe(finding.chave)}</div>
            ) : (
              <div className="text-xs italic text-slate-500">
                Sem chave NF-e direta — finding aplica-se a {ctx?.tipo === "item" ? "um item do bloco 0" : ctx?.tipo === "participante" ? "um participante do bloco 0" : "registro do SPED"}.
              </div>
            )}
            <div className="mt-1 text-xs text-slate-400">
              Bloco: {finding.bloco ?? "—"} · Registro: {finding.registro ?? "—"}
              {finding.campo && <> · Campo: <span className="font-mono">{finding.campo}</span></>}
            </div>
          </div>
        </section>

        {/* Contexto extra: NF + item da NF (quando tem chave), ou item/participante de cadastro */}
        {loadingCtx ? (
          <Skeleton className="h-24 w-full bg-slate-800" />
        ) : (ctx?.tipo === "nf_item" || ctx?.tipo === "nota") && ctx.nf ? (
          <>
            <section className="space-y-2">
              <h4 className="text-xs uppercase text-slate-500">Nota Fiscal</h4>
              <div className="grid grid-cols-[120px_1fr] gap-2 rounded border border-slate-800 bg-slate-950 p-3 text-sm">
                <div className="text-slate-400">Número / Série</div>
                <div className="font-semibold text-slate-100">
                  {ctx.nf.numero}{ctx.nf.serie ? ` · Série ${ctx.nf.serie}` : ""}
                </div>
                <div className="text-slate-400">Emissão</div>
                <div className="text-slate-200">
                  {ctx.nf.dh_emi ? format(new Date(ctx.nf.dh_emi), "dd/MM/yyyy HH:mm") : "—"}
                </div>
                <div className="text-slate-400">Direção / Status</div>
                <div className="flex items-center gap-2 text-slate-200">
                  {ctx.nf.direction && (
                    <Badge
                      variant="outline"
                      className={
                        ctx.nf.direction === "entrada"
                          ? "border-sky-700/60 text-sky-300"
                          : "border-amber-700/60 text-amber-300"
                      }
                    >
                      {ctx.nf.direction === "entrada" ? "Entrada" : "Saída"}
                    </Badge>
                  )}
                  <span className="text-xs">{ctx.nf.status}</span>
                </div>
                <div className="text-slate-400">Emitente</div>
                <div className="text-slate-200">
                  {ctx.nf.emit_xnome ?? "—"}
                  {ctx.nf.emit_cnpj && (
                    <span className="ml-2 font-mono text-[10px] text-slate-500">
                      {formatCnpj(ctx.nf.emit_cnpj)} · {ctx.nf.emit_uf ?? "—"}
                    </span>
                  )}
                </div>
                <div className="text-slate-400">Destinatário</div>
                <div className="text-slate-200">
                  {ctx.nf.dest_xnome ?? "—"}
                  {ctx.nf.dest_cnpj && (
                    <span className="ml-2 font-mono text-[10px] text-slate-500">
                      {formatCnpj(ctx.nf.dest_cnpj)} · {ctx.nf.dest_uf ?? "—"}
                    </span>
                  )}
                </div>
                <div className="text-slate-400">Valor NF</div>
                <div className="font-mono font-semibold text-slate-100">
                  {fmtBRL(ctx.nf.vnf)}
                </div>
              </div>
            </section>

            {ctx.tipo === "nf_item" && ctx.nf_item && (
              <section className="space-y-2">
                <h4 className="text-xs uppercase text-slate-500">
                  Item {ctx.nf_item.n_item} da Nota Fiscal
                </h4>
                <div className="grid grid-cols-[120px_1fr] gap-2 rounded border border-slate-800 bg-slate-950 p-3 text-sm">
                  <div className="text-slate-400">Cód. Produto</div>
                  <div className="font-mono text-slate-200">{ctx.nf_item.c_prod ?? "—"}</div>
                  <div className="text-slate-400">Descrição</div>
                  <div className="text-slate-200">{ctx.nf_item.x_prod ?? "—"}</div>
                  <div className="text-slate-400">NCM / CFOP</div>
                  <div className="font-mono text-slate-200">
                    {ctx.nf_item.ncm ?? "—"} / {ctx.nf_item.cfop ?? "—"}
                  </div>
                  <div className="text-slate-400">Quantidade</div>
                  <div className="text-slate-200">
                    {ctx.nf_item.q_com ?? "—"} {ctx.nf_item.u_com ?? ""}
                  </div>
                  <div className="text-slate-400">Valor Unit. / Total</div>
                  <div className="text-slate-200">
                    {fmtBRL(ctx.nf_item.v_un_com)} · <strong>{fmtBRL(ctx.nf_item.v_prod)}</strong>
                  </div>
                  <div className="text-slate-400">CST ICMS</div>
                  <div className="font-mono text-slate-200">{ctx.nf_item.icms_cst ?? "—"}</div>
                  <div className="text-slate-400">BC / Alíq / ICMS</div>
                  <div className="text-slate-200">
                    {fmtBRL(ctx.nf_item.icms_vbc)} ·{" "}
                    {ctx.nf_item.icms_picms != null ? `${ctx.nf_item.icms_picms}%` : "—"} ·{" "}
                    {fmtBRL(ctx.nf_item.icms_vicms)}
                  </div>
                  <div className="text-slate-400">infAdProd</div>
                  <div className="text-slate-200">
                    {ctx.nf_item.inf_ad_prod
                      ? (
                        <span className="font-mono text-xs">{ctx.nf_item.inf_ad_prod}</span>
                      )
                      : (
                        <span className="italic text-red-400/80">vazio</span>
                      )}
                  </div>
                </div>
              </section>
            )}
          </>
        ) : ctx?.tipo === "item" && ctx.item ? (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">Item afetado (cadastro · Bloco 0)</h4>
            <div className="grid grid-cols-[120px_1fr] gap-2 rounded border border-slate-800 bg-slate-950 p-3 text-sm">
              <div className="text-slate-400">Cód. Item</div>
              <div className="font-mono text-slate-200">{ctx.item.cod_item}</div>
              <div className="text-slate-400">Descrição</div>
              <div className="text-slate-200">{ctx.item.descr_item ?? "—"}</div>
              <div className="text-slate-400">NCM no SPED</div>
              <div className="font-mono text-slate-200">{ctx.item.cod_ncm ?? "—"}</div>
              {ctx.item.unid_inv && (
                <>
                  <div className="text-slate-400">Unidade</div>
                  <div className="text-slate-200">{ctx.item.unid_inv}</div>
                </>
              )}
              {ctx.item.tipo_item && (
                <>
                  <div className="text-slate-400">Tipo</div>
                  <div className="text-slate-200">{ctx.item.tipo_item}</div>
                </>
              )}
            </div>
          </section>
        ) : ctx?.tipo === "participante" && ctx.participante ? (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">Participante</h4>
            <div className="grid grid-cols-[120px_1fr] gap-2 rounded border border-slate-800 bg-slate-950 p-3 text-sm">
              <div className="text-slate-400">Cód. Part.</div>
              <div className="font-mono text-slate-200">{ctx.participante.cod_part}</div>
              <div className="text-slate-400">Nome</div>
              <div className="text-slate-200">{ctx.participante.nome ?? "—"}</div>
              <div className="text-slate-400">CNPJ / CPF</div>
              <div className="font-mono text-slate-200">
                {ctx.participante.cnpj
                  ? formatCnpj(ctx.participante.cnpj)
                  : ctx.participante.cpf ?? "—"}
              </div>
              {ctx.participante.ie && (
                <>
                  <div className="text-slate-400">IE</div>
                  <div className="font-mono text-slate-200">{ctx.participante.ie}</div>
                </>
              )}
              <div className="text-slate-400">UF / País</div>
              <div className="text-slate-200">
                {ctx.participante.uf ?? "—"}
                {ctx.participante.cod_pais && ctx.participante.cod_pais !== "1058" && (
                  <Badge variant="outline" className="ml-2 border-sky-700 text-sky-300">
                    estrangeiro · cod_pais {ctx.participante.cod_pais}
                  </Badge>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {/* Notas relacionadas (item ou participante) */}
        {ctx?.notas && ctx.notas.length > 0 && (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">
              {ctx.tipo === "item"
                ? `Notas onde este item aparece (${ctx.qtd_notas_total} total · top ${ctx.notas.length})`
                : `Notas com este participante (${ctx.qtd_notas_total} total · top ${ctx.notas.length})`}
            </h4>
            <div className="space-y-1 rounded border border-slate-800 bg-slate-950 p-3">
              {ctx.notas.map((n, i) => (
                <div
                  key={`${n.chave ?? "x"}-${n.num_doc}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 py-1.5 last:border-0"
                >
                  <NotaReference numero={n.num_doc} chave={n.chave} compact />
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    {n.dt_doc && <span>{format(new Date(n.dt_doc), "dd/MM/yyyy")}</span>}
                    {n.ind_oper && (
                      <Badge
                        variant="outline"
                        className={
                          n.ind_oper === "0"
                            ? "border-sky-700/60 text-sky-300"
                            : "border-amber-700/60 text-amber-300"
                        }
                      >
                        {n.ind_oper === "0" ? "Entrada" : "Saída"}
                      </Badge>
                    )}
                    <span className="font-mono text-slate-200">{fmtBRL(n.vl_doc)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {hasDiv && (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">Divergência</h4>
            <div className="grid grid-cols-2 gap-2 rounded border border-slate-800 bg-slate-950 p-3 text-sm">
              <div className="text-slate-400">Valor SPED</div>
              <div className="text-slate-200">{finding.valor_sped ?? "—"}</div>
              <div className="text-slate-400">Valor XML</div>
              <div className="text-slate-200">{finding.valor_xml ?? "—"}</div>
              <div className="text-slate-400">Diferença</div>
              <div className="text-slate-200">{finding.diferenca != null ? fmtBRL(finding.diferenca) : "—"}</div>
              <div className="text-slate-400">Impacto R$</div>
              <div className="font-semibold text-slate-100">{fmtBRL(finding.impacto_brl)}</div>
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h4 className="text-xs uppercase text-slate-500">Descrição</h4>
          <p className="text-sm text-slate-200">{finding.descricao}</p>
        </section>

        {finding.fundamento && (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">Fundamento legal</h4>
            <p className="text-sm italic text-slate-400">{finding.fundamento}</p>
          </section>
        )}

        {finding.acao_corretiva && (
          <section className="space-y-2">
            <h4 className="text-xs uppercase text-slate-500">Ação corretiva</h4>
            <div className="border-l-4 border-green-500 bg-green-950/40 p-3 text-sm text-green-200">
              {finding.acao_corretiva}
            </div>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
