export type Severidade = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA" | "INFO";

export type FindingStatus =
  | "aberto"
  | "em_revisao"
  | "aceito"
  | "contestado"
  | "corrigido"
  | "dispensado";

export interface FindingMetadata {
  audit_note?: string;
  audited_at?: string;
  audited_by?: string;
  [key: string]: unknown;
}

export interface Finding {
  id: string;
  chave: string | null;
  bloco: string | null;
  registro: string | null;
  campo: string | null;
  categoria: string;
  descricao: string;
  severidade: Severidade;
  impacto_brl: number | null;
  valor_sped: string | null;
  valor_xml: string | null;
  diferenca: number | null;
  fundamento: string | null;
  acao_corretiva: string | null;
  status: FindingStatus;
  metadata: FindingMetadata | null;
}

export interface AuditReport {
  job_id: string;
  gerado_em: string;
  escopo: {
    cnpj: string;
    razao_social: string;
    uf: string;
    periodo_ini: string;
    periodo_fim: string;
    qtd_xmls: number;
    xmls_processados: number;
    qtd_registros: number;
    notas_c100: number;
    itens_c170: number;
    qtd_findings: number;
    impacto_total: number;
    status: string;
  };
  resumo_executivo: {
    criticas: number;
    altas: number;
    medias: number;
    baixas: number;
    total_findings: number;
    impacto_total: number;
  };
  findings_por_severidade: Record<Severidade, { qtd: number; impacto: number }>;
  findings_por_categoria: Record<string, { qtd: number; impacto: number }>;
  top_findings: Finding[];
  documentos_ausentes: {
    xml_sem_sped: Array<{ chave: string; modelo: string; numero: number; emit_xnome: string; vnf: number; dh_emi: string }>;
    sped_sem_xml: Array<{ chave: string; modelo: string; num_doc: string; ser: string; dt_doc: string; vl_doc: number; cod_sit: string }>;
    cancelados_escriturados: Array<{ chave: string; num_doc: string; dt_doc: string; vl_doc: number; cod_sit: string }>;
  };
  recalculos: {
    e110: {
      saldo_calculado: number | null;
      debito_calculado: number;
      credito_calculado: number;
      saldo_declarado: number | null;
      debito_declarado: number | null;
      credito_declarado: number | null;
      diff_debito: number | null;
      diff_credito: number | null;
    };
    e210: {
      retencao_calculada: number;
      retencao_declarada: number | null;
      diff: number | null;
    };
  };
}
