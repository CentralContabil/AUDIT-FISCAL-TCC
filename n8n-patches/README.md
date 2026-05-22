# n8n Patches — Audit Fiscal workflow

Patches manuais para o workflow `AUDIT FISCAL` (ID `esVCmW2rvW9QTY1z`) hospedado em
`https://n8n.vps.central-rnc.com.br`.

Cada patch fica em um arquivo `.js` correspondente ao código que vai dentro do nó.
A aplicação é manual (copiar-colar no editor) porque o workflow tem 45 nós e o SDK
do n8n-mcp exigiria reescrever tudo só pra trocar um `jsCode` de um node Code.

---

## extract-xml-fields-v5.js — suporte a CT-e

**Nó alvo:** `Extract XML Fields (pj)` (ramo `process_job` do dispatcher)
**Versão anterior:** v4 (apenas NF-e + eventos NF-e)
**Motivo:** o parser fazia `continue` silencioso para CT-e (modelo 57) porque
testava só `data.nfeProc || data.NFe`. Os XMLs de CT-e (estrutura `<cteProc><CTe><infCte>`)
nunca entravam no `xml_docs`. Em medições reais com a FORMASET, **21 de 21 CT-e
(100%) ficaram fora do banco**.

### O que muda

| Antes (v4) | Depois (v5) |
|------------|-------------|
| Detecta 3 formatos: `procEventoNFe`, `nfeProc`, `NFe` | Detecta 4 formatos: + `cteProc` / `CTe` |
| Modelo 57 estava na whitelist mas era inalcançável | Modelo 57 processado, vai pra `xml_docs` |
| `vnf`, `vicms` populados só pra NF-e | CT-e popula `vnf=vTPrest`, `vfrete=vTPrest`, `vprod=vRec`, `vicms` extraído de `imp.ICMS.*` (qualquer subgrupo) |
| `direction` da NF-e via `ide.tpNF` | CT-e: `direction='entrada'` por padrão (frete é custo). Refinar via tomador se necessário |

### Como aplicar

1. Abrir https://n8n.vps.central-rnc.com.br/workflow/esVCmW2rvW9QTY1z
2. Localizar o nó **`Extract XML Fields (pj)`** (ramo do `process_job`,
   logo após `XML Parse (pj)`)
3. Clicar no nó pra abrir os parâmetros
4. No campo **JS Code**, selecionar tudo (Ctrl+A) e apagar
5. Copiar o conteúdo de `extract-xml-fields-v5.js` (deste diretório) e colar
6. **Save** no canto superior direito do nó
7. **Publish** o workflow (toggle no topo da página) — sem isso a versão antiga continua rodando

### Como validar depois de aplicar

Reprocessar o job da FORMASET (`46847b3d-3d9f-4fbd-ab18-d502fb9973de`) e conferir:

```sql
-- Antes: 0 CT-e, 55 NF-e
-- Depois esperado: 21 CT-e + (>=55) NF-e

SELECT modelo, COUNT(*) AS qtd
FROM audit_fiscal.xml_docs
WHERE job_id = '46847b3d-3d9f-4fbd-ab18-d502fb9973de'
GROUP BY modelo;
```

### Notas técnicas

- O CT-e usa `_kind: 'nfe'` no output (mesma flag das NF-e) pra cair na false branch
  do IF `É Evento? (pj)` e ir pro `Insert XML Docs (batch) (pj)`. Funciona porque o
  enum `audit_fiscal.doc_model` aceita `'57'`.
- A coluna `vfrete` no `xml_docs` recebe `vPrest.vTPrest` do CT-e. Pra validators
  futuros que queiram somar frete contratado, basta `SUM(vfrete) WHERE modelo='57'`.
- `direction` é fixo em `'entrada'` para CT-e. Pra refinar quando o cliente é
  prestador (caso raro de transportadora), comparar `emit.CNPJ` com o CNPJ do
  job antes da inserção.

---

## Patch #2 — Loop in batches de 20 → 50 (performance)

**Nó alvo:** `Loop in batches of 20 (pj)` (ramo `process_job`, após `List XMLs in Storage (pj)`)
**Tipo:** edição de parâmetro (sem código)
**Motivo:** reduzir iterações do feedback loop. Para 263 XMLs: era 14 batches × 5 iter = 70 ciclos; passa a ser 6 batches × 5 = 30 ciclos. ~50% mais rápido.

### Aplicar no editor

1. Abrir o nó `Loop in batches of 20 (pj)`
2. Campo **Batch Size**: `20` → **`50`**
3. (opcional) Renomear nó para `Loop in batches of 50 (pj)`
4. Save → **Publish**

### Limites seguros pra essa VPS (KVM 1 / 4GB RAM)

- Batch 50 → ~17s por iteração, ~15MB de RAM por batch — folgado
- Batch 100 → ~32s, ~30MB — ideal pra volumes 500-2000 XMLs
- Batch 200 → ~62s, ~60MB — limite seguro com o feedback loop atual
- Não passar de 300 enquanto o loop reprocessar 5x (vide task #13)
- Após upgrade pra KVM 2 (8GB) ou fix do loop: batches de 500-1000 ficam OK

---

## Patch #3 — Eliminar race do `Loop in batches` (2 retornos por iteração)

**Nós alvos:** ramo `process_job`, entre `Insert XML Docs (batch) (pj)` / `Insert XML Eventos (batch) (pj)` e o `Loop in batches of 50 (pj)`.
**Tipo:** mudança de topologia (adicionar 1 Merge, remover/refatorar Waits)
**Motivo:** o `IF É Evento? (pj)` divide cada batch em **duas branches** (true → eventos, false → docs). Ambas voltam pro Loop via Waits separados. O Loop conta cada retorno como "1 batch processado", então acha que terminou no meio (porque um batch que tem docs+eventos volta 2x). Como resultado, dispara o `done` cedo → `Execute a SQL query` roda → `UPDATE status='analyzed'` → frontend lê → mas os Inserts em background continuam por mais 10-20s.

### Comportamento atual (bug)

```
Loop emite batch N (com 8 docs + 3 eventos)
  │
  ├─→ Download → Parse → Extract → IF
  │                                  ├─ true (3 eventos) → Insert Eventos → Wait → Loop ◄─ retorno 1
  │                                  └─ false (8 docs)   → Insert Docs    → Wait1 → Loop ◄─ retorno 2

Loop conta 2 retornos. Após N batches reais, conta 2N retornos. Dispara done quando contador = total_de_batches → na metade do caminho.
```

### Fix — convergir as duas branches em 1 retorno antes de voltar ao Loop

```
[Insert XML Docs (batch) (pj)] ──┐
                                  ├─→ Merge (mode: append) ──→ Loop in batches of 50 (pj)
[Insert XML Eventos (batch) (pj)]─┘
```

### Aplicar no editor

1. Abrir https://n8n.vps.central-rnc.com.br/workflow/esVCmW2rvW9QTY1z
2. **Remover** as conexões dos 2 `Wait` que vão pra `Loop in batches`:
   - `Insert XML Eventos (batch) (pj)` → ~~`Wait`~~ → ~~`Loop in batches`~~
   - `Insert XML Docs (batch) (pj)` → ~~`Wait1`~~ → ~~`Loop in batches`~~
3. **Apagar** os nós `Wait` e `Wait1` (não eram úteis — estavam só pra dar tempo entre iterações)
4. **Criar** um novo nó **`Merge`** (`n8n-nodes-base.merge`, version 3.2)
   - Name: `Merge Docs+Eventos (pj)`
   - Parameters: `mode: append`
5. **Conectar**:
   - `Insert XML Docs (batch) (pj)` → `Merge Docs+Eventos (pj)` (input 0)
   - `Insert XML Eventos (batch) (pj)` → `Merge Docs+Eventos (pj)` (input 1)
   - `Merge Docs+Eventos (pj)` → `Loop in batches of 50 (pj)` (main input)
6. **Save** → **Publish**

### Validação esperada após o patch

- Em jobs com >100 XMLs, `Execute a SQL query` só dispara após o **último** batch
- `status=analyzed` no banco aparece quando todos os xml_docs já estão inseridos
- Frontend não precisa mais de retries escalonados pra ver contadores estáveis
- Tempo total do n8n cai ligeiramente (sem Waits desnecessários)

### Plus

Quando esse fix estiver aplicado, dá pra remover o polling escalonado em [src/components/audit/AuditTabsView.tsx](file:///C:/Users/bruno/Desktop/TCC/Audit%20Flow/src/components/audit/AuditTabsView.tsx) e voltar pra 1 fetch único — o `status=analyzed` vira garantia confiável.
