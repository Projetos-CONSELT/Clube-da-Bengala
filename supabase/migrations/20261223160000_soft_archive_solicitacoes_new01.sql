-- Migration: Soft-archive para solicitacoes antigas (NEW-01 / pg_cron #2)
-- ATENCAO: NAO APLICAR AUTOMATICAMENTE EM PRODUCAO SEM AUTORIZACAO EXPLICITA.
-- Branch: qa/fixes-new01-new02
--
-- Problema diagnosticado (NEW-01, severidade Alta):
--   public.arquivar_solicitacoes_antigas() executava DELETE FROM public.solicitacoes
--   WHERE status = 'encerrada' AND updated_at <= (NOW() - INTERVAL '5 years').
--   Por causa das FKs existentes em public.solicitacoes(id):
--     - emprestimos_solicitacao_id_fkey: ON DELETE RESTRICT -> erro 23503 aborta todo o lote
--     - recibos_pagamento_solicitacao_id_fkey: ON DELETE CASCADE -> perda silenciosa de recibos financeiros
--     - audit_logs_request_id_fkey: ON DELETE CASCADE -> perda silenciosa de trilha de auditoria
--     - documentos_solicitacao / imagens_retirada / imagens_devolucao / notificacoes: ON DELETE CASCADE
--
-- Estrategia adotada (soft-archive reversivel e idempotente):
--   1. Adiciona colunas arquivada (BOOLEAN NOT NULL DEFAULT false) e arquivada_em (TIMESTAMPTZ).
--   2. Cria indice parcial para acelerar o lote diario do pg_cron #2 (03:00 UTC).
--   3. Atualiza public.arquivar_solicitacoes_antigas() para executar UPDATE em vez de DELETE.
--
-- Garantias de integridade:
--   - Nenhuma FK e alterada para CASCADE (emprestimos_solicitacao_id_fkey permanece RESTRICT).
--   - Recibos financeiros (recibos_pagamento) e logs de auditoria (audit_logs) permanecem intactos.
--   - Compatibilidade retroativa: consultas existentes continuam funcionando com default false.
--   - Idempotencia: reexecucoes nao alteram registros ja arquivados (arquivada = false no WHERE).
--
-- Rollback manual (somente se necessario e autorizado):
--   -- Restaurar definicao anterior da funcao (somente se desejado) e:
--   -- DROP INDEX IF EXISTS public.idx_solicitacoes_arquivamento_pendente;
--   -- ALTER TABLE public.solicitacoes DROP COLUMN IF EXISTS arquivada_em;
--   -- ALTER TABLE public.solicitacoes DROP COLUMN IF EXISTS arquivada;

ALTER TABLE public.solicitacoes
  ADD COLUMN IF NOT EXISTS arquivada BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.solicitacoes
  ADD COLUMN IF NOT EXISTS arquivada_em TIMESTAMPTZ;

COMMENT ON COLUMN public.solicitacoes.arquivada IS
  'Flag de arquivamento logico (soft-archive) aplicado pelo cron #2 apos 5 anos encerrada.';

COMMENT ON COLUMN public.solicitacoes.arquivada_em IS
  'Timestamp UTC em que a solicitacao foi marcada como arquivada logicamente.';

CREATE INDEX IF NOT EXISTS idx_solicitacoes_arquivamento_pendente
  ON public.solicitacoes (updated_at)
  WHERE status = 'encerrada' AND arquivada = false;

CREATE OR REPLACE FUNCTION public.arquivar_solicitacoes_antigas()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Arquivamento logico (soft-archive) para preservar emprestimos (FK RESTRICT),
  -- recibos financeiros (recibos_pagamento) e trilhas de auditoria (audit_logs).
  UPDATE public.solicitacoes
  SET
    arquivada = true,
    arquivada_em = NOW()
  WHERE status = 'encerrada'
    AND arquivada = false
    AND updated_at <= (NOW() - INTERVAL '5 years');
END;
$function$;
