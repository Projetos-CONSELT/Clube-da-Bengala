/**
 * Supabase Edge Function: verificar-vencimentos
 * Substitui o endpoint inexistente api.clube-da-bengala.vercel.app/api/cron/verificar-vencimentos (Item 9).
 * Deve ser acionada pelo pg_cron via net.http_post com segredo armazenado no Supabase Vault.
 * Requer secrets configurados no painel/CLI do Supabase:
 *   - CRON_SECRET (mesmo valor armazenado em vault.secrets 'cron_verificar_vencimentos_bearer')
 *   - RESEND_API_KEY (opcional; sem ela, apenas registra notificacoes internas)
 *   - EMAIL_FROM (opcional; padrao onboarding@resend.dev)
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

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const nowIso = new Date().toISOString();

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
    let notificacoesCriadas = 0;
    let ignoradosDuplicidade = 0;

    // F-10: Deduplicação diária (janela de 23h) em consulta única para evitar reenvios duplicados e N+1
    const cutoffIso = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();
    const solicitacaoIds = Array.from(
      new Set((vencidos || []).map((emp: any) => emp?.solicitacao?.id).filter(Boolean))
    );

    const jaNotificados = new Set<string>();
    if (solicitacaoIds.length > 0) {
      const { data: recentes, error: recErr } = await supabase
        .from('notificacoes')
        .select('solicitacao_id, usuario_id')
        .eq('tipo', 'inadimplencia')
        .in('solicitacao_id', solicitacaoIds)
        .gte('created_at', cutoffIso);

      if (recErr) throw recErr;
      for (const n of recentes || []) {
        if (n.solicitacao_id && n.usuario_id) {
          jaNotificados.add(`${n.solicitacao_id}:${n.usuario_id}`);
        }
      }
    }

    for (const emp of vencidos || []) {
      const sol: any = emp.solicitacao;
      const usr: any = sol?.solicitante;
      const eq: any = emp.equipamento;
      if (!sol?.id || !usr?.id) continue;

      const dedupeKey = `${sol.id}:${usr.id}`;
      if (jaNotificados.has(dedupeKey)) {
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
        jaNotificados.add(dedupeKey);
      }

      if (resendApiKey && usr.email) {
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
        total_vencidos: (vencidos || []).length,
        notificacoes_criadas: notificacoesCriadas,
        emails_enviados: emailsEnviados,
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
