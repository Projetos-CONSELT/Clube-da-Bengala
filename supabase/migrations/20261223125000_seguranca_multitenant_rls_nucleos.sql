-- ============================================================================
-- Migration: 20261223125000_seguranca_multitenant_rls_nucleos.sql
-- Escopo: F-01, F-03, F-04, F-09, F-17, F-20, F-23, F-26 e Proteção de Núcleos
-- Autorizado em Fase D — Reversível e idempotente
-- ============================================================================

-- 1. Proteção do núcleo sentinela Sede Principal contra exclusão
CREATE OR REPLACE FUNCTION public.proteger_nucleo_sede_principal()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.id = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Não é permitido excluir o núcleo Sede Principal do sistema. Utilize a edição ou inativação.'
      USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_nucleo_sede_principal ON public.nucleos;
CREATE TRIGGER trg_proteger_nucleo_sede_principal
  BEFORE DELETE ON public.nucleos
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_nucleo_sede_principal();

-- 2. Alterar FK de beneficiarios -> nucleos de ON DELETE CASCADE para ON DELETE RESTRICT
ALTER TABLE public.beneficiarios
  DROP CONSTRAINT IF EXISTS beneficiarios_nucleo_id_fkey;

ALTER TABLE public.beneficiarios
  ADD CONSTRAINT beneficiarios_nucleo_id_fkey
  FOREIGN KEY (nucleo_id) REFERENCES public.nucleos(id) ON DELETE RESTRICT;

-- 3. F-20: Coluna opcional de contato do doador em doacoes_pendentes
ALTER TABLE public.doacoes_pendentes
  ADD COLUMN IF NOT EXISTS contato_doador TEXT;

-- 4. F-01 & F-03: RLS multi-tenant e cadastro público seguro em public.colaboradores
DROP POLICY IF EXISTS "Backoffice gerencia colaboradores" ON public.colaboradores;
DROP POLICY IF EXISTS "Atendentes e gerentes visualizam colaboradores do próprio núc" ON public.colaboradores;
DROP POLICY IF EXISTS "Atendentes e gerentes atualizam colaboradores do próprio núcl" ON public.colaboradores;
DROP POLICY IF EXISTS "Permitir cadastro publico de colaboradores" ON public.colaboradores;
DROP POLICY IF EXISTS "Permitir leitura publica de PAs ativos" ON public.colaboradores;
DROP POLICY IF EXISTS "Leitura publica de PAs ativos" ON public.colaboradores;
DROP POLICY IF EXISTS "Cadastro publico de colaboradores pendentes" ON public.colaboradores;
DROP POLICY IF EXISTS "Backoffice visualiza colaboradores do nucleo" ON public.colaboradores;
DROP POLICY IF EXISTS "Backoffice insere colaboradores do nucleo" ON public.colaboradores;
DROP POLICY IF EXISTS "Backoffice atualiza colaboradores do nucleo" ON public.colaboradores;
DROP POLICY IF EXISTS "Gestores excluem colaboradores do nucleo" ON public.colaboradores;

CREATE POLICY "Leitura publica de PAs ativos"
  ON public.colaboradores
  FOR SELECT
  TO anon, authenticated
  USING (is_ativo = true AND 'PA'::text = ANY (modalidades));

CREATE POLICY "Cadastro publico de colaboradores pendentes"
  ON public.colaboradores
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (is_ativo = false);

CREATE POLICY "Backoffice visualiza colaboradores do nucleo"
  ON public.colaboradores
  FOR SELECT
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (
          (nucleo_id IS NULL OR nucleo_id = '00000000-0000-0000-0000-000000000000'::uuid)
          AND (public.get_user_nucleo_id() IS NULL OR public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        )
      )
    )
  );

CREATE POLICY "Backoffice insere colaboradores do nucleo"
  ON public.colaboradores
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (
          (nucleo_id IS NULL OR nucleo_id = '00000000-0000-0000-0000-000000000000'::uuid)
          AND (public.get_user_nucleo_id() IS NULL OR public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        )
      )
    )
  );

CREATE POLICY "Backoffice atualiza colaboradores do nucleo"
  ON public.colaboradores
  FOR UPDATE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (
          (nucleo_id IS NULL OR nucleo_id = '00000000-0000-0000-0000-000000000000'::uuid)
          AND (public.get_user_nucleo_id() IS NULL OR public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        )
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (
          (nucleo_id IS NULL OR nucleo_id = '00000000-0000-0000-0000-000000000000'::uuid)
          AND (public.get_user_nucleo_id() IS NULL OR public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        )
      )
    )
  );

CREATE POLICY "Gestores excluem colaboradores do nucleo"
  ON public.colaboradores
  FOR DELETE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_manager()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (
          (nucleo_id IS NULL OR nucleo_id = '00000000-0000-0000-0000-000000000000'::uuid)
          AND (public.get_user_nucleo_id() IS NULL OR public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        )
      )
    )
  );

-- 5. F-04: Bloqueio de INSERT cross-owner em public.beneficiarios
DROP POLICY IF EXISTS "Permitir insercao de beneficiarios" ON public.beneficiarios;
DROP POLICY IF EXISTS "Solicitante gerencia seus beneficiários" ON public.beneficiarios;
DROP POLICY IF EXISTS "Isolamento Multi-tenant Beneficiarios" ON public.beneficiarios;
DROP POLICY IF EXISTS "Solicitante gerencia seus beneficiarios" ON public.beneficiarios;
DROP POLICY IF EXISTS "Backoffice gerencia beneficiarios do nucleo" ON public.beneficiarios;

CREATE POLICY "Solicitante gerencia seus beneficiarios"
  ON public.beneficiarios
  FOR ALL
  TO authenticated
  USING (solicitante_id = (select auth.uid()))
  WITH CHECK (solicitante_id = (select auth.uid()));

CREATE POLICY "Backoffice gerencia beneficiarios do nucleo"
  ON public.beneficiarios
  FOR ALL
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  );

-- 6. F-09: Restrição de escrita em public.configuracoes_sistema para gestores (gerente/ceo)
DROP POLICY IF EXISTS "Backoffice gerencia configuracoes" ON public.configuracoes_sistema;
DROP POLICY IF EXISTS "Leitura publica de configuracoes" ON public.configuracoes_sistema;
DROP POLICY IF EXISTS "Gestores inserem configuracoes" ON public.configuracoes_sistema;
DROP POLICY IF EXISTS "Gestores atualizam configuracoes" ON public.configuracoes_sistema;
DROP POLICY IF EXISTS "Gestores excluem configuracoes" ON public.configuracoes_sistema;

CREATE POLICY "Leitura publica de configuracoes"
  ON public.configuracoes_sistema
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Gestores inserem configuracoes"
  ON public.configuracoes_sistema
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_manager());

CREATE POLICY "Gestores atualizam configuracoes"
  ON public.configuracoes_sistema
  FOR UPDATE
  TO authenticated
  USING (public.is_manager())
  WITH CHECK (public.is_manager());

CREATE POLICY "Gestores excluem configuracoes"
  ON public.configuracoes_sistema
  FOR DELETE
  TO authenticated
  USING (public.is_manager());

-- 7. F-17: Isolamento multi-tenant em recibos_pagamento, documentos_solicitacao,
--          imagens_retirada, imagens_devolucao e storage
DROP POLICY IF EXISTS "Back-office gerencia recibos" ON public.recibos_pagamento;
DROP POLICY IF EXISTS "Solicitante vê seus recibos" ON public.recibos_pagamento;
DROP POLICY IF EXISTS "Backoffice gerencia recibos do nucleo" ON public.recibos_pagamento;
DROP POLICY IF EXISTS "Solicitante ve seus recibos" ON public.recibos_pagamento;

CREATE POLICY "Solicitante ve seus recibos"
  ON public.recibos_pagamento
  FOR SELECT
  TO authenticated
  USING (solicitante_id = (select auth.uid()));

CREATE POLICY "Backoffice gerencia recibos do nucleo"
  ON public.recibos_pagamento
  FOR ALL
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = recibos_pagamento.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = recibos_pagamento.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  );

DROP POLICY IF EXISTS "Back-office gerencia todos os documentos" ON public.documentos_solicitacao;
DROP POLICY IF EXISTS "Solicitante gerencia documentos de suas solicitações" ON public.documentos_solicitacao;
DROP POLICY IF EXISTS "Backoffice gerencia documentos do nucleo" ON public.documentos_solicitacao;
DROP POLICY IF EXISTS "Solicitante gerencia documentos proprios" ON public.documentos_solicitacao;

CREATE POLICY "Solicitante gerencia documentos proprios"
  ON public.documentos_solicitacao
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.solicitacoes s
      WHERE s.id = documentos_solicitacao.solicitacao_id
        AND s.solicitante_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.solicitacoes s
      WHERE s.id = documentos_solicitacao.solicitacao_id
        AND s.solicitante_id = (select auth.uid())
    )
  );

CREATE POLICY "Backoffice gerencia documentos do nucleo"
  ON public.documentos_solicitacao
  FOR ALL
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = documentos_solicitacao.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = documentos_solicitacao.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  );

DROP POLICY IF EXISTS "Back-office gerencia imagens de retirada" ON public.imagens_retirada;
DROP POLICY IF EXISTS "Solicitante vê imagens de suas solicitações" ON public.imagens_retirada;
DROP POLICY IF EXISTS "Backoffice gerencia imagens de retirada do nucleo" ON public.imagens_retirada;
DROP POLICY IF EXISTS "Solicitante ve imagens de retirada proprias" ON public.imagens_retirada;

CREATE POLICY "Solicitante ve imagens de retirada proprias"
  ON public.imagens_retirada
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.solicitacoes s
      WHERE s.id = imagens_retirada.solicitacao_id
        AND s.solicitante_id = (select auth.uid())
    )
  );

CREATE POLICY "Backoffice gerencia imagens de retirada do nucleo"
  ON public.imagens_retirada
  FOR ALL
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = imagens_retirada.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = imagens_retirada.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  );

DROP POLICY IF EXISTS "Back-office gerencia imagens de devolução" ON public.imagens_devolucao;
DROP POLICY IF EXISTS "Solicitante vê imagens de devoluções" ON public.imagens_devolucao;
DROP POLICY IF EXISTS "Backoffice gerencia imagens de devolucao do nucleo" ON public.imagens_devolucao;
DROP POLICY IF EXISTS "Solicitante ve imagens de devolucao proprias" ON public.imagens_devolucao;

CREATE POLICY "Solicitante ve imagens de devolucao proprias"
  ON public.imagens_devolucao
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.solicitacoes s
      WHERE s.id = imagens_devolucao.solicitacao_id
        AND s.solicitante_id = (select auth.uid())
    )
  );

CREATE POLICY "Backoffice gerencia imagens de devolucao do nucleo"
  ON public.imagens_devolucao
  FOR ALL
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = imagens_devolucao.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND EXISTS (
        SELECT 1 FROM public.solicitacoes s
        WHERE s.id = imagens_devolucao.solicitacao_id
          AND (
            s.nucleo_id = public.get_user_nucleo_id()
            OR (s.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
          )
      )
    )
  );

-- Storage RLS & Buckets hardening (F-17)
DROP POLICY IF EXISTS "Back-office pode ver documentos dos usuários" ON storage.objects;
DROP POLICY IF EXISTS "Backoffice visualiza documentos do nucleo" ON storage.objects;

CREATE POLICY "Backoffice visualiza documentos do nucleo"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'documentos-usuarios'
    AND (
      public.is_ceo()
      OR (
        public.is_backoffice()
        AND EXISTS (
          SELECT 1 FROM public.usuarios u
          WHERE u.id::text = (storage.foldername(name))[1]
            AND (
              u.nucleo_id = public.get_user_nucleo_id()
              OR (u.nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
            )
        )
      )
    )
  );

DROP POLICY IF EXISTS "Usuários autenticados podem fazer upload de imagens de retirad" ON storage.objects;
DROP POLICY IF EXISTS "Usuários autenticados podem fazer upload de imagens de devolu" ON storage.objects;
DROP POLICY IF EXISTS "Backoffice faz upload de imagens de retirada" ON storage.objects;
DROP POLICY IF EXISTS "Backoffice faz upload de imagens de devolucao" ON storage.objects;

CREATE POLICY "Backoffice faz upload de imagens de retirada"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'imagens-retirada'
    AND public.is_backoffice()
  );

CREATE POLICY "Backoffice faz upload de imagens de devolucao"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'imagens-devolucao'
    AND public.is_backoffice()
  );

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id IN ('documentos-usuarios', 'termos-legais');

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id IN ('imagens-retirada', 'imagens-devolucao', 'imagens-doacoes-pendentes');

-- 8. F-23: Hardening de public.nucleos e public.equipamentos
DROP POLICY IF EXISTS "Leitura de nucleos" ON public.nucleos;
DROP POLICY IF EXISTS "Leitura pública de núcleos ativos" ON public.nucleos;
DROP POLICY IF EXISTS "Gerenciamento de nucleos" ON public.nucleos;
DROP POLICY IF EXISTS "Gerenciamento de nucleos restrito ao CEO" ON public.nucleos;
DROP POLICY IF EXISTS "Leitura publica de nucleos ativos" ON public.nucleos;
DROP POLICY IF EXISTS "Backoffice visualiza todos os nucleos" ON public.nucleos;
DROP POLICY IF EXISTS "Gestores autorizados inserem nucleos" ON public.nucleos;
DROP POLICY IF EXISTS "Gestores autorizados atualizam nucleos" ON public.nucleos;
DROP POLICY IF EXISTS "Gestores autorizados excluem nucleos" ON public.nucleos;

CREATE POLICY "Leitura publica de nucleos ativos"
  ON public.nucleos
  FOR SELECT
  TO anon, authenticated
  USING (is_ativo = true);

CREATE POLICY "Backoffice visualiza todos os nucleos"
  ON public.nucleos
  FOR SELECT
  TO authenticated
  USING (public.is_backoffice());

CREATE POLICY "Gestores autorizados inserem nucleos"
  ON public.nucleos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_manager()
      AND EXISTS (
        SELECT 1 FROM public.usuarios u
        WHERE u.id = (select auth.uid()) AND u.pode_criar_nucleos = true
      )
    )
  );

CREATE POLICY "Gestores autorizados atualizam nucleos"
  ON public.nucleos
  FOR UPDATE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_manager()
      AND EXISTS (
        SELECT 1 FROM public.usuarios u
        WHERE u.id = (select auth.uid()) AND u.pode_criar_nucleos = true
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_manager()
      AND EXISTS (
        SELECT 1 FROM public.usuarios u
        WHERE u.id = (select auth.uid()) AND u.pode_criar_nucleos = true
      )
    )
  );

CREATE POLICY "Gestores autorizados excluem nucleos"
  ON public.nucleos
  FOR DELETE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_manager()
      AND EXISTS (
        SELECT 1 FROM public.usuarios u
        WHERE u.id = (select auth.uid()) AND u.pode_criar_nucleos = true
      )
    )
  );

DROP POLICY IF EXISTS "Leitura pública de inventário" ON public.equipamentos;
DROP POLICY IF EXISTS "Visualizacao basica para usuarios logados" ON public.equipamentos;
DROP POLICY IF EXISTS "Back-office gerencia equipamentos" ON public.equipamentos;
DROP POLICY IF EXISTS "Usuarios autenticados visualizam equipamentos" ON public.equipamentos;
DROP POLICY IF EXISTS "Backoffice insere equipamentos do nucleo" ON public.equipamentos;
DROP POLICY IF EXISTS "Backoffice atualiza equipamentos do nucleo" ON public.equipamentos;
DROP POLICY IF EXISTS "Backoffice exclui equipamentos do nucleo" ON public.equipamentos;

CREATE POLICY "Usuarios autenticados visualizam equipamentos"
  ON public.equipamentos
  FOR SELECT
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
    OR (
      NOT public.is_backoffice()
      AND (
        nucleo_id IS NOT DISTINCT FROM public.get_user_nucleo_id()
        OR nucleo_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.solicitacoes s
          WHERE s.equipamento_reservado_id = equipamentos.id
            AND s.solicitante_id = (select auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.emprestimos e
          JOIN public.solicitacoes s ON s.id = e.solicitacao_id
          WHERE e.equipamento_id = equipamentos.id
            AND s.solicitante_id = (select auth.uid())
        )
      )
    )
  );

CREATE POLICY "Backoffice insere equipamentos do nucleo"
  ON public.equipamentos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  );

CREATE POLICY "Backoffice atualiza equipamentos do nucleo"
  ON public.equipamentos
  FOR UPDATE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  )
  WITH CHECK (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  );

CREATE POLICY "Backoffice exclui equipamentos do nucleo"
  ON public.equipamentos
  FOR DELETE
  TO authenticated
  USING (
    public.is_ceo()
    OR (
      public.is_backoffice()
      AND (
        nucleo_id = public.get_user_nucleo_id()
        OR (nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
      )
    )
  );

-- 9. F-23: Alinhar confirmar_pagamento_fatura com trigger (is_manager + isolamento de núcleo)
CREATE OR REPLACE FUNCTION public.confirmar_pagamento_fatura(p_solicitacao_id uuid, p_cpf text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_solicitante_id UUID;
    v_solicitante_nome VARCHAR(255);
    v_solicitante_cpf VARCHAR(14);
    v_solicitacao_nucleo_id UUID;
    v_equipamento_desc TEXT;
    v_valor_cobranca DECIMAL(10,2);
    v_jwt_role TEXT;
BEGIN
    v_jwt_role := current_setting('request.jwt.claim.role', true);

    IF COALESCE(v_jwt_role, '') <> 'service_role' THEN
        IF auth.uid() IS NULL OR NOT public.is_manager() THEN
            RAISE EXCEPTION 'Acesso negado: apenas gerente ou CEO autenticado pode confirmar pagamento.'
              USING ERRCODE = '42501';
        END IF;
    END IF;

    IF p_cpf IS NULL OR TRIM(p_cpf) = '' THEN
        RAISE EXCEPTION 'CPF obrigatório para confirmação de pagamento.'
          USING ERRCODE = '22023';
    END IF;

    SELECT
        s.solicitante_id,
        s.nucleo_id,
        u.nome_completo,
        u.cpf,
        t.nome,
        COALESCE(s.valor_boleto_ressarcimento, 0.00)
    INTO
        v_solicitante_id,
        v_solicitacao_nucleo_id,
        v_solicitante_nome,
        v_solicitante_cpf,
        v_equipamento_desc,
        v_valor_cobranca
    FROM public.solicitacoes s
    JOIN public.usuarios u ON u.id = s.solicitante_id
    JOIN public.tipos_equipamento t ON t.id = s.tipo_equipamento_id
    WHERE s.id = p_solicitacao_id
      AND REPLACE(REPLACE(REPLACE(u.cpf, '.', ''), '-', ''), ' ', '') =
          REPLACE(REPLACE(REPLACE(p_cpf, '.', ''), '-', ''), ' ', '');

    IF v_solicitante_id IS NULL THEN
        RETURN FALSE;
    END IF;

    IF COALESCE(v_jwt_role, '') <> 'service_role' AND NOT public.is_ceo() THEN
        IF NOT (
            v_solicitacao_nucleo_id = public.get_user_nucleo_id()
            OR (v_solicitacao_nucleo_id IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
        ) THEN
            RAISE EXCEPTION 'Acesso negado: gestor só pode confirmar pagamentos do próprio núcleo.'
              USING ERRCODE = '42501';
        END IF;
    END IF;

    UPDATE public.solicitacoes
    SET
        status = 'encerrada',
        pagamento_ressarcimento_realizado = TRUE,
        data_pagamento_ressarcimento = NOW()
    WHERE id = p_solicitacao_id;

    UPDATE public.usuarios
    SET is_inadimplente = FALSE
    WHERE id = v_solicitante_id;

    INSERT INTO public.recibos_pagamento (
        solicitacao_id,
        solicitante_id,
        nome_completo,
        cpf,
        descricao_equipamento,
        valor_pago,
        texto_customizado
    ) VALUES (
        p_solicitacao_id,
        v_solicitante_id,
        v_solicitante_nome,
        v_solicitante_cpf,
        v_equipamento_desc,
        v_valor_cobranca,
        'Pagamento confirmado manualmente pela gestão.'
    );

    INSERT INTO public.notificacoes (
        solicitacao_id,
        usuario_id,
        tipo,
        titulo,
        descricao
    ) VALUES (
        p_solicitacao_id,
        v_solicitante_id,
        'pagamento',
        'Pagamento Confirmado',
        'Seu pagamento de R$ ' || v_valor_cobranca || ' foi confirmado.'
    );

    RETURN TRUE;
END;
$function$;

-- 10. F-26: Hardening de registrar_auditoria (sem backdoor anônimo e com isolamento de núcleo)
CREATE OR REPLACE FUNCTION public.registrar_auditoria(
  p_request_id uuid,
  p_user_id uuid,
  p_action_type text,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS audit_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_log public.audit_logs;
    v_request_owner uuid;
    v_request_nucleo uuid;
    v_jwt_role text;
BEGIN
    IF p_request_id IS NULL OR p_user_id IS NULL OR p_action_type IS NULL THEN
        RAISE EXCEPTION 'Parâmetros obrigatórios ausentes para registrar auditoria.';
    END IF;

    SELECT solicitante_id, nucleo_id
      INTO v_request_owner, v_request_nucleo
      FROM public.solicitacoes
     WHERE id = p_request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solicitação não encontrada para auditoria.';
    END IF;

    v_jwt_role := current_setting('request.jwt.claim.role', true);

    IF COALESCE(v_jwt_role, '') <> 'service_role' THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Auditoria exige usuário autenticado.'
              USING ERRCODE = '42501';
        ELSIF auth.uid() <> p_user_id THEN
            RAISE EXCEPTION 'Usuário autenticado não confere com o autor do log.'
              USING ERRCODE = '42501';
        ELSIF NOT (
            public.is_ceo()
            OR v_request_owner = auth.uid()
            OR (
                public.is_backoffice()
                AND (
                    v_request_nucleo = public.get_user_nucleo_id()
                    OR (v_request_nucleo IS NULL AND public.get_user_nucleo_id() = '00000000-0000-0000-0000-000000000000'::uuid)
                )
            )
        ) THEN
            RAISE EXCEPTION 'Usuário sem permissão para registrar auditoria nesta solicitação.'
              USING ERRCODE = '42501';
        END IF;
    END IF;

    INSERT INTO public.audit_logs (
        request_id,
        user_id,
        action_type,
        details
    )
    VALUES (
        p_request_id,
        p_user_id,
        p_action_type,
        COALESCE(p_details, '{}'::jsonb)
    )
    RETURNING * INTO v_log;

    RETURN v_log;
END;
$function$;
