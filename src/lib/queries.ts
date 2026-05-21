import { db, supabase } from "./supabase";
import type { Finding } from "@/types/audit-report";

export interface JobResumo {
  job_id: string;
  cnpj: string;
  razao_social: string;
  uf: string;
  periodo_ini: string;
  periodo_fim: string;
  status: string;
  qtd_xmls: number | null;
  qtd_registros: number | null;
  qtd_findings: number | null;
  created_at: string;
  updated_at: string | null;
  xmls_processados: number;
  sped_registros: number;
  notas_c100: number;
  itens_c170: number;
  findings_total: number;
  findings_criticas: number;
  findings_altas: number;
  impacto_total: number;
}

export interface ApuracaoE110Calc {
  job_id: string;
  vl_total_debitos_calc: number;
  vl_total_creditos_calc: number;
  vl_saldo_apurado_calc: number;
  vl_total_debitos_declarado: number | null;
  vl_total_creditos_declarado: number | null;
  vl_saldo_apurado_declarado: number | null;
  vl_icms_recolher_declarado: number | null;
  e110_existe: boolean;
}

export interface CancXmlVigente {
  job_id: string;
  chave: string;
  num_doc: string;
  dt_doc: string;
  vl_doc: number;
  sped_cod_sit: string;
  xml_status: string;
  xml_prot_cstat: string | null;
  qtd_eventos_xml: number;
}

export interface XmlSemSped {
  job_id: string;
  chave: string;
  modelo: string;
  numero: string;
  serie: string | null;
  dh_emi: string;
  emit_cnpj: string | null;
  emit_xnome: string | null;
  emit_uf: string | null;
  dest_cnpj: string | null;
  dest_xnome: string | null;
  dest_uf: string | null;
  vnf: number;
  status: string;
}

export interface SpedSemXml {
  job_id: string;
  chave: string;
  modelo: string;
  num_doc: string;
  ser: string | null;
  dt_doc: string;
  vl_doc: number;
  cod_sit: string;
  ind_oper: string | null; // '0' = entrada, '1' = saída
}

export async function fetchJobResumo(jobId: string): Promise<JobResumo | null> {
  const { data, error } = await db()
    .from("v_job_resumo")
    .select("*")
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as JobResumo | null;
}

export async function fetchFindings(
  jobId: string,
  categorias?: string[],
): Promise<Finding[]> {
  let q = db().from("findings").select("*").eq("job_id", jobId);
  if (categorias?.length) q = q.in("categoria", categorias);
  const { data, error } = await q
    .order("severidade", { ascending: true })
    .order("impacto_brl", { ascending: false, nullsFirst: false })
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as unknown as Finding[];
}

export async function fetchApuracaoCalculada(
  jobId: string,
): Promise<ApuracaoE110Calc | null> {
  const { data, error } = await db()
    .from("v_apuracao_e110_calculada")
    .select("*")
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as ApuracaoE110Calc | null;
}

export async function fetchCancelamentosVigentes(
  jobId: string,
): Promise<CancXmlVigente[]> {
  const { data, error } = await db()
    .from("v_sped_canc_xml_vigente")
    .select("*")
    .eq("job_id", jobId)
    .order("vl_doc", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as CancXmlVigente[];
}

export async function fetchXmlSemSped(jobId: string): Promise<XmlSemSped[]> {
  const { data, error } = await db()
    .from("v_xml_sem_sped")
    .select("*")
    .eq("job_id", jobId)
    .order("vnf", { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as XmlSemSped[];
}

export async function fetchSpedSemXml(jobId: string): Promise<SpedSemXml[]> {
  const { data, error } = await db()
    .from("v_sped_sem_xml")
    .select("*")
    .eq("job_id", jobId)
    .order("vl_doc", { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as SpedSemXml[];
}

export interface ProcessJobResult {
  ok: boolean;
  job_id: string;
  duration_ms?: number;
  total_findings?: number;
  all_validations?: Record<string, unknown>;
  sprint1?: Record<string, unknown>;
  error?: string;
}

export async function runProcessJob(
  jobId: string,
): Promise<ProcessJobResult> {
  const { data, error } = await supabase.rpc("process_job" as never, {
    p_job_id: jobId,
  } as never);
  if (error) throw error;
  return data as unknown as ProcessJobResult;
}

export interface CleanupStorageResult {
  ok: boolean;
  mode?: "single" | "orphans";
  job_id?: string;
  removed?: number;
  arquivos_removidos?: number;
  jobs_processados?: number;
  jobs_preservados?: number;
  errors?: string[];
  error?: string;
}

/** Invoca a edge function cleanup-job-storage pra apagar arquivos de 1 job. */
export async function cleanupJobStorage(jobId: string): Promise<CleanupStorageResult> {
  const { data, error } = await supabase.functions.invoke("cleanup-job-storage", {
    body: { job_id: jobId },
  });
  if (error) throw error;
  return (data ?? { ok: false }) as CleanupStorageResult;
}

/** Invoca a edge function cleanup-job-storage pra varrer e limpar TODOS os órfãos. */
export async function cleanupOrphanStorage(): Promise<CleanupStorageResult> {
  const { data, error } = await supabase.functions.invoke("cleanup-job-storage", {
    body: { cleanup_orphans: true },
  });
  if (error) throw error;
  return (data ?? { ok: false }) as CleanupStorageResult;
}

export async function resetJob(jobId: string) {
  const { data, error } = await supabase.rpc("reset_job" as never, {
    p_job_id: jobId,
  } as never);
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Views analíticas e auxiliares (F2)
// ---------------------------------------------------------------------------

export interface CreditoSimplesDivergente {
  job_id: string;
  chave: string;
  num_doc: string;
  dt_doc: string;
  emit_cnpj: string | null;
  emit_xnome: string | null;
  emit_crt: string | null;
  sped_vl_icms: number;
  xml_vcred_icms_sn: number;
  diff: number;
  tolerancia_aplicada: number;
}

export interface TopFornecedor {
  job_id: string;
  cod_part: string;
  nome: string;
  cnpj: string | null;
  uf: string | null;
  qtd_documentos: number;
  total_compras: number;
  total_icms: number;
  pct_icms_medio: number | null;
}

export interface RankingCfop {
  job_id: string;
  cfop: string;
  classificacao: string;
  ocorrencias: number;
  valor_total_operacoes: number;
  valor_total_icms: number;
  valor_total_bc: number;
  aliquota_media: number | null;
  qtd_sem_icms: number;
}

export interface ComposicaoTributaria {
  job_id: string;
  direction: string;
  qtd_xmls: number;
  total_vnf: number;
  total_vbc_icms: number;
  total_icms: number;
  total_ipi: number;
  total_pis: number;
  total_cofins: number;
  total_icms_st: number;
  total_frete: number;
  total_seguro: number;
  total_descontos: number;
  pct_icms: number | null;
  pct_ipi: number | null;
  pct_pis: number | null;
  pct_cofins: number | null;
  pct_carga_total: number | null;
}

export interface EvolucaoDiaria {
  job_id: string;
  data: string;
  qtd_saidas: number;
  qtd_entradas: number;
  vlr_saidas: number | null;
  vlr_entradas: number | null;
  icms_debito: number | null;
  icms_credito_potencial: number | null;
  icms_dia: number;
}

export interface XmlEvento {
  id: string;
  job_id: string;
  chave: string;
  tp_evento: string;
  cod_evento: string;
  n_seq_evento: number | null;
  dh_evento: string | null;
  protocolo: string | null;
  x_correcao: string | null;
  x_just: string | null;
}

export async function fetchCreditoSimplesDivergente(
  jobId: string,
): Promise<CreditoSimplesDivergente[]> {
  const { data, error } = await db()
    .from("v_credito_simples_divergente")
    .select("*")
    .eq("job_id", jobId)
    .order("diff", { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as CreditoSimplesDivergente[];
}

export async function fetchTopFornecedores(
  jobId: string,
  limit = 20,
): Promise<TopFornecedor[]> {
  const { data, error } = await db()
    .from("v_top_fornecedores")
    .select("*")
    .eq("job_id", jobId)
    .order("total_compras", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TopFornecedor[];
}

export async function fetchRankingCfops(
  jobId: string,
  limit = 20,
): Promise<RankingCfop[]> {
  const { data, error } = await db()
    .from("v_ranking_cfops")
    .select("*")
    .eq("job_id", jobId)
    .order("valor_total_operacoes", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as RankingCfop[];
}

export async function fetchComposicaoTributaria(
  jobId: string,
): Promise<ComposicaoTributaria[]> {
  const { data, error } = await db()
    .from("v_composicao_tributaria")
    .select("*")
    .eq("job_id", jobId);
  if (error) throw error;
  return (data ?? []) as ComposicaoTributaria[];
}

export async function fetchEvolucaoDiaria(
  jobId: string,
): Promise<EvolucaoDiaria[]> {
  const { data, error } = await db()
    .from("v_evolucao_diaria")
    .select("*")
    .eq("job_id", jobId)
    .order("data", { ascending: true });
  if (error) throw error;
  return (data ?? []) as EvolucaoDiaria[];
}

export interface CoberturaXmls {
  qtd_xmls: number;
  qtd_c100: number;
  qtd_d100: number;
  qtd_docs_sped: number;
  pct: number;
}

export async function fetchCoberturaXmls(jobId: string): Promise<CoberturaXmls> {
  const [xmls, c100, d100] = await Promise.all([
    db().from("xml_docs").select("*", { count: "exact", head: true }).eq("job_id", jobId),
    db().from("sped_c100").select("*", { count: "exact", head: true })
      .eq("job_id", jobId).not("chv_nfe", "is", null),
    db().from("sped_d100").select("*", { count: "exact", head: true })
      .eq("job_id", jobId).not("chv_cte", "is", null),
  ]);
  if (xmls.error) throw xmls.error;
  if (c100.error) throw c100.error;
  if (d100.error) throw d100.error;
  const qtd_xmls = xmls.count ?? 0;
  const qtd_c100 = c100.count ?? 0;
  const qtd_d100 = d100.count ?? 0;
  const qtd_docs_sped = qtd_c100 + qtd_d100;
  const pct = qtd_docs_sped > 0 ? (qtd_xmls / qtd_docs_sped) * 100 : 0;
  return { qtd_xmls, qtd_c100, qtd_d100, qtd_docs_sped, pct };
}

// ---------------------------------------------------------------------------
// Contexto de finding (item / participante + notas onde aparece)
// ---------------------------------------------------------------------------

export interface ItemContext {
  cod_item: string;
  descr_item: string | null;
  cod_ncm: string | null;
  unid_inv: string | null;
  tipo_item: string | null;
}

export interface ParticipanteContext {
  cod_part: string;
  nome: string | null;
  cnpj: string | null;
  cpf: string | null;
  ie: string | null;
  cod_pais: string | null;
  uf: string | null;
}

export interface NfRelacionada {
  chave: string | null;
  num_doc: string;
  ser: string | null;
  dt_doc: string;
  vl_doc: number;
  ind_oper: string | null;
  cod_part: string | null;
}

export interface NfDocSummary {
  chave: string;
  numero: string;
  serie: string | null;
  status: string;
  direction: string | null;
  dh_emi: string | null;
  emit_cnpj: string | null;
  emit_xnome: string | null;
  emit_uf: string | null;
  dest_cnpj: string | null;
  dest_xnome: string | null;
  dest_uf: string | null;
  vnf: number | null;
  vicms: number | null;
}

export interface NfItem {
  n_item: number;
  c_prod: string | null;
  x_prod: string | null;
  ncm: string | null;
  cfop: string | null;
  u_com: string | null;
  q_com: number | null;
  v_un_com: number | null;
  v_prod: number | null;
  icms_cst: string | null;
  icms_vbc: number | null;
  icms_picms: number | null;
  icms_vicms: number | null;
  inf_ad_prod: string | null;
}

export interface FindingContext {
  tipo: "item" | "participante" | "nf_item" | "nota" | "outros";
  item?: ItemContext;
  participante?: ParticipanteContext;
  nf?: NfDocSummary;
  nf_item?: NfItem;
  notas?: NfRelacionada[];
  qtd_notas_total?: number;
}

function extractCodFromDescricao(desc: string, prefix: "Item" | "Participante"): string | null {
  const re = new RegExp(`${prefix}\\s+(\\S+)`, "i");
  const m = desc.match(re);
  return m ? m[1] : null;
}

export async function fetchFindingContext(
  finding: Finding,
  jobId: string,
): Promise<FindingContext> {
  const registro = (finding.registro ?? "").toUpperCase();

  // PRIORIDADE 1: finding tem chave NF-e → contexto é a NOTA + ITEM da nota
  // (não confundir n_item da NF com cod_item do bloco 0).
  if (finding.chave) {
    const nItemStr = extractCodFromDescricao(finding.descricao ?? "", "Item");
    const nItem = nItemStr ? parseInt(nItemStr, 10) : NaN;

    const docRes = await db()
      .from("xml_docs")
      .select(
        "id,chave,numero,serie,status,direction,dh_emi,emit_cnpj,emit_xnome,emit_uf,dest_cnpj,dest_xnome,dest_uf,vnf,vicms",
      )
      .eq("job_id", jobId)
      .eq("chave", finding.chave)
      .maybeSingle();

    const nf: NfDocSummary | undefined = docRes.data
      ? {
          chave: (docRes.data as { chave: string }).chave,
          numero: (docRes.data as { numero: string }).numero,
          serie: (docRes.data as { serie: string | null }).serie,
          status: (docRes.data as { status: string }).status,
          direction: (docRes.data as { direction: string | null }).direction,
          dh_emi: (docRes.data as { dh_emi: string | null }).dh_emi,
          emit_cnpj: (docRes.data as { emit_cnpj: string | null }).emit_cnpj,
          emit_xnome: (docRes.data as { emit_xnome: string | null }).emit_xnome,
          emit_uf: (docRes.data as { emit_uf: string | null }).emit_uf,
          dest_cnpj: (docRes.data as { dest_cnpj: string | null }).dest_cnpj,
          dest_xnome: (docRes.data as { dest_xnome: string | null }).dest_xnome,
          dest_uf: (docRes.data as { dest_uf: string | null }).dest_uf,
          vnf: Number((docRes.data as { vnf: number | null }).vnf ?? 0),
          vicms: Number((docRes.data as { vicms: number | null }).vicms ?? 0),
        }
      : undefined;

    let nf_item: NfItem | undefined;
    const docId = docRes.data ? (docRes.data as { id: string }).id : null;
    if (docId && Number.isFinite(nItem)) {
      const itemRes = await db()
        .from("xml_items")
        .select(
          "n_item,c_prod,x_prod,ncm,cfop,u_com,q_com,v_un_com,v_prod,icms_cst,icms_vbc,icms_picms,icms_vicms,inf_ad_prod",
        )
        .eq("doc_id", docId)
        .eq("n_item", nItem)
        .maybeSingle();
      if (itemRes.data) {
        const d = itemRes.data as NfItem;
        nf_item = {
          n_item: Number(d.n_item),
          c_prod: d.c_prod,
          x_prod: d.x_prod,
          ncm: d.ncm,
          cfop: d.cfop,
          u_com: d.u_com,
          q_com: d.q_com != null ? Number(d.q_com) : null,
          v_un_com: d.v_un_com != null ? Number(d.v_un_com) : null,
          v_prod: d.v_prod != null ? Number(d.v_prod) : null,
          icms_cst: d.icms_cst,
          icms_vbc: d.icms_vbc != null ? Number(d.icms_vbc) : null,
          icms_picms: d.icms_picms != null ? Number(d.icms_picms) : null,
          icms_vicms: d.icms_vicms != null ? Number(d.icms_vicms) : null,
          inf_ad_prod: d.inf_ad_prod,
        };
      }
    }

    return {
      tipo: nf_item ? "nf_item" : "nota",
      nf,
      nf_item,
    };
  }

  // PRIORIDADE 2: sem chave + registro 0200 → cadastro de item (sped_itens)
  if (registro === "0200" || finding.categoria === "ncm") {
    const cod = extractCodFromDescricao(finding.descricao ?? "", "Item");
    if (cod) {
      const [itemRes, c170Res, c170CountRes] = await Promise.all([
        db().from("sped_itens").select("cod_item,descr_item,cod_ncm,unid_inv,tipo_item")
          .eq("job_id", jobId).eq("cod_item", cod).maybeSingle(),
        db().from("sped_c170")
          .select("c100_id,sped_c100!inner(chv_nfe,num_doc,ser,dt_doc,vl_doc,ind_oper,cod_part,job_id)")
          .eq("job_id", jobId).eq("cod_item", cod).limit(10),
        db().from("sped_c170").select("id", { count: "exact", head: true })
          .eq("job_id", jobId).eq("cod_item", cod),
      ]);
      interface C170Row {
        sped_c100:
          | {
              chv_nfe: string | null;
              num_doc: string;
              ser: string | null;
              dt_doc: string;
              vl_doc: number;
              ind_oper: string | null;
              cod_part: string | null;
            }
          | Array<{
              chv_nfe: string | null;
              num_doc: string;
              ser: string | null;
              dt_doc: string;
              vl_doc: number;
              ind_oper: string | null;
              cod_part: string | null;
            }>;
      }
      const rows = (c170Res.data ?? []) as unknown as C170Row[];
      const notas: NfRelacionada[] = [];
      for (const r of rows) {
        const cs = Array.isArray(r.sped_c100) ? r.sped_c100 : [r.sped_c100];
        for (const c of cs) {
          if (!c) continue;
          notas.push({
            chave: c.chv_nfe,
            num_doc: c.num_doc,
            ser: c.ser ?? null,
            dt_doc: c.dt_doc,
            vl_doc: Number(c.vl_doc ?? 0),
            ind_oper: c.ind_oper ?? null,
            cod_part: c.cod_part ?? null,
          });
        }
      }
      // Dedupe por chave/num_doc — um item pode aparecer várias vezes na mesma NF
      const seen = new Set<string>();
      const unicas = notas.filter((n) => {
        const k = `${n.chave ?? "x"}-${n.num_doc}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      return {
        tipo: "item",
        item: (itemRes.data as ItemContext) ?? { cod_item: cod, descr_item: null, cod_ncm: null, unid_inv: null, tipo_item: null },
        notas: unicas,
        qtd_notas_total: c170CountRes.count ?? unicas.length,
      };
    }
  }

  // Participante: 0150
  if (registro === "0150" || (finding.campo ?? "").toLowerCase().includes("cnpj") || (finding.campo ?? "").toLowerCase().includes("cpf")) {
    const cod = extractCodFromDescricao(finding.descricao ?? "", "Participante");
    if (cod) {
      const [partRes, c100Res, c100CountRes] = await Promise.all([
        db().from("sped_participantes").select("cod_part,nome,cnpj,cpf,ie,cod_pais,uf")
          .eq("job_id", jobId).eq("cod_part", cod).maybeSingle(),
        db().from("sped_c100").select("chv_nfe,num_doc,ser,dt_doc,vl_doc,ind_oper,cod_part")
          .eq("job_id", jobId).eq("cod_part", cod).limit(10)
          .order("vl_doc", { ascending: false, nullsFirst: false }),
        db().from("sped_c100").select("id", { count: "exact", head: true })
          .eq("job_id", jobId).eq("cod_part", cod),
      ]);
      const notas = (c100Res.data ?? []).map((c: Record<string, unknown>) => ({
        chave: c.chv_nfe as string | null,
        num_doc: c.num_doc as string,
        ser: (c.ser as string) ?? null,
        dt_doc: c.dt_doc as string,
        vl_doc: Number(c.vl_doc ?? 0),
        ind_oper: (c.ind_oper as string) ?? null,
        cod_part: (c.cod_part as string) ?? null,
      })) as NfRelacionada[];
      return {
        tipo: "participante",
        participante: (partRes.data as ParticipanteContext) ?? { cod_part: cod, nome: null, cnpj: null, cpf: null, ie: null, cod_pais: null, uf: null },
        notas,
        qtd_notas_total: c100CountRes.count ?? notas.length,
      };
    }
  }

  return { tipo: "outros" };
}

export async function fetchXmlEventos(jobId: string): Promise<XmlEvento[]> {
  const { data, error } = await db()
    .from("xml_eventos")
    .select("*")
    .eq("job_id", jobId)
    .order("dh_evento", { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as XmlEvento[];
}
