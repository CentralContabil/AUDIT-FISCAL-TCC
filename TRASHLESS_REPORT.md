# Trashless Report — Audit Flow

**Data:** 2026-05-21
**Pasta:** `C:\Users\bruno\Desktop\TCC\Audit Flow`
**Stack:** TanStack Start + React 19 + Vite + Tailwind 4 + Supabase + Cloudflare Workers (Wrangler)
**Origem:** Lovable (scaffold completo com 50 componentes shadcn/ui)

## Rede de segurança

- **Repo git:** inicializado nesta auditoria (`git init`)
- **Remote configurado:** `https://github.com/Bruno-1990/AUDIT-FISCAL.git` (vazio, sem push ainda)
- **Commit de checkpoint:** `a5423b6dd05907e8dde1ce6f5539819cd7a154ba`
- **Restaurar:** `git reset --hard a5423b6`
- **Baseline:** `npx tsc --noEmit` → exit 0 (sem erros antes da limpeza)

## Resumo executivo

| Categoria | Candidatos | ✅ Confirmados | ⚠️ Incertos | ❌ Falsos positivos |
|-----------|-----------|----------------|------------|---------------------|
| Componentes shadcn órfãos | 29 | 29 | 0 | 0 |
| Arquivos `src/integrations/supabase/` órfãos | 4 | 4 | 0 | 0 |
| Hook órfão (cascata) | 1 | 1 | 0 | 0 |
| Exports parciais não usados | 3 | 3 | 0 | 0 |
| Dependências npm órfãs | 21 | 21 | 0 | 0 |
| Lock files duplicados | 1 | 1 | 0 | 0 |
| Config issues (não removível, anotar) | 2 | — | 2 | — |
| **TOTAL para remoção** | **59** | **59** | **0** | **0** |

---

## ✅ Confirmados — Seguros para remover

### 1. Componentes shadcn/ui órfãos (29 arquivos)

Todos verificados com Grep recursivo em `src/` — zero imports externos.

| # | Arquivo | Status |
|---|---------|--------|
| 1 | `src/components/ui/accordion.tsx` | Zero refs |
| 2 | `src/components/ui/alert.tsx` | Zero refs |
| 3 | `src/components/ui/aspect-ratio.tsx` | Zero refs |
| 4 | `src/components/ui/avatar.tsx` | Zero refs |
| 5 | `src/components/ui/breadcrumb.tsx` | Zero refs |
| 6 | `src/components/ui/carousel.tsx` | Zero refs |
| 7 | `src/components/ui/chart.tsx` | Zero refs |
| 8 | `src/components/ui/checkbox.tsx` | Zero refs |
| 9 | `src/components/ui/command.tsx` | Zero refs |
| 10 | `src/components/ui/context-menu.tsx` | Zero refs |
| 11 | `src/components/ui/drawer.tsx` | Zero refs |
| 12 | `src/components/ui/dropdown-menu.tsx` | Zero refs |
| 13 | `src/components/ui/form.tsx` | Zero refs |
| 14 | `src/components/ui/hover-card.tsx` | Zero refs |
| 15 | `src/components/ui/input-otp.tsx` | Zero refs |
| 16 | `src/components/ui/menubar.tsx` | Zero refs |
| 17 | `src/components/ui/navigation-menu.tsx` | Zero refs |
| 18 | `src/components/ui/pagination.tsx` | Zero refs |
| 19 | `src/components/ui/radio-group.tsx` | Zero refs |
| 20 | `src/components/ui/resizable.tsx` | Zero refs |
| 21 | `src/components/ui/scroll-area.tsx` | Zero refs |
| 22 | `src/components/ui/separator.tsx` | Usado APENAS por sidebar.tsx (também órfão) → cascata |
| 23 | `src/components/ui/sheet.tsx` | Usado APENAS por sidebar.tsx (também órfão) → cascata |
| 24 | `src/components/ui/sidebar.tsx` | Zero refs externas |
| 25 | `src/components/ui/slider.tsx` | Zero refs |
| 26 | `src/components/ui/switch.tsx` | Zero refs |
| 27 | `src/components/ui/textarea.tsx` | Zero refs |
| 28 | `src/components/ui/toggle-group.tsx` | Zero refs |
| 29 | `src/components/ui/toggle.tsx` | Usado APENAS por toggle-group.tsx (também órfão) → cascata |

**Mantidos (em uso real):** alert-dialog, badge, button, calendar, card, collapsible, dialog, input, label, popover, progress, select, skeleton, sonner, table, tabs, tooltip (17 componentes).

### 2. Arquivos órfãos em `src/integrations/supabase/` (4 arquivos)

| Arquivo | Motivo |
|---------|--------|
| `src/integrations/supabase/auth-attacher.ts` | `attachSupabaseAuth` definido mas nunca importado. Marcado como "automatically generated" — scaffold antigo. |
| `src/integrations/supabase/auth-middleware.ts` | `requireSupabaseAuth` definido mas nunca importado. Scaffold antigo. |
| `src/integrations/supabase/client.ts` | Re-export inútil de `@/lib/supabase`. Apenas comentário menciona o path; zero imports reais. |
| `src/integrations/supabase/client.server.ts` | `supabaseAdmin` definido mas nunca importado. Apenas comentário documenta o path. |

> Os 9 arquivos que importam Supabase usam `from "@/lib/supabase"` (10 imports confirmados). `src/integrations/supabase/types.ts` (Database, Tables) é mantido — em uso.

### 3. Hook órfão em cascata (1 arquivo)

| Arquivo | Motivo |
|---------|--------|
| `src/hooks/use-mobile.tsx` | `useIsMobile` é importado APENAS por `sidebar.tsx` (também removido) → órfão indireto |

### 4. Exports parciais não usados (limpar dentro do arquivo, sem deletar o arquivo)

| Arquivo | Export | Tipo |
|---------|--------|------|
| `src/lib/grupos.ts` | `getGrupo` | function |
| `src/lib/grupos.ts` | `CATEGORIAS_POR_GRUPO` | const |
| `src/lib/queries.ts` | `runProcessJob` | async function |

`grupos.ts` e `queries.ts` continuam existindo — apenas estes exports são removidos.

### 5. Dependências npm órfãs em `package.json` (21 pacotes)

Removíveis em cascata com os componentes shadcn acima.

**Radix UI (16):**
- `@radix-ui/react-accordion`
- `@radix-ui/react-aspect-ratio`
- `@radix-ui/react-avatar`
- `@radix-ui/react-checkbox`
- `@radix-ui/react-context-menu`
- `@radix-ui/react-dropdown-menu`
- `@radix-ui/react-hover-card`
- `@radix-ui/react-menubar`
- `@radix-ui/react-navigation-menu`
- `@radix-ui/react-radio-group`
- `@radix-ui/react-scroll-area`
- `@radix-ui/react-separator`
- `@radix-ui/react-slider`
- `@radix-ui/react-switch`
- `@radix-ui/react-toggle`
- `@radix-ui/react-toggle-group`

**Outras (5):**
- `cmdk` (era usado só por command.tsx)
- `embla-carousel-react` (era usado só por carousel.tsx)
- `input-otp` (era usado só por input-otp.tsx)
- `react-resizable-panels` (era usado só por resizable.tsx)
- `vaul` (era usado só por drawer.tsx)

**Mantidas:** `@radix-ui/react-alert-dialog`, `react-collapsible`, `dialog`, `label`, `popover`, `progress`, `select`, `slot`, `tabs`, `tooltip`, e todas as deps utilitárias (lucide-react, recharts, exceljs, xlsx, jspdf, jspdf-autotable, react-hook-form, zod, etc.)

### 6. Lock files duplicados (1 arquivo)

| Arquivo | Motivo |
|---------|--------|
| `bun.lock` | `package-lock.json` (npm) é o oficial. `package.json` scripts usam comandos genéricos (`vite dev`, `vite build`); não há referência a `bun`. Lovable gera ambos mas o npm install é o que está rodando. |

---

## ⚠️ Incertos — Apenas anotar (não removíveis, são bugs/configs a corrigir depois)

| Item | Onde | Problema | Ação sugerida |
|------|------|----------|---------------|
| `VITE_N8N_WEBHOOK_URL` em `.env` | Linha 6 | Aponta para `marcelomunhao.app.n8n.cloud` (trial expirado, conforme imagem que você mostrou). Frontend vai falhar em produção. | Atualizar para `https://n8n.vps.central-rnc.com.br/webhook/audit-fiscal-tools` — fora do escopo do trashless |
| `.env.example` ausente | Raiz | Há `.env` real mas sem template. Quem clonar o repo não saberá quais vars precisam estar setadas. | Criar `.env.example` com placeholders — fora do escopo do trashless |

---

## ❌ Falsos positivos — Manter (apesar de algumas suspeitas iniciais)

| Item | Motivo de manter |
|------|------------------|
| `exceljs` + `xlsx` | Funções complementares: `exceljs` para XLSX formatado (xlsx-builder.ts), `xlsx` para export simples (export-report.ts) |
| `jspdf` + `jspdf-autotable` | `autotable` é plugin do `jspdf`, ambos acoplados em export-report.ts |
| `react-hook-form`, `zod`, `@hookform/resolvers` | `form.tsx` (shadcn wrapper) é órfão MAS as bibliotecas são usadas diretamente em `login.tsx` e `audit.new.tsx` |
| `react-day-picker` | Usado por `calendar.tsx`, que é importado em `audit.new.tsx` |
| `recharts` | Usado nos tabs `AnaliticasTab.tsx` e `VisaoGeralTab.tsx` |
| `src/integrations/supabase/types.ts` | Tipos gerados (Database, Tables, etc.) importados em queries.ts e múltiplos lugares |
| `src/routeTree.gen.ts` | Auto-gerado pelo TanStack Router — regra automática |
| `.lovable/`, `.tanstack/`, `node_modules/` | Geridos por ferramentas/já no `.gitignore` |

---

## Próximos passos

Para remover os 59 itens ✅ Confirmados, diga:

> **"Trashless: remova os confirmados"**

A remoção será executada em fases (cada uma seguida de `tsc --noEmit` para garantir que nada quebrou):

1. Deletar 29 arquivos shadcn órfãos (`src/components/ui/`)
2. Deletar 4 arquivos órfãos em `src/integrations/supabase/`
3. Deletar `src/hooks/use-mobile.tsx`
4. Editar `src/lib/grupos.ts` e `src/lib/queries.ts` para remover 3 exports parciais
5. Editar `package.json` — remover 21 deps
6. Deletar `bun.lock`
7. Rodar `npm install` para regenerar `package-lock.json` mais enxuto
8. Rodar `tsc --noEmit` final + commit

Para restaurar tudo (rollback completo):
```bash
git reset --hard a5423b6
```

Para também desfazer o `npm install` pós-cleanup, basta `npm install` de novo no estado restaurado.
