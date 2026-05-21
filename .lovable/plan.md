## Objetivo

Substituir a chamada à RPC `fn_generate_report_metrics` (que está retornando erro de permissão) por queries diretas a `audit_fiscal.v_job_resumo` e `audit_fiscal.findings`. Manter toda a UI já criada (header, cards de severidade, tabela com filtros, modal, exportação) e o fluxo de Upload / Iniciar / Reauditar / Deletar intacto.

## Mudanças

### 1. `src/components/audit/ResultadoTab.tsx` — refatorar o data-fetch

Trocar o `useEffect` para fazer 2 queries Supabase em paralelo:

```ts
const [{ data: resumo }, { data: findings }] = await Promise.all([
  supabase.schema("audit_fiscal" as never)
    .from("v_job_resumo").select("*").eq("job_id", jobId).single(),
  supabase.schema("audit_fiscal" as never)
    .from("findings").select("*").eq("job_id", jobId)
    .order("severidade", { ascending: true })
    .order("impacto_brl", { ascending: false, nullsFirst: false }),
]);
```

Em seguida montar localmente o objeto `AuditReport` esperado pelos componentes filhos:

- `escopo` ← campos de `v_job_resumo` (cnpj, razao_social, uf, periodo_ini, periodo_fim, status, qtd_xmls/xmls_processados, qtd_registros/sped_registros)
- `findings_por_severidade` ← reduce sobre `findings` (qtd + soma de impacto_brl) por `CRITICA/ALTA/MEDIA/BAIXA/INFO`
- `findings_por_categoria` ← reduce por `categoria`
- `top_findings` ← findings já ordenados (limitar a 500 no client se quisermos paridade)
- `documentos_ausentes` ← `[]` (vazio por enquanto — a view `v_sped_sem_xml`/`v_xml_sem_sped` pode ser plugada depois se desejado)
- `recalculos` ← `[]` (idem; tem `sped_e110/e210` mas não há cálculo direto sem RPC — deixar vazio para não quebrar UI)

As seções "Documentos ausentes" e "Recálculos E110/E210" continuam renderizando, mostrando o estado vazio amigável que os componentes atuais já tratam.

### 2. Manter intactos

- `audit.$id.tsx` (Upload / Iniciar Auditoria / Reauditar / Deletar e botão de cópia do ID)
- `EscopoHeader`, `ExportButtons`, `SeverityCards`, `FindingsSection`, `FindingDetailModal`, `DocsAusentesSection`, `RecalculosSection`
- Edge function `n8n-proxy` e o fluxo de auditoria

### 3. Tipos

`src/types/audit-report.ts` permanece igual; apenas montamos o objeto a partir das duas queries.

## Por que assim

- Resolve o erro "Você não tem permissão para esta ação" (a RPC/view `fn_generate_report_metrics` continua disparando o erro mesmo após GRANTs), trocando por leituras simples nas tabelas/view base com RLS já funcionando.
- Mantém 100% da UI já entregue.
- Não introduz dependência de novo objeto no banco.

## Não muda

Upload, Reauditar, Deletar, n8n-proxy, autenticação, design tokens.
