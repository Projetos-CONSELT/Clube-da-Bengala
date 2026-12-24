/**
 * Supabase Edge Function: verificar-vencimentos
 * Substitui o endpoint inexistente api.clube-da-bengala.vercel.app/api/cron/verificar-vencimentos (Item 9).
 * Deve ser acionada pelo pg_cron via net.http_post com segredo armazenado no Supabase Vault.
 * Requer secrets configurados no painel/CLI do Supabase:
 *   - CRON_SECRET (mesmo valor armazenado em vault.secrets 'cron_verificar_vencimentos_bearer')
 *   - RESEND_API_KEY (opcional; sem ela, apenas registra notificacoes internas)
 *   - EMAIL_FROM (opcional; padrao onboarding@resend.dev)
 *   - EMAIL_ALLOWLIST (opcional; lista separada por virgulas para restringir destinatarios em testes/staging)
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método não permitido' }), {
      status: 405,
      headers: { ...corsHeaders, Allow: 'POST, OPTIONS', 'Content-Type': 'application/json' },
    });
  }

  try {
    const cronSecret = Deno.env.get('CRON_SECRET') || '';
    const authHeader = req.headers.get('authorization') || '';
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return new Response(JSON.stringify({ error: 'Não autorizado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const resendApiKey = Deno.env.get('RESEND_API_KEY') || '';
    const emailFrom = Deno.env.get('EMAIL_FROM') || 'onboarding@resend.dev';
    const allowlistRaw = Deno.env.get('EMAIL_ALLOWLIST') || '';
    const allowlist = allowlistRaw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const isEmailAllowed = (email: string): boolean => {
      if (allowlist.length === 0) return true;
      return allowlist.includes(email.trim().toLowerCase());
    };

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const now = new Date();
    const nowIso = now.toISOString();
    // Inicio do dia civil atual em UTC (YYYY-MM-DDT00:00:00.000Z)
    const startOfUtcDayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

    const { data: vencidos, error } = await supabase
      .from('emprestimos')
      .select(`
        id,
        solicitacao_id,
        data_prevista_devolucao,
        solicitacao:solicitacoes (
          id,
          protocolo,
          solicitante_id,
          solicitante:usuarios ( id, nome_completo, email )
        ),
        equipamento:equipamentos (
          codigo_patrimonio,
          tipo:tipos_equipamento ( nome )
        )
      `)
      .is('data_devolucao_realizada', null)
      .lt('data_prevista_devolucao', nowIso);

    if (error) throw error;

    let emailsEnviados = 0;
    let emailsBloqueadosAllowlist = 0;
    let notificacoesCriadas = 0;
    let ignoradosDuplicidade = 0;

    // QA-CRON-01 (v3): Deduplicação por ciclo de vencimento + dia civil UTC.
    // A janela anterior de 23h expirava antes da execução diária seguinte (24h depois),
    // gerando reenvio duplicado em 23/12 e 24/12 às 08:00 UTC (04:00 AMT).
    // Agora, cada empréstimo vencido é considerado já notificado se existir registro
    // 'inadimplencia' para (solicitacao_id, usuario_id) com:
    //   - created_at >= data_prevista_devolucao (mesmo ciclo de atraso), OU
    //   - created_at >= início do dia civil UTC atual.
    // Se o empréstimo for renovado (nova data_prevista_devolucao futura) e atrasar de novo,
    // um novo ciclo será notificado exatamente 1 vez.
    const solicitacaoIds = Array.from(
      new Set((vencidos || []).map((emp: any) => emp?.solicitacao?.id).filter(Boolean))
    );

    const notificacoesPorChave = new Map<string, number[]>();
    if (solicitacaoIds.length > 0) {
      const { data: existentes, error: recErr } = await supabase
        .from('notificacoes')
        .select('solicitacao_id, usuario_id, created_at')
        .eq('tipo', 'inadimplencia')
        .in('solicitacao_id', solicitacaoIds);

      if (recErr) throw recErr;
      for (const n of existentes || []) {
        if (n.solicitacao_id && n.usuario_id && n.created_at) {
          const key = `${n.solicitacao_id}:${n.usuario_id}`;
          const ts = new Date(n.created_at).getTime();
          if (!Number.isNaN(ts)) {
            const arr = notificacoesPorChave.get(key) || [];
            arr.push(ts);
            notificacoesPorChave.set(key, arr);
          }
        }
      }
    }

    for (const emp of vencidos || []) {
      const sol: any = emp.solicitacao;
      const usr: any = sol?.solicitante;
      const eq: any = emp.equipamento;
      if (!sol?.id || !usr?.id) continue;

      const dedupeKey = `${sol.id}:${usr.id}`;
      const dueTs = new Date(emp.data_prevista_devolucao).getTime();
      const prevTimestamps = notificacoesPorChave.get(dedupeKey) || [];
      const jaNotificadoNesteCicloOuDia = prevTimestamps.some(
        (ts) => ts >= startOfUtcDayMs || (!Number.isNaN(dueTs) && ts >= dueTs)
      );

      if (jaNotificadoNesteCicloOuDia) {
        ignoradosDuplicidade++;
        continue;
      }

      const itemNome = eq?.tipo?.nome || eq?.codigo_patrimonio || 'Equipamento';

      const { error: notifErr } = await supabase.from('notificacoes').insert({
        solicitacao_id: sol.id,
        usuario_id: usr.id,
        tipo: 'inadimplencia',
        titulo: 'Empréstimo com devolução em atraso',
        descricao: `O empréstimo do item ${itemNome} (protocolo #${sol.protocolo}) venceu em ${new Date(emp.data_prevista_devolucao).toLocaleDateString('pt-BR')}.`,
      });
      if (!notifErr) {
        notificacoesCriadas++;
        prevTimestamps.push(Date.now());
        notificacoesPorChave.set(dedupeKey, prevTimestamps);
      }

      if (resendApiKey && usr.email) {
        if (!isEmailAllowed(usr.email)) {
          emailsBloqueadosAllowlist++;
          continue;
        }
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [usr.email],
            subject: 'Aviso de Atraso na Devolução — Clube da Bengala',
            html: `<p>Olá, ${usr.nome_completo}.</p><p>Consta em nosso sistema que o equipamento <strong>${itemNome}</strong> está com a devolução em atraso. Entre em contato com o seu núcleo para regularizar ou solicitar renovação.</p>`,
          }),
        });
        if (res.ok) emailsEnviados++;
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        dedupe_mode: 'ciclo_vencimento_ou_dia_utc',
        total_vencidos: (vencidos || []).length,
        notificacoes_criadas: notificacoesCriadas,
        emails_enviados: emailsEnviados,
        emails_bloqueados_allowlist: emailsBloqueadosAllowlist,
        ignorados_duplicidade: ignoradosDuplicidade,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Erro interno' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
