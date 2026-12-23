/**
 * Clube da Bengala — Gestão de Solicitações, Triagem e Faturamento
 * Desenvolvido por: CONSELT (https://github.com/Projetos-CONSELT)
 * Licença: Licença Proprietária CONSELT
 */

import { useMemo, useState, useEffect } from 'react';
import { ImagePreview } from '@/components/ImagePreview';
import {
  Search, Plus, MoreVertical, FileText, User, Package, Calendar, Loader2, Eye, Edit, Trash2,
  CheckCircle, Clock, AlertCircle, XCircle, ArrowRight, RefreshCw, Image, X, Upload, Sparkles, CreditCard, Copy, Info,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { gerarCobrancaGateway } from '@/utils/gatewayService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/AuthContext';
import { supabase } from '@/lib/supabase';
import { downloadReceiptPdf, downloadTermoRetiradaPdf } from '@/lib/receiptPdf';
import RequestHistoryTimeline from '@/components/solicitacoes/RequestHistoryTimeline';
import { DatePicker } from '@/components/ui/date-picker';
import {
  useSolicitacoesQuery,
  useTiposEquipamentoQuery,
  useEquipamentosQuery,
  useEquipamentosDisponiveisQuery,
  useCreateSolicitacao,
  useUpdateSolicitacao,
  useDeleteSolicitacao,
  useReservarEquipamento,
  useTransferirSolicitacao,
} from '@/hooks/useSolicitacoes';
import { useBeneficiariosQuery, useCreateBeneficiario } from '@/hooks/useBeneficiarios';
import { useCaracteristicasByTipoQuery } from '@/hooks/useEquipamentos';
import { useAuditLogsQuery, useRejectionLogsQuery } from '@/hooks/useAuditLogs';
import { createAuditLog } from '@/lib/audit';
import { useConfiguracoesSistema } from '@/hooks/useConfiguracoesSistema';
import { useImagensRetiradaQuery, useUploadImagemRetirada, useDeleteImagemRetirada } from '@/hooks/useImagensRetirada';
import {
  useImagensDevolucaoQuery, useUploadImagemDevolucao, useDeleteImagemDevolucao
} from '@/hooks/useImagensDevolucao';
import {
  useRegistrarPrazoRetirada,
  useRegistrarRetirada,
  useRegistrarDevolucao,
  useRegistrarBoletoRessarcimento,
  useRegistrarPagamentoRessarcimento,
  useReciboQuery,
} from '@/hooks/useFluxoRetiradaDevolucao';
import { DocumentosUsuarioTab } from '@/components/solicitacoes/DocumentosUsuarioTab';
import {
  getStatusSolicitacaoUi,
  parseCaracteristicasSolicitadas,
  isBackOfficeRole,
  STATUS_SOLICITACAO_UI,
  type SolicitacaoComRelacoes,
} from '@/types/domain';
import type { StatusSolicitacao } from '@/types/database.types';
import moment from 'moment';
import 'moment/locale/pt-br';
import { History } from 'lucide-react';

import { useViaCEP } from '@/hooks/useViaCEP';
import { useGeocoding } from '@/hooks/useGeocoding';
import { MapSelector, type Nucleo } from '@/components/MapSelector';
import { useNucleosQuery } from '@/hooks/useNucleos';
import { formatCEP, cleanCPF, formatCPF } from '@/utils/cpf';

function calculateDistance(lat1: number, lon1: number, lat2: number | null, lon2: number | null): number {
  if (lat2 === null || lon2 === null || lat2 === 0 || lon2 === 0) return 9999;
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
    Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

moment.locale('pt-br');

function getSolicitacaoRefusalInfo(
  s: SolicitacaoComRelacoes,
  rejectionMap?: Map<string, any>,
  logs?: any[]
) {
  if (!s || s.status !== 'encerrada') return null;

  let logInfo = rejectionMap?.get(s.id);

  const isGenericOrEmpty = (m: string | null | undefined) => {
    if (!m) return true;
    const clean = m.trim();
    return (
      !clean ||
      clean === 'Motivo não informado' ||
      clean === 'Solicitação recusada pela equipe de atendimento.' ||
      clean === 'Solicitação recusada' ||
      clean === 'Recusado na triagem'
    );
  };

  let recusaLog: any = null;
  if (logs && logs.length > 0) {
    recusaLog = logs.find((l) => {
      const details = l.details as any;
      const toStatus = String(details?.to_status || details?.patch?.status || '');
      const fromStatus = String(details?.from_status || '');
      return (
        details?.recusada === true ||
        details?.triageDecision === 'recusado' ||
        Boolean(details?.motivo_recusa) ||
        Boolean(details?.triageMotivo) ||
        Boolean(details?.motivo) ||
        (toStatus === 'encerrada' && (fromStatus === 'triagem' || Boolean(details?.patch?.motivo_recusa) || Boolean(details?.patch?.motivo)))
      );
    });

    if (recusaLog) {
      const details = recusaLog.details as any;
      const refusalMotivo =
        s.observacoes_solicitante ||
        details?.observacoes_solicitante ||
        details?.motivo_recusa ||
        details?.motivo ||
        details?.triageMotivo ||
        details?.justificativa ||
        details?.patch?.observacoes_solicitante ||
        details?.patch?.motivo_recusa ||
        details?.patch?.motivo;

      const userName =
        recusaLog.usuario?.nome_completo ||
        recusaLog.usuario?.email ||
        logInfo?.usuarioNome ||
        s.solicitante?.nome_completo ||
        s.solicitante?.email;

      logInfo = {
        motivo: refusalMotivo || (logInfo?.motivo && !isGenericOrEmpty(logInfo.motivo) ? logInfo.motivo : null),
        usuarioNome: userName || logInfo?.usuarioNome || 'Atendente Responsável',
        dataRecusa: recusaLog.created_at || logInfo?.dataRecusa || s.created_at,
      };
    }
  }

  // Consider a request refused if:
  // 1. It has an explicit rejection entry in rejectionMap/logs OR
  // 2. Its status is 'encerrada' AND it never completed withdrawal or reservation
  const isRefused = Boolean(logInfo) || (!s.data_retirada_realizada && !s.equipamento_reservado_id);

  if (!isRefused) return null;

  const resolvedUser =
    logInfo?.usuarioNome && logInfo.usuarioNome !== 'Atendente' && logInfo.usuarioNome !== 'Atendente Responsável'
      ? logInfo.usuarioNome
      : (s.solicitante?.nome_completo || s.solicitante?.email || 'Atendente Responsável');

  // Find exact refusal message typed by the attendant during triage refusal:
  let exactMotivo: string | null = null;

  if (s.observacoes_solicitante && s.observacoes_solicitante.trim()) {
    exactMotivo = s.observacoes_solicitante.trim();
  } else if (logInfo?.motivo && !isGenericOrEmpty(logInfo.motivo)) {
    exactMotivo = logInfo.motivo;
  }

  if (!exactMotivo && logs && logs.length > 0) {
    for (const l of logs) {
      const details = l.details as any;
      const candidate =
        details?.observacoes_solicitante ||
        details?.motivo_recusa ||
        details?.motivo ||
        details?.triageMotivo ||
        details?.justificativa ||
        details?.patch?.observacoes_solicitante ||
        details?.patch?.motivo_recusa ||
        details?.patch?.motivo;

      if (candidate && !isGenericOrEmpty(candidate)) {
        exactMotivo = candidate;
        break;
      }
    }
  }

  return {
    motivo: exactMotivo || 'Motivo não informado',
    usuarioNome: resolvedUser,
    dataRecusa: logInfo?.dataRecusa || s.created_at || new Date().toISOString(),
  };
}

function StatusBadge({ status, isRecusada }: { status: string | null | undefined; isRecusada?: boolean }) {
  const cfg = getStatusSolicitacaoUi(status);
  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <Badge className={cfg.className}>{cfg.label}</Badge>
      {isRecusada && (
        <Badge variant="destructive" className="bg-red-600 hover:bg-red-700 text-white font-bold">
          Recusada
        </Badge>
      )}
    </div>
  );
}

const solicitanteName = (s: SolicitacaoComRelacoes) =>
  s?.solicitante?.nome_completo || s?.solicitante?.email || '—';
const beneficiarioName = (s: SolicitacaoComRelacoes) =>
  s?.beneficiario?.nome_completo || 'Mesmo responsável';
const tipoName = (s: SolicitacaoComRelacoes) => s?.tipo?.nome || '—';

function DadosSolicitacaoTab({
  solicitacao,
  rejectionMap,
}: {
  solicitacao: SolicitacaoComRelacoes;
  rejectionMap?: Map<string, any>;
}) {
  const { user, profile } = useAuth();
  const { data: logs = [] } = useAuditLogsQuery(solicitacao.id);

  const refusalData = useMemo(() => {
    const recusaLog = logs.find((l) => {
      const details = l.details as any;
      const toStatus = String(details?.to_status || details?.patch?.status || '');
      const fromStatus = String(details?.from_status || '');
      return (
        details?.recusada === true ||
        details?.triageDecision === 'recusado' ||
        Boolean(details?.motivo_recusa) ||
        Boolean(details?.triageMotivo) ||
        Boolean(details?.motivo) ||
        (toStatus === 'encerrada' && (fromStatus === 'triagem' || Boolean(details?.patch?.motivo_recusa) || Boolean(details?.patch?.motivo)))
      );
    });

    if (recusaLog) {
      const details = recusaLog.details as any;
      const extractedMotivo =
        solicitacao.observacoes_solicitante ||
        details?.observacoes_solicitante ||
        details?.motivo_recusa ||
        details?.motivo ||
        details?.triageMotivo ||
        details?.justificativa ||
        details?.patch?.observacoes_solicitante ||
        details?.patch?.motivo_recusa ||
        details?.patch?.motivo;

      const userRes =
        recusaLog.usuario?.nome_completo ||
        recusaLog.usuario?.email ||
        solicitacao.solicitante?.nome_completo ||
        solicitacao.solicitante?.email ||
        'Atendente Responsável';

      if (extractedMotivo && extractedMotivo !== 'Motivo não informado' && extractedMotivo !== 'Solicitação recusada pela equipe de atendimento.') {
        return {
          motivo: extractedMotivo,
          usuarioNome: userRes,
          dataRecusa: recusaLog.created_at,
        };
      }
    }

    return getSolicitacaoRefusalInfo(solicitacao, rejectionMap, logs);
  }, [logs, solicitacao, rejectionMap]);

  const isRecusada = Boolean(refusalData);

  const creationLog = useMemo(() => {
    return logs.find((l) => l.action_type === 'CREATED');
  }, [logs]);

  const displayMotivoSolicitacao = useMemo(() => {
    if (solicitacao.motivo_solicitacao && solicitacao.motivo_solicitacao.trim()) {
      return solicitacao.motivo_solicitacao.trim();
    }
    const creationMotivo =
      (creationLog?.details as any)?.motivo_solicitacao ||
      (creationLog?.details as any)?.motivo;

    if (creationMotivo && typeof creationMotivo === 'string' && creationMotivo.trim()) {
      return creationMotivo.trim();
    }

    return null;
  }, [creationLog, solicitacao.motivo_solicitacao]);

  const aprovacaoLog = useMemo(() => {
    return logs.find((l) => {
      const details = l.details as any;
      const toStatus = String(details?.to_status || details?.patch?.status || '');
      const fromStatus = String(details?.from_status || '');
      return (
        toStatus === 'aguardando_retirada' ||
        toStatus === 'aguardando_documentacao' ||
        toStatus === 'equipamento_emprestado' ||
        fromStatus === 'triagem' ||
        details?.triageDecision === 'aprovado'
      );
    });
  }, [logs]);

  const prazoLog = useMemo(() => {
    return logs.find((l) => {
      const details = l.details as any;
      return Boolean(
        details?.prazo_retirada ||
        details?.patch?.prazo_retirada ||
        details?.prazo_limite_retirada ||
        details?.alteracoes?.prazo_retirada ||
        details?.alteracoes?.prazo_limite_retirada
      );
    });
  }, [logs]);

  const quemRecusouNome = useMemo(() => {
    if (refusalData?.usuarioNome && refusalData.usuarioNome !== 'Atendente' && refusalData.usuarioNome !== 'Atendente Responsável') {
      return refusalData.usuarioNome;
    }
    const recusaLog = logs.find((l) => {
      const details = l.details as any;
      return (
        details?.recusada === true ||
        details?.triageDecision === 'recusado' ||
        (details?.to_status === 'encerrada' && Boolean(details?.motivo))
      );
    });
    return (
      (recusaLog?.details as any)?.usuario_nome ||
      recusaLog?.usuario?.nome_completo ||
      recusaLog?.usuario?.email ||
      solicitacao.solicitante?.nome_completo ||
      solicitacao.solicitante?.email ||
      'Atendente Responsável'
    );
  }, [refusalData, logs, solicitacao]);

  const dataRecusa = refusalData?.dataRecusa
    ? moment(refusalData.dataRecusa).format('DD/MM/YYYY [às] HH:mm')
    : null;

  const isAprovado = solicitacao.status !== 'triagem' && !isRecusada;
  const quemAprovouNome =
    (aprovacaoLog?.details as any)?.usuario_nome ||
    aprovacaoLog?.usuario?.nome_completo ||
    aprovacaoLog?.usuario?.email ||
    (isAprovado ? (solicitacao.solicitante?.nome_completo || solicitacao.solicitante?.email || 'Atendente Responsável') : null);

  const dataAprovacao = aprovacaoLog
    ? moment(aprovacaoLog.created_at).format('DD/MM/YYYY [às] HH:mm')
    : isAprovado
      ? moment(solicitacao.created_at).format('DD/MM/YYYY [às] HH:mm')
      : null;

  const temPrazo = Boolean(solicitacao.prazo_retirada || solicitacao.prazo_limite_retirada || prazoLog);
  const quemDefiniuPrazoNome =
    (prazoLog?.details as any)?.usuario_nome ||
    prazoLog?.usuario?.nome_completo ||
    prazoLog?.usuario?.email ||
    (temPrazo ? (solicitacao.solicitante?.nome_completo || solicitacao.solicitante?.email || 'Atendente Responsável') : null);

  const dataDefinicaoPrazo = prazoLog
    ? moment(prazoLog.created_at).format('DD/MM/YYYY [às] HH:mm')
    : aprovacaoLog
      ? moment(aprovacaoLog.created_at).format('DD/MM/YYYY [às] HH:mm')
      : temPrazo && solicitacao.created_at
        ? moment(solicitacao.created_at).format('DD/MM/YYYY [às] HH:mm')
        : null;

  const [alertasTriagem, setAlertasTriagem] = useState<{ enderecoDuplicado: string[]; carenciaUltimaDevolucao: string | null }>({
    enderecoDuplicado: [],
    carenciaUltimaDevolucao: null,
  });

  useEffect(() => {
    let active = true;
    async function checkAlertas() {
      const cepNorm = (solicitacao.solicitante?.cep || '').replace(/\D/g, '');
      const numNorm = (solicitacao.solicitante?.numero || '').trim().toLowerCase();
      let dupNames: string[] = [];
      let ultimaDev: string | null = null;

      if (cepNorm.length === 8 && numNorm) {
        const { data: sameAddr } = await supabase
          .from('usuarios')
          .select('id, nome_completo, cep, numero')
          .neq('id', solicitacao.solicitante_id)
          .eq('numero', solicitacao.solicitante?.numero || '');
        dupNames = (sameAddr || [])
          .filter((u: any) => (u.cep || '').replace(/\D/g, '') === cepNorm)
          .map((u: any) => u.nome_completo);
      }

      if (solicitacao.beneficiario_id) {
        const sessentaDiasAtras = moment().subtract(2, 'months').toISOString();
        const { data: prevSols } = await supabase
          .from('solicitacoes')
          .select('id')
          .eq('beneficiario_id', solicitacao.beneficiario_id)
          .neq('id', solicitacao.id);
        const prevIds = (prevSols || []).map((x: any) => x.id);
        if (prevIds.length > 0) {
          const { data: recentDevs } = await supabase
            .from('emprestimos')
            .select('data_devolucao_realizada')
            .in('solicitacao_id', prevIds)
            .not('data_devolucao_realizada', 'is', null)
            .gte('data_devolucao_realizada', sessentaDiasAtras)
            .order('data_devolucao_realizada', { ascending: false })
            .limit(1);
          if (recentDevs && recentDevs.length > 0 && recentDevs[0].data_devolucao_realizada) {
            ultimaDev = recentDevs[0].data_devolucao_realizada;
          }
        }
      }

      if (active) {
        setAlertasTriagem({ enderecoDuplicado: dupNames, carenciaUltimaDevolucao: ultimaDev });
      }
    }
    void checkAlertas();
    return () => { active = false; };
  }, [solicitacao.id, solicitacao.solicitante_id, solicitacao.beneficiario_id, solicitacao.solicitante?.cep, solicitacao.solicitante?.numero]);

  return (
    <div className="grid grid-cols-2 gap-4">
      {(alertasTriagem.enderecoDuplicado.length > 0 || alertasTriagem.carenciaUltimaDevolucao) && (
        <div className="col-span-2 p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-amber-900">
          <p className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-amber-800">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" /> Alertas Manuais de Triagem (Decisão #5 — Sem Bloqueio Automático)
          </p>
          {alertasTriagem.enderecoDuplicado.length > 0 && (
            <p className="text-xs">
              <strong>Possível duplicidade de endereço:</strong> outro(s) solicitante(s) no mesmo CEP e número ({alertasTriagem.enderecoDuplicado.join(', ')}).
            </p>
          )}
          {alertasTriagem.carenciaUltimaDevolucao && (
            <p className="text-xs">
              <strong>Carência de 2 meses:</strong> este beneficiário teve devolução registrada em{' '}
              <strong>{moment(alertasTriagem.carenciaUltimaDevolucao).format('DD/MM/YYYY')}</strong> (menos de 2 meses).
            </p>
          )}
        </div>
      )}
      <div>
        <p className="text-sm text-slate-500">Solicitante</p>
        <p className="font-medium">{solicitanteName(solicitacao)}</p>
      </div>
      <div>
        <p className="text-sm text-slate-500">Beneficiário</p>
        <p className="font-medium">{beneficiarioName(solicitacao)}</p>
      </div>
      <div>
        <p className="text-sm text-slate-500">Tipo de Equipamento</p>
        <p className="font-medium">{tipoName(solicitacao)}</p>
      </div>
      {(() => {
        const caracts = parseCaracteristicasSolicitadas(solicitacao.caracteristicas_solicitadas);
        const entries = Object.entries(caracts);
        if (entries.length === 0) return null;
        return (
          <div className="col-span-2 p-3 bg-blue-50/50 border border-blue-100 rounded-xl space-y-1.5">
            <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Características Solicitadas
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {entries.map(([k, v]) => (
                <Badge key={k} variant="secondary" className="bg-white border border-blue-200 text-blue-900 text-xs py-1 px-2.5 shadow-2xs">
                  <span className="text-slate-500 mr-1">{k}:</span>
                  <span className="font-bold">{String(v)}</span>
                </Badge>
              ))}
            </div>
          </div>
        );
      })()}
      <div>
        <p className="text-sm text-slate-500">Data da Solicitação</p>
        <p className="font-medium">
          {moment(solicitacao.created_at).format('DD/MM/YYYY HH:mm')}
        </p>
      </div>

      {isRecusada ? (
        <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl">
          <p className="text-xs font-semibold text-red-700 uppercase tracking-wider">Recusado Por</p>
          {quemRecusouNome ? (
            <div className="mt-1">
              <p className="font-semibold text-slate-900">{quemRecusouNome}</p>
              <p className="text-xs text-slate-500">{dataRecusa}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-1">Recusado pelo atendente</p>
          )}
        </div>
      ) : (
        <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl">
          <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Aprovado Por</p>
          {quemAprovouNome ? (
            <div className="mt-1">
              <p className="font-semibold text-slate-900">{quemAprovouNome}</p>
              <p className="text-xs text-slate-500">{dataAprovacao}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-1">Aguardando aprovação</p>
          )}
        </div>
      )}

      {!isRecusada && (
        <div className="p-3 bg-purple-50/70 border border-purple-100 rounded-xl">
          <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider">Prazo Definido Por</p>
          {quemDefiniuPrazoNome ? (
            <div className="mt-1">
              <p className="font-semibold text-slate-900">{quemDefiniuPrazoNome}</p>
              <p className="text-xs text-slate-500">{dataDefinicaoPrazo}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-1">Aguardando definição de prazo</p>
          )}
        </div>
      )}

      {solicitacao.prazo_limite_retirada && !isRecusada && (
        <div>
          <p className="text-sm text-slate-500">Limite para Retirada</p>
          <p className="font-medium">
            {moment(solicitacao.prazo_limite_retirada).format('DD/MM/YYYY')}
          </p>
        </div>
      )}
      {solicitacao.prazo_retirada && !isRecusada && (
        <div>
          <p className="text-sm text-slate-500">Prazo Definido para Retirada</p>
          <p className="font-medium">
            {moment(solicitacao.prazo_retirada).format('DD/MM/YYYY')}
          </p>
        </div>
      )}
      {displayMotivoSolicitacao && (
        <div className="col-span-2">
          <p className="text-sm text-slate-500">Mensagem do solicitante</p>
          <p className="font-medium">{displayMotivoSolicitacao}</p>
        </div>
      )}
    </div>
  );
}

function ImagensRetiradaTab({
  solicitacaoId,
  isBackOffice,
  solicitacao,
}: {
  solicitacaoId: string;
  isBackOffice: boolean;
  solicitacao?: SolicitacaoComRelacoes;
}) {
  const { user, profile } = useAuth();
  const { data: imagens = [], isLoading } = useImagensRetiradaQuery(solicitacaoId);
  const { data: logs = [] } = useAuditLogsQuery(solicitacaoId);
  const deleteImagemMutation = useDeleteImagemRetirada();
  const { toast } = useToast();

  const retiradaLog = useMemo(() => {
    return logs.find((l) => {
      const details = l.details as any;
      const toStatus = String(details?.to_status || details?.patch?.status || '');
      return (
        toStatus === 'equipamento_emprestado' ||
        Boolean(details?.data_retirada_realizada) ||
        (l.action_type === 'FILE_UPLOADED' && details?.bucket === 'imagens-retirada')
      );
    });
  }, [logs]);

  const foiRetirado = Boolean(solicitacao?.data_retirada_realizada || retiradaLog || solicitacao?.status === 'equipamento_emprestado');

  const registrouNome =
    retiradaLog?.usuario?.nome_completo ||
    retiradaLog?.usuario?.email ||
    (foiRetirado ? 'Atendente Responsável' : null);

  const dataHoraRegistro = retiradaLog
    ? moment(retiradaLog.created_at).format('DD/MM/YYYY [às] HH:mm')
    : foiRetirado && solicitacao?.data_retirada_realizada
      ? moment(solicitacao.data_retirada_realizada).format('DD/MM/YYYY [às] HH:mm')
      : null;

  const dataRetiradaRealizada = solicitacao?.data_retirada_realizada
    ? moment(solicitacao.data_retirada_realizada).format('DD/MM/YYYY [às] HH:mm')
    : dataHoraRegistro;

  if (isLoading) {
    return <Skeleton className="h-48" />;
  }

  return (
    <div className="space-y-4">
      {/* Banner de informações de Retirada */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Package className="w-4 h-4 text-blue-600" /> Registro de Retirada do Equipamento
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
          <div>
            <span className="text-slate-500 font-semibold block">Quando foi retirado:</span>
            <span className="font-bold text-slate-800 text-sm">
              {dataRetiradaRealizada || 'Pendente de retirada'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block">Registrado por (com data/hora):</span>
            <span className="font-medium text-slate-800">
              {registrouNome ? (
                <>
                  {registrouNome} {dataHoraRegistro ? `(${dataHoraRegistro})` : ''}
                </>
              ) : (
                'Pendente de registro'
              )}
            </span>
          </div>
        </div>
      </div>

      {imagens.length === 0 ? (
        <div className="text-center py-8 text-slate-500 border border-dashed rounded-xl">
          <Image className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhuma imagem de retirada anexada</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {imagens.map((imagem: any) => (
              <div key={imagem.id} className="relative group">
                <img
                  src={imagem.url_imagem}
                  alt="retirada"
                  className="w-full h-32 object-cover rounded-lg border"
                />
                {isBackOffice && (
                  <button
                    onClick={() => {
                      deleteImagemMutation.mutate(
                        { id: imagem.id, solicitacaoId, urlImagem: imagem.url_imagem },
                        {
                          onSuccess: () => toast({ title: 'Imagem removida' }),
                          onError: (err: any) =>
                            toast({ variant: 'destructive', title: 'Erro ao remover', description: err.message }),
                        }
                      );
                    }}
                    className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                {imagem.descricao && (
                  <p className="text-xs text-slate-500 mt-1 truncate">{imagem.descricao}</p>
                )}
              </div>
            ))}
          </div>

          {foiRetirado && solicitacao && (
            <div className="flex justify-end pt-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs flex items-center gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50"
                onClick={() => {
                  const details = retiradaLog?.details as any;
                  downloadTermoRetiradaPdf({
                    solicitacao_id: solicitacao.id,
                    protocolo: solicitacao.protocolo,
                    nome_solicitante: solicitacao.solicitante?.nome_completo || 'Solicitante',
                    cpf_solicitante: solicitacao.solicitante?.cpf ?? undefined,
                    nome_beneficiario: solicitacao.beneficiario?.nome_completo,
                    cpf_beneficiario: solicitacao.beneficiario?.cpf ?? undefined,
                    descricao_equipamento: solicitacao.tipo?.nome || 'Equipamento',
                    codigo_patrimonio: (solicitacao as any).equipamento_reservado?.codigo_patrimonio ?? undefined,
                    data_retirada: solicitacao.data_retirada_realizada || retiradaLog?.created_at || new Date(),
                    data_prevista_devolucao: details?.data_prevista_devolucao || moment().add(30, 'days').toDate(),
                    nome_responsavel: details?.nome_responsavel || registrouNome || 'Clube da Bengala',
                    nome_retirador: details?.nome_retirador || solicitacao.solicitante?.nome_completo || 'Solicitante',
                    cpf_retirador: details?.cpf_retirador || solicitacao.solicitante?.cpf || undefined,
                    parentesco_retirador: details?.parentesco_retirador || 'Próprio Solicitante',
                    observacoes: details?.observacoes,
                    imagens_retirada_urls: imagens.map((img: any) => img.url_imagem),
                  });
                }}
              >
                <FileText className="w-3.5 h-3.5" /> Baixar Termo de Retirada (PDF)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ImagensDevolucaoTabProps {
  solicitacaoId: string;
  isBackOffice: boolean;
  solicitacao?: SolicitacaoComRelacoes;
}

function ImagensDevolucaoTab({ solicitacaoId, isBackOffice, solicitacao }: ImagensDevolucaoTabProps) {
  const { user, profile } = useAuth();
  const { data: imagens = [], isLoading } = useImagensDevolucaoQuery(solicitacaoId);
  const { data: logs = [] } = useAuditLogsQuery(solicitacaoId);
  const deleteImagemMutation = useDeleteImagemDevolucao();
  const { toast } = useToast();

  const devolucaoLog = useMemo(() => {
    return logs.find((l) => {
      const details = l.details as any;
      const toStatus = String(details?.to_status || details?.patch?.status || '');
      return (
        toStatus === 'encerrada' ||
        toStatus === 'em_devolucao' ||
        Boolean(details?.novo_estado_conservacao) ||
        (l.action_type === 'FILE_UPLOADED' && details?.bucket === 'imagens-devolucao')
      );
    });
  }, [logs]);

  const foiDevolvido = Boolean(devolucaoLog || solicitacao?.status === 'encerrada' || solicitacao?.status === 'em_devolucao');

  const registrouNome =
    devolucaoLog?.usuario?.nome_completo ||
    devolucaoLog?.usuario?.email ||
    (foiDevolvido ? 'Atendente Responsável' : null);

  const dataHoraRegistro = devolucaoLog
    ? moment(devolucaoLog.created_at).format('DD/MM/YYYY [às] HH:mm')
    : foiDevolvido && solicitacao?.created_at
      ? moment(solicitacao.created_at).format('DD/MM/YYYY [às] HH:mm')
      : null;

  if (isLoading) {
    return <Skeleton className="h-48" />;
  }

  return (
    <div className="space-y-4">
      {/* Banner de informações de Devolução */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <RefreshCw className="w-4 h-4 text-emerald-600" /> Registro de Devolução do Equipamento
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
          <div>
            <span className="text-slate-500 font-semibold block">Quando foi devolvido:</span>
            <span className="font-bold text-slate-800 text-sm">
              {dataHoraRegistro || 'Pendente de devolução'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block">Registrado por (com data/hora):</span>
            <span className="font-medium text-slate-800">
              {registrouNome ? (
                <>
                  {registrouNome} {dataHoraRegistro ? `(${dataHoraRegistro})` : ''}
                </>
              ) : (
                'Pendente de registro'
              )}
            </span>
          </div>
        </div>
      </div>

      {imagens.length === 0 ? (
        <div className="text-center py-8 text-slate-500 border border-dashed rounded-xl">
          <Image className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhuma imagem de devolução anexada</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {imagens.map((imagem: any) => (
            <div key={imagem.id} className="relative group">
              <img
                src={imagem.url_imagem}
                alt="devolucao"
                className="w-full h-32 object-cover rounded-lg border"
              />
              {isBackOffice && (
                <button
                  onClick={() => {
                    deleteImagemMutation.mutate(
                      { id: imagem.id, solicitacaoId, urlImagem: imagem.url_imagem },
                      {
                        onSuccess: () => toast({ title: 'Imagem removida' }),
                        onError: (err: any) =>
                          toast({ variant: 'destructive', title: 'Erro ao remover', description: err.message }),
                      }
                    );
                  }}
                  className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
              {imagem.estado_conservacao && (
                <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-60 text-white text-xs p-1 rounded-b-lg">
                  {imagem.estado_conservacao}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface RecibosTabProps {
  solicitacaoId: string;
}

function RecibosTab({ solicitacaoId }: RecibosTabProps) {
  const { data: recibo, isLoading } = useReciboQuery(solicitacaoId);
  const { toast } = useToast();

  if (isLoading) {
    return <Skeleton className="h-48" />;
  }

  if (!recibo) {
    return (
      <div className="text-center py-8 text-slate-500">
        <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p>Nenhum recibo de pagamento registrado</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 bg-slate-50 p-4 rounded-lg">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-sm text-slate-500">Nome Completo</p>
          <p className="font-medium">{recibo.nome_completo}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500">CPF</p>
          <p className="font-medium">{recibo.cpf}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Equipamento</p>
          <p className="font-medium">{recibo.descricao_equipamento}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Valor Pago</p>
          <p className="font-medium text-emerald-600">
            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(recibo.valor_pago || 0)}
          </p>
        </div>
        <div className="col-span-2">
          <p className="text-sm text-slate-500">Data de Emissão</p>
          <p className="font-medium">{moment(recibo.created_at).format('DD/MM/YYYY HH:mm')}</p>
        </div>
      </div>
      {recibo.texto_customizado && (
        <div className="border-t pt-4">
          <p className="text-sm text-slate-500 mb-2">Observações</p>
          <p className="text-slate-700">{recibo.texto_customizado}</p>
        </div>
      )}
      <Button
        onClick={() => {
          downloadReceiptPdf(recibo);
          toast({ title: 'PDF do recibo gerado com sucesso' });
        }}
        className="w-full"
      >
        <FileText className="w-4 h-4 mr-2" /> Baixar Recibo em PDF
      </Button>
    </div>
  );
}

export default function Solicitacoes() {
  const { toast } = useToast();
  const { role, user, profile } = useAuth();
  const isBackOffice = isBackOfficeRole(role);
  const isManager = role === 'gerente' || role === 'ceo';

  const [viewMode, setViewMode] = useState<'normal' | 'historico'>('normal');
  const [historicoPage, setHistoricoPage] = useState(0);
  const pageSize = 50;

  const solicitacoesQuery = useSolicitacoesQuery(
    viewMode === 'normal'
      ? { includeEncerradas: false }
      : { statuses: ['encerrada'], page: historicoPage, pageSize }
  );
  const tiposQuery = useTiposEquipamentoQuery();
  const equipamentosQuery = useEquipamentosQuery();
  const beneficiariosQuery = useBeneficiariosQuery();
  const nucleosAdminQuery = useNucleosQuery();
  const { data: rejectionMap } = useRejectionLogsQuery();
  const [selected, setSelected] = useState<SolicitacaoComRelacoes | null>(null);
  const { data: selectedLogs = [] } = useAuditLogsQuery(selected?.id);
  const { data: configSistema } = useConfiguracoesSistema('geral');

  const createMutation = useCreateSolicitacao();
  const updateMutation = useUpdateSolicitacao();
  const deleteMutation = useDeleteSolicitacao();
  const reservarMutation = useReservarEquipamento();
  const transferirMutation = useTransferirSolicitacao();
  const uploadImagemMutation = useUploadImagemRetirada();

  const registrarPrazoMutation = useRegistrarPrazoRetirada();
  const registrarRetiradaMutation = useRegistrarRetirada();
  const registrarDevolucaoMutation = useRegistrarDevolucao();
  const registrarBoletoMutation = useRegistrarBoletoRessarcimento();
  const registrarPagamentoMutation = useRegistrarPagamentoRessarcimento();
  const uploadImagemDevolucaoMutation = useUploadImagemDevolucao();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [tipoFilter, setTipoFilter] = useState('todos');
  const [dateFilter, setDateFilter] = useState('todas');
  const [selectedDate, setSelectedDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [triageModalOpen, setTriageModalOpen] = useState(false);
  const [reserveModalOpen, setReserveModalOpen] = useState(false);
  const [uploadImagesModalOpen, setUploadImagesModalOpen] = useState(false);
  const [prazoModalOpen, setPrazoModalOpen] = useState(false);
  const [retiradaModalOpen, setRetiradaModalOpen] = useState(false);
  const [devolucaoModalOpen, setDevolucaoModalOpen] = useState(false);
  const [boletoModalOpen, setBoletoModalOpen] = useState(false);
  const [pagamentoModalOpen, setPagamentoModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferDestino, setTransferDestino] = useState('');
  const [transferMotivo, setTransferMotivo] = useState('');
  const [nucleosAtivos, setNucleosAtivos] = useState<Array<{ id: string; nome: string; cidade?: string | null; estado?: string | null }>>([]);

  useEffect(() => {
    if (transferModalOpen) {
      supabase.from('nucleos').select('id, nome, cidade, estado').eq('is_ativo', true).then(({ data }) => {
        setNucleosAtivos(data || []);
      });
    } else {
      setTransferDestino('');
      setTransferMotivo('');
    }
  }, [transferModalOpen]);

  const [triageDecision, setTriageDecision] = useState<'aprovado' | 'recusado' | null>(null);
  const [triageMotivo, setTriageMotivo] = useState('');
  const [showTriageRejectInput, setShowTriageRejectInput] = useState(false);
  const [retiradaDataRealizada, setRetiradaDataRealizada] = useState(moment().format('YYYY-MM-DD'));

  const [uploadingImages, setUploadingImages] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [prazoData, setPrazoData] = useState('');
  const [retiradaData, setRetiradaData] = useState('');
  const [retiradaEquipamento, setRetiradaEquipamento] = useState('');
  const [retiradaEquipamentoId, setRetiradaEquipamentoId] = useState('');
  const [retiradaResponsavel, setRetiradaResponsavel] = useState('');
  const [retiradaNomeRetirador, setRetiradaNomeRetirador] = useState('');
  const [retiradaCpfRetirador, setRetiradaCpfRetirador] = useState('');
  const [retiradaParentesco, setRetiradaParentesco] = useState('Próprio Solicitante');
  const [retiradaObservacoes, setRetiradaObservacoes] = useState('');
  const [retiradaValorNominal, setRetiradaValorNominal] = useState<string>('');
  const [retiradaAtributos, setRetiradaAtributos] = useState<Record<string, any>>({});
  const [retiradaFiles, setRetiradaFiles] = useState<File[]>([]);
  const [uploadingRetirada, setUploadingRetirada] = useState(false);
  const [devolucaoFiles, setDevolucaoFiles] = useState<File[]>([]);
  const [devolucaoEstado, setDevolucaoEstado] = useState('bom');
  const [renovacaoModalOpen, setRenovacaoModalOpen] = useState(false);
  const [renovacaoFiles, setRenovacaoFiles] = useState<File[]>([]);
  const [renovacaoJustificativa, setRenovacaoJustificativa] = useState('');
  const [uploadingRenovacao, setUploadingRenovacao] = useState(false);
  const [boletoLink, setBoletoLink] = useState('');
  const [boletoValor, setBoletoValor] = useState('');
  const [boloPrazo, setBoloPrazo] = useState('');
  const [boletoTexto, setBoletoTexto] = useState('');
  const [generandoCobranca, setGenerandoCobranca] = useState(false);
  const [uploadingDevolucao, setUploadingDevolucao] = useState(false);
  const [formData, setFormData] = useState({
    beneficiario_id: '',
    tipo_equipamento_id: '',
    motivo_solicitacao: '',
    como_conheceu: '',
    tempo_estimado_meses: '',
    aceitou_termos: false,
  });

  const [novoBeneficiario, setNovoBeneficiario] = useState({
    nome_completo: '',
    cpf: '',
    data_nascimento: '',
    altura_cm: '',
    peso_kg: '',
    tamanho_calcado: '',
  });

  const createBeneficiario = useCreateBeneficiario();

  const { data: cepData, loading: cepLoading, error: cepError, fetchCEP } = useViaCEP();
  const { coordinates, loading: geoLoading, error: geoError, fetchCoordinates } = useGeocoding();
  const [cepInput, setCepInput] = useState('');
  const [nucleosProximos, setNucleosProximos] = useState<Nucleo[]>([]);
  const [loadingNucleos, setLoadingNucleos] = useState(false);
  const [selectedNucleoId, setSelectedNucleoId] = useState<string>('');
  const [fallbackMode, setFallbackMode] = useState(false);

  const handleCepBlur = async () => {
    const rawCep = cleanCPF(cepInput);
    if (rawCep.length === 8) {
      setFallbackMode(false);
      const data = await fetchCEP(rawCep);
      if (data && !data.erro) {
        const enderecoCompleto = `${data.logradouro}, ${data.bairro}, ${data.localidade}, ${data.uf}, Brasil`;
        const coords = await fetchCoordinates(enderecoCompleto);

        if (coords) {
          processarNucleosComCoordenadas(coords.latitude, coords.longitude);
        } else {
          setFallbackMode(true);
        }
      } else {
        setFallbackMode(true);
      }
    }
  };

  const processarNucleosComCoordenadas = (userLat: number, userLon: number) => {
    setLoadingNucleos(true);
    try {
      const allNucleosDb = nucleosAdminQuery.data || [];
      const nucleosFormatados: Nucleo[] = allNucleosDb.map((n: any) => {
        const enderecoCompleto = n.endereco || [n.logradouro || n.rua, n.numero, n.bairro, n.cidade, n.estado]
          .filter(Boolean)
          .join(', ');

        const dist = (n.latitude && n.longitude)
          ? calculateDistance(userLat, userLon, Number(n.latitude), Number(n.longitude))
          : 9999;

        return {
          id: n.id,
          nome: n.nome,
          endereco: enderecoCompleto,
          latitude: Number(n.latitude) || 0,
          longitude: Number(n.longitude) || 0,
          distancia_km: dist,
        };
      }).sort((a: Nucleo, b: Nucleo) => a.distancia_km - b.distancia_km);

      setNucleosProximos(nucleosFormatados);
    } catch (err) {
      console.error("Erro ao processar núcleos no mapa", err);
      setFallbackMode(true);
    } finally {
      setLoadingNucleos(false);
    }
  };

  const solicitacoes = solicitacoesQuery.data ?? [];
  const tipos = tiposQuery.data ?? [];
  const equipamentos = equipamentosQuery.data ?? [];
  const beneficiarios = beneficiariosQuery.data ?? [];

  const { data: equipamentosDisponiveisLazy = [] } = useEquipamentosDisponiveisQuery(
    retiradaModalOpen && !selected?.equipamento_reservado_id ? selected?.tipo_equipamento_id : undefined,
    selected?.nucleo_id
  );

  const listaEquipamentosRetirada = useMemo(() => {
    const isEmManutencao = (e: any) =>
      e.status === 'manutencao' ||
      Boolean(e.em_manutencao) ||
      Boolean(e.atributos_especificos?.em_manutencao);

    if (equipamentosDisponiveisLazy.length > 0) {
      return (equipamentosDisponiveisLazy as any[]).filter(
        (e) => e.status === 'disponivel' && !isEmManutencao(e)
      );
    }
    return (equipamentos as any[]).filter(
      (e) => e.status === 'disponivel' && !isEmManutencao(e) && e.tipo_id === selected?.tipo_equipamento_id
    );
  }, [equipamentosDisponiveisLazy, equipamentos, selected?.tipo_equipamento_id]);

  useEffect(() => {
    if (
      role === 'solicitante' &&
      !solicitacoesQuery.isLoading &&
      !beneficiariosQuery.isLoading &&
      solicitacoes.length === 0 &&
      beneficiarios.length === 0
    ) {
      setModalOpen(true);
    }
  }, [role, solicitacoes.length, beneficiarios.length, solicitacoesQuery.isLoading, beneficiariosQuery.isLoading]);

  const [caracteristicasRespostas, setCaracteristicasRespostas] = useState<Record<string, string>>({});
  const caracteristicasQuery = useCaracteristicasByTipoQuery(formData.tipo_equipamento_id || null);
  const caracteristicas = caracteristicasQuery.data ?? [];

  const filtered = useMemo(() => {
    let list = [...solicitacoes];
    if (searchTerm) {
      const t = searchTerm.toLowerCase();
      list = list.filter(
        (s) =>
          s.protocolo?.toLowerCase().includes(t) ||
          solicitanteName(s).toLowerCase().includes(t) ||
          beneficiarioName(s).toLowerCase().includes(t)
      );
    }
    if (statusFilter !== 'todos') list = list.filter((s) => s.status === statusFilter);
    if (tipoFilter !== 'todos') list = list.filter((s) => s.tipo_equipamento_id === tipoFilter);

    if (dateFilter !== 'todas') {
      const now = moment();
      list = list.filter((s) => {
        if (!s.created_at) return false;
        const itemDate = moment(s.created_at);

        if (dateFilter === 'hoje') {
          return itemDate.isSame(now, 'day');
        }
        if (dateFilter === 'ultimos_7_dias') {
          return itemDate.isAfter(moment().subtract(7, 'days'));
        }
        if (dateFilter === 'ultimos_30_dias') {
          return itemDate.isAfter(moment().subtract(30, 'days'));
        }
        if (dateFilter === 'este_mes') {
          return itemDate.isSame(now, 'month');
        }
        if (dateFilter === 'especifica' && selectedDate) {
          return itemDate.isSame(moment(selectedDate), 'day');
        }
        return true;
      });
    }

    return list;
  }, [solicitacoes, searchTerm, statusFilter, tipoFilter, dateFilter, selectedDate]);

  const counts = useMemo(
    () => ({
      triagem: solicitacoes.filter((s) => s.status === 'triagem').length,
      aguardando_documentacao: solicitacoes.filter((s) => s.status === 'aguardando_documentacao').length,
      aguardando_retirada: solicitacoes.filter((s) => s.status === 'aguardando_retirada').length,
      em_cobranca: solicitacoes.filter((s) => s.status === 'em_cobranca').length,
      encerrada: solicitacoes.filter((s) => s.status === 'encerrada').length,
    }),
    [solicitacoes]
  );

  const openNewModal = () => {
    if (isBackOffice) {
      toast({ variant: 'destructive', title: 'Ação não permitida', description: 'A criação de solicitações é exclusiva para contas de Solicitante (Decisão #2).' });
      return;
    }
    setFormData({ beneficiario_id: '', tipo_equipamento_id: '', motivo_solicitacao: '', como_conheceu: '', tempo_estimado_meses: '', aceitou_termos: false });
    setCaracteristicasRespostas({});
    setNovoBeneficiario({ nome_completo: '', cpf: '', data_nascimento: '', altura_cm: '', peso_kg: '', tamanho_calcado: '' });
    setCepInput('');
    setSelectedNucleoId('');
    setNucleosProximos([]);
    setFallbackMode(false);
    setModalOpen(true);
  };

  const handleCreate = async () => {
    if (isBackOffice) {
      toast({ variant: 'destructive', title: 'Ação não permitida', description: 'Contas de backoffice não podem criar solicitações.' });
      return;
    }
    if (!formData.tipo_equipamento_id || !formData.beneficiario_id) return;
    // Decisão #7: Características dinâmicas são opcionais e incluem 'Não sei'.
    if (!formData.aceitou_termos) {
      toast({ variant: 'destructive', title: 'Aceite os termos de empréstimo para continuar.' });
      return;
    }

    let finalBeneficiarioId = formData.beneficiario_id;

    if (finalBeneficiarioId === 'novo') {
      if (
        !novoBeneficiario.nome_completo ||
        !novoBeneficiario.cpf ||
        !novoBeneficiario.data_nascimento ||
        !novoBeneficiario.altura_cm ||
        !novoBeneficiario.peso_kg
      ) {
        toast({
          variant: 'destructive',
          title: 'Preencha os dados obrigatórios do novo beneficiário (nome, CPF, data de nascimento, altura e peso).',
        });
        return;
      }
      try {
        const payload = {
          nome_completo: novoBeneficiario.nome_completo,
          cpf: cleanCPF(novoBeneficiario.cpf),
          data_nascimento: novoBeneficiario.data_nascimento,
          altura_cm: novoBeneficiario.altura_cm ? Number(novoBeneficiario.altura_cm) : null,
          peso_kg: novoBeneficiario.peso_kg ? Number(novoBeneficiario.peso_kg) : null,
          tamanho_calcado: novoBeneficiario.tamanho_calcado ? Number(novoBeneficiario.tamanho_calcado) : null,
        };
        const benefData = await createBeneficiario.mutateAsync(payload);
        if (benefData) {
          finalBeneficiarioId = benefData.id;
        } else {
          throw new Error('Falha ao criar o beneficiário.');
        }
      } catch (err: any) {
        if (err?.code === '23505' || err?.message?.includes('23505') || err?.message?.includes('já está cadastrado')) {
          toast({
            variant: 'destructive',
            title: 'CPF já cadastrado',
            description: 'Este CPF já está cadastrado para outro beneficiário no sistema.',
          });
        } else {
          toast({ variant: 'destructive', title: 'Erro', description: err.message });
        }
        return;
      }
    }

    createMutation.mutate(
      {
        beneficiario_id: finalBeneficiarioId,
        tipo_equipamento_id: formData.tipo_equipamento_id,
        caracteristicas_solicitadas: caracteristicasRespostas,
        motivo_solicitacao: formData.motivo_solicitacao.trim() || undefined,
        como_conheceu: formData.como_conheceu || undefined,
        tempo_estimado_meses: formData.tempo_estimado_meses ? Number(formData.tempo_estimado_meses) : undefined,
        nucleo_id: selectedNucleoId || undefined,
      },
      {
        onSuccess: () => {
          toast({ title: 'Sucesso', description: 'A solicitação foi registrada e está em andamento.' });
          setModalOpen(false);
        },
        onError: (err) =>
          toast({ variant: 'destructive', title: 'Erro ao criar', description: err.message }),
      }
    );
  };

  const updateStatus = (sol: SolicitacaoComRelacoes, newStatus: StatusSolicitacao, motivo?: string) => {
    updateMutation.mutate(
      {
        id: sol.id,
        patch: { status: newStatus },
        ...(newStatus === 'encerrada' && motivo ? { motivoRecusa: motivo } : {}),
      },
      {
        onSuccess: async () => {
          toast({ title: `Status atualizado: ${getStatusSolicitacaoUi(newStatus).label}` });
          setTriageModalOpen(false);

          if (newStatus === 'encerrada' && motivo && sol.solicitante_id) {
            try {
              await supabase.from('notificacoes').insert({
                solicitacao_id: sol.id,
                usuario_id: sol.solicitante_id,
                tipo: 'retirada',
                titulo: `Solicitação ${sol.protocolo || ''} Recusada`,
                descricao: `Sua solicitação foi recusada. Motivo: ${motivo}`,
                lido: false,
              });
            } catch (e) {}
          }

          // Abre modal de upload se foi aprovado
          if (newStatus === 'aguardando_retirada') {
            setSelected(sol);
            setUploadImagesModalOpen(true);
          }
        },
        onError: (err) =>
          toast({ variant: 'destructive', title: 'Erro', description: err.message }),
      }
    );
  };

  const handleReserve = (equipamentoId: string) => {
    if (!selected) return;
    reservarMutation.mutate(
      { solicitacaoId: selected.id, equipamentoId },
      {
        onSuccess: () => {
          toast({ title: 'Equipamento reservado' });
          setReserveModalOpen(false);
        },
        onError: (err) =>
          toast({ variant: 'destructive', title: 'Erro ao reservar', description: err.message }),
      }
    );
  };

  const handleDelete = (sol: SolicitacaoComRelacoes) => {
    if (role === 'solicitante' || role === 'atendente') return;
    if (!confirm('Tem certeza que deseja excluir esta solicitação?')) return;
    deleteMutation.mutate(sol.id, {
      onSuccess: () => toast({ title: 'Solicitação excluída' }),
      onError: (err) =>
        toast({ variant: 'destructive', title: 'Erro ao excluir', description: err.message }),
    });
  };

  const handleRefresh = () => {
    solicitacoesQuery.refetch();
    equipamentosQuery.refetch();
  };

  if (solicitacoesQuery.isLoading || tiposQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (solicitacoesQuery.isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-500" />
          <p className="text-slate-700 font-medium">Não foi possível carregar as solicitações.</p>
          <p className="text-sm text-slate-500 mb-4">{solicitacoesQuery.error?.message}</p>
          <Button variant="outline" onClick={handleRefresh}>
            <RefreshCw className="w-4 h-4 mr-2" /> Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const kpiCards = [
    { key: 'triagem', label: 'Triagem', value: counts.triagem, color: 'blue', icon: Plus },
    { key: 'aguardando_documentacao', label: 'Documentação', value: counts.aguardando_documentacao, color: 'yellow', icon: Clock },
    { key: 'aguardando_retirada', label: 'Retirada', value: counts.aguardando_retirada, color: 'purple', icon: Package },
    { key: 'em_cobranca', label: 'Cobrança', value: counts.em_cobranca, color: 'cyan', icon: AlertCircle },
    { key: 'encerrada', label: 'Concluídos', value: counts.encerrada, color: 'emerald', icon: CheckCircle },
  ];

  const solicitacoesToRender = filtered;
  const emAndamento = viewMode === 'normal' ? solicitacoesToRender.filter((s) => s.status !== 'encerrada') : [];
  const concluidas = viewMode === 'normal' ? solicitacoesToRender.filter((s) => s.status === 'encerrada') : solicitacoesToRender;

  const renderSolicitacaoItem = (s: SolicitacaoComRelacoes) => {
    const refusalInfo = getSolicitacaoRefusalInfo(s, rejectionMap);
    const isRecusada = Boolean(refusalInfo);

    return (
      <div
        key={s.id}
        className="flex items-center justify-between p-4 hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${s.status === 'encerrada' ? (isRecusada ? 'bg-gradient-to-br from-red-500 to-red-600' : 'bg-gradient-to-br from-emerald-500 to-emerald-600') : 'bg-gradient-to-br from-blue-500 to-blue-600'}`}>
            <FileText className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold text-slate-900 text-base">
                {tipoName(s)}
              </p>
              <StatusBadge status={s.status} isRecusada={isRecusada} />
            </div>
            {(() => {
              const caracts = parseCaracteristicasSolicitadas(s.caracteristicas_solicitadas);
              const entries = Object.entries(caracts);
              if (entries.length === 0) return null;
              return (
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  {entries.map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200/80 rounded px-1.5 py-0.5"
                    >
                      <span className="font-semibold text-blue-900 mr-1">{k}:</span>
                      {String(v)}
                    </span>
                  ))}
                </div>
              );
            })()}
            <div className="flex items-center gap-4 mt-1 text-sm text-slate-500 flex-wrap">
              <span className="flex items-center gap-1 font-mono text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                #{s.protocolo || s.id.slice(0, 8)}
              </span>
              <span className="flex items-center gap-1">
                <User className="w-3 h-3" />
                {solicitanteName(s)}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {moment(s.created_at).format('DD/MM/YYYY')}
              </span>
            </div>
            {s.link_boleto_ressarcimento && (
              <div className="flex items-center gap-2 mt-2 text-xs flex-wrap">
                <span className={`px-2 py-0.5 rounded-full font-semibold ${s.pagamento_ressarcimento_realizado ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                  {s.pagamento_ressarcimento_realizado ? 'Cobrança Paga' : 'Cobrança Pendente'}
                </span>
                <span className="text-slate-600 font-bold">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(s.valor_boleto_ressarcimento || 0)}
                </span>
                {!s.pagamento_ressarcimento_realizado && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[10px] text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 flex items-center gap-1 border border-indigo-100 rounded"
                    onClick={(e: React.MouseEvent) => {
                      e.stopPropagation();
                      navigator.clipboard.writeText(s.link_boleto_ressarcimento || '');
                      toast({ title: 'Copiado!', description: 'Link da fatura copiado para a área de transferência.' });
                    }}
                  >
                    <Copy className="w-2.5 h-2.5" /> Copiar Link Fatura
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isBackOffice && s.status === 'triagem' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setShowTriageRejectInput(false); setDetailModalOpen(true); }}
            >
              Iniciar Triagem
            </Button>
          )}
          {isBackOffice && s.status === 'aguardando_documentacao' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setReserveModalOpen(true); }}
            >
              Reservar
            </Button>
          )}
          {isBackOffice && s.status === 'aguardando_retirada' && !s.prazo_retirada && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setPrazoModalOpen(true); }}
              className="text-orange-600 border-orange-200"
            >
              <Calendar className="w-4 h-4 mr-2" />
              Definir Prazo
            </Button>
          )}
          {isBackOffice && s.status === 'aguardando_retirada' && s.prazo_retirada && !s.data_retirada_realizada && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelected(s);
                const eq = s.equipamento_reservado_id ? equipamentos.find(e => e.id === s.equipamento_reservado_id) : undefined;
                setRetiradaEquipamentoId(s.equipamento_reservado_id || '');
                setRetiradaValorNominal('');
                setRetiradaAtributos(eq?.atributos_especificos ? (eq.atributos_especificos as Record<string, any>) : {});
                setRetiradaResponsavel(user?.full_name || '');
                setRetiradaNomeRetirador(s.solicitante?.nome_completo || s.beneficiario?.nome_completo || '');
                setRetiradaCpfRetirador(s.solicitante?.cpf || s.beneficiario?.cpf || '');
                setRetiradaParentesco('Próprio Solicitante');
                setRetiradaObservacoes('');
                setRetiradaFiles([]);
                setRetiradaEquipamento(moment().add(30, 'days').format('YYYY-MM-DD'));
                setRetiradaDataRealizada(moment().format('YYYY-MM-DD'));
                setRetiradaModalOpen(true);
              }}
              className="text-blue-600 border-blue-200"
            >
              <Package className="w-4 h-4 mr-2" />
              Registrar Retirada
            </Button>
          )}
          {isBackOffice && s.status === 'equipamento_emprestado' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setDevolucaoModalOpen(true); }}
              className="text-green-600 border-green-200"
            >
              <CheckCircle className="w-4 h-4 mr-2" />
              Registrar Devolução
            </Button>
          )}
          {!isBackOffice && s.status === 'equipamento_emprestado' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setRenovacaoModalOpen(true); }}
              className="text-blue-600 border-blue-200"
            >
              Solicitar Renovação
            </Button>
          )}
          {isManager && s.status === 'em_cobranca' && !s.pagamento_ressarcimento_realizado && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setSelected(s); setPagamentoModalOpen(true); }}
              className="text-emerald-600 border-emerald-200"
            >
              <CheckCircle className="w-4 h-4 mr-2" />
              Recebimento
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setSelected(s); setDetailModalOpen(true); }}>
                <Eye className="w-4 h-4 mr-2" /> Visualizar
              </DropdownMenuItem>
              {isManager && (s.status === 'equipamento_emprestado' || s.status === 'em_cobranca' || s.status === 'em_devolucao') && (
                <DropdownMenuItem onClick={() => { 
                  setSelected(s); 
                  const eq = s.equipamento_reservado_id ? equipamentos.find(e => e.id === s.equipamento_reservado_id) : undefined;
                  setBoletoValor('');
                  setBoletoModalOpen(true); 
                }}>
                  <FileText className="w-4 h-4 mr-2" /> Registrar Boleto / Multa
                </DropdownMenuItem>
              )}
              {isBackOffice && (
                <>
                  <DropdownMenuItem onClick={() => { setSelected(s); setTriageModalOpen(true); }}>
                    <Edit className="w-4 h-4 mr-2" /> Triar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { setSelected(s); setTransferModalOpen(true); }}>
                    <ArrowRight className="w-4 h-4 mr-2" /> Transferir de Núcleo
                  </DropdownMenuItem>
                </>
              )}
              {isBackOffice && role !== 'atendente' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => handleDelete(s)}
                    className="text-red-600"
                  >
                    <Trash2 className="w-4 h-4 mr-2" /> Excluir
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {viewMode === 'normal' && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {kpiCards.map(({ key, label, value, color, icon: Icon }) => (
            <Card
              key={key}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => setStatusFilter(key)}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className={`text-2xl font-bold text-${color}-600`}>{value}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center`}>
                    <Icon className={`w-5 h-5 text-${color}-600`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4 mb-2">
        {/* Superior: Barra de Pesquisa e Botão Nova Solicitação */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
          <div className="relative flex-1 max-w-2xl">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Buscar por protocolo, responsável..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-sm w-full"
            />
          </div>
          {!isBackOffice && (
            <Button onClick={openNewModal} className="gap-2 bg-blue-600 hover:bg-blue-700 whitespace-nowrap">
              <Plus className="w-4 h-4" /> Nova Solicitação
            </Button>
          )}
        </div>

        {/* Inferior: Filtros */}
        <div className="flex flex-wrap gap-3 items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
          <div className="flex items-center gap-2">
            <Select
              value={dateFilter}
              onValueChange={(v) => {
                setDateFilter(v);
                if (v !== 'especifica') setSelectedDate('');
              }}
            >
              <SelectTrigger className="w-[170px] text-sm bg-white">
                <Calendar className="w-4 h-4 mr-2 text-blue-600 shrink-0" />
                <SelectValue placeholder="Filtrar por data" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as datas</SelectItem>
                <SelectItem value="hoje">Criadas Hoje</SelectItem>
                <SelectItem value="ultimos_7_dias">Últimos 7 dias</SelectItem>
                <SelectItem value="ultimos_30_dias">Últimos 30 dias</SelectItem>
                <SelectItem value="este_mes">Este mês</SelectItem>
                <SelectItem value="especifica">Data específica...</SelectItem>
              </SelectContent>
            </Select>

            {dateFilter === 'especifica' && (
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-[155px] text-sm bg-white"
              />
            )}
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 bg-white"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {Object.entries(STATUS_SOLICITACAO_UI).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={tipoFilter} onValueChange={setTipoFilter}>
            <SelectTrigger className="w-48 bg-white"><SelectValue placeholder="Tipo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {tipos.map((tipo) => (
                <SelectItem key={tipo.id} value={tipo.id}>{tipo.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <div className="flex-1 min-w-[20px]"></div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={handleRefresh} className="gap-2 bg-white hover:bg-slate-100">
              <RefreshCw className={`w-4 h-4 ${solicitacoesQuery.isFetching ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant={viewMode === 'historico' ? 'default' : 'outline'}
              onClick={() => {
                if (viewMode === 'historico') {
                  setViewMode('normal');
                  setHistoricoPage(0);
                } else {
                  setViewMode('historico');
                  setHistoricoPage(0);
                }
              }}
              className={`gap-2 ${viewMode !== 'historico' ? 'bg-white hover:bg-slate-100' : ''}`}
            >
              <History className="w-4 h-4" /> {viewMode === 'historico' ? 'Voltar' : 'Ver Histórico'}
            </Button>
          </div>
        </div>
      </div>

      {emAndamento.length === 0 && concluidas.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center text-slate-500">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>Nenhuma solicitação encontrada</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {emAndamento.length > 0 && (
            <Card className="overflow-hidden border">
              <div className="px-4 py-3 border-b bg-slate-50 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                  <span>Solicitações em Andamento</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800">
                    {emAndamento.length}
                  </span>
                </h3>
              </div>
              <CardContent className="p-0 divide-y divide-slate-100">
                {emAndamento.map(renderSolicitacaoItem)}
              </CardContent>
            </Card>
          )}

          {concluidas.length > 0 && (
            <Card className="overflow-hidden border border-emerald-200">
              <div className="px-4 py-3 border-b bg-emerald-50/70 text-emerald-900 flex items-center justify-between">
                <h3 className="font-semibold text-sm sm:text-base flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Concluídos</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800">
                    {concluidas.length}
                  </span>
                </h3>
              </div>
              <CardContent className="p-0 divide-y divide-slate-100">
                {concluidas.map(renderSolicitacaoItem)}
              </CardContent>
              {viewMode === 'historico' && (
                <div className="p-4 border-t flex justify-between items-center bg-slate-50">
                  <Button
                    variant="outline"
                    disabled={historicoPage === 0}
                    onClick={() => setHistoricoPage(p => p - 1)}
                  >
                    Anterior
                  </Button>
                  <span className="text-sm text-slate-500">Página {historicoPage + 1}</span>
                  <Button
                    variant="outline"
                    disabled={concluidas.length < pageSize}
                    onClick={() => setHistoricoPage(p => p + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Nova Solicitação */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova Solicitação</DialogTitle>
            <DialogDescription>Preencha os dados para criar uma solicitação</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Beneficiário *</Label>
              <div className="flex gap-2">
                <Select
                  value={formData.beneficiario_id || 'none'}
                  onValueChange={(v) =>
                    setFormData({ ...formData, beneficiario_id: v === 'none' ? '' : v })
                  }
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecione ou crie um novo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="novo" className="font-bold text-blue-600">
                      + Novo Beneficiário
                    </SelectItem>
                    {beneficiarios.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.nome_completo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formData.beneficiario_id === 'novo' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setNovoBeneficiario((prev) => ({
                        ...prev,
                        nome_completo: user?.full_name || '',
                        cpf: profile?.cpf || '',
                      }));
                    }}
                  >
                    Sou eu mesmo
                  </Button>
                )}
              </div>
            </div>

            {formData.beneficiario_id === 'novo' && (
              <div className="bg-slate-50 p-4 rounded-md border border-slate-200 space-y-3 mb-4">
                <h4 className="text-sm font-semibold text-slate-800">Dados do Novo Beneficiário</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Nome Completo *</Label>
                    <Input
                      value={novoBeneficiario.nome_completo}
                      onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, nome_completo: e.target.value })}
                      className="bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">CPF *</Label>
                    <Input
                      value={novoBeneficiario.cpf}
                      onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, cpf: formatCPF(e.target.value) })}
                      maxLength={14}
                      placeholder="000.000.000-00"
                      className="bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Data de Nascimento *</Label>
                    <Input
                      type="date"
                      value={novoBeneficiario.data_nascimento}
                      onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, data_nascimento: e.target.value })}
                      className="bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs">Altura (cm) *</Label>
                      <Input
                        type="number"
                        value={novoBeneficiario.altura_cm}
                        onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, altura_cm: e.target.value })}
                        className="bg-white"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Peso (kg) *</Label>
                      <Input
                        type="number"
                        value={novoBeneficiario.peso_kg}
                        onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, peso_kg: e.target.value })}
                        className="bg-white"
                        required
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Calçado</Label>
                      <Input
                        type="number"
                        value={novoBeneficiario.tamanho_calcado}
                        onChange={(e) => setNovoBeneficiario({ ...novoBeneficiario, tamanho_calcado: e.target.value })}
                        className="bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div>
              <Label>Tipo de Equipamento *</Label>
              <Select
                value={formData.tipo_equipamento_id || 'none'}
                onValueChange={(v) => {
                  setFormData({
                    ...formData,
                    tipo_equipamento_id: v === 'none' ? '' : v,
                  });
                  setCaracteristicasRespostas({});
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {tipos.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Características Dinâmicas do Equipamento */}
            {formData.tipo_equipamento_id && (
              <div className="space-y-3">
                {caracteristicasQuery.isLoading ? (
                  <div className="p-4 flex items-center justify-center gap-2 text-slate-500 text-xs bg-slate-50 rounded-xl border border-slate-200">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Carregando especificações do equipamento...</span>
                  </div>
                ) : caracteristicas.length > 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      <div>
                        <Label className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Especificações do Equipamento
                        </Label>
                        <p className="text-[11px] text-slate-500">
                          Responda às características abaixo para personalizarmos o equipamento ideal para você.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      {caracteristicas.map((caract) => {
                        const rawValores = (caract.valores_caracteristica || []).map((v) => v.valor);
                        const valores = rawValores.includes('Não sei') ? rawValores : [...rawValores, 'Não sei'];
                        const currentVal = caracteristicasRespostas[caract.nome] || '';

                        return (
                          <div key={caract.id} className="space-y-1.5 bg-white p-3 rounded-lg border border-slate-200/80 shadow-2xs">
                            <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
                              <span>{caract.nome} <span className="text-[10px] font-normal text-slate-400">(opcional)</span></span>
                              {currentVal && (
                                <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                                  {currentVal}
                                </span>
                              )}
                            </Label>
                            {valores.length <= 4 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {valores.map((val) => (
                                  <Button
                                    key={val}
                                    type="button"
                                    size="sm"
                                    variant={currentVal === val ? 'default' : 'outline'}
                                    onClick={() =>
                                      setCaracteristicasRespostas((prev) => ({
                                        ...prev,
                                        [caract.nome]: val,
                                      }))
                                    }
                                    className={`h-8 text-xs font-semibold rounded-lg transition-all ${
                                      currentVal === val
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'bg-white hover:bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {val}
                                  </Button>
                                ))}
                              </div>
                            ) : (
                              <Select
                                value={currentVal || 'none'}
                                onValueChange={(v) =>
                                  setCaracteristicasRespostas((prev) => ({
                                    ...prev,
                                    [caract.nome]: v === 'none' ? '' : v,
                                  }))
                                }
                              >
                                <SelectTrigger className="bg-white h-9 text-xs">
                                  <SelectValue placeholder={`Selecione ${caract.nome.toLowerCase()}...`} />
                                </SelectTrigger>
                                <SelectContent>
                                  {valores.map((val) => (
                                    <SelectItem key={val} value={val} className="text-xs">
                                      {val}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Motivo da solicitação</Label>
                <Textarea
                  value={formData.motivo_solicitacao}
                  onChange={(e) => setFormData({ ...formData, motivo_solicitacao: e.target.value })}
                  placeholder="Descreva o motivo..."
                  className="resize-none"
                />
              </div>
              <div>
                <Label>Como conheceu o projeto?</Label>
                <Select
                  value={formData.como_conheceu}
                  onValueChange={(v) => setFormData({ ...formData, como_conheceu: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma opção" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Instagram">Instagram</SelectItem>
                    <SelectItem value="Facebook">Facebook</SelectItem>
                    <SelectItem value="Google">Google / Pesquisa</SelectItem>
                    <SelectItem value="Indicação">Indicação de amigo/familiar</SelectItem>
                    <SelectItem value="Posto de Saúde">Posto de Saúde / Hospital</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div>
              <Label>Tempo previsto de empréstimo *</Label>
              <Select
                value={formData.tempo_estimado_meses}
                onValueChange={(v) => setFormData({ ...formData, tempo_estimado_meses: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o prazo previsto" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">1 semana</SelectItem>
                  <SelectItem value="15">2 semanas</SelectItem>
                  <SelectItem value="30">1 mês</SelectItem>
                  <SelectItem value="60">2 meses</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* INÍCIO DO FLUXO DE ENDEREÇO E NÚCLEO */}
            <div className="border-t pt-4 mt-6">
              <h4 className="font-semibold text-lg mb-2">Endereço e Seleção de Núcleo</h4>
              <p className="text-sm text-slate-500 mb-4">Digite aqui seu endereço para encontrarmos o núcleo mais próximo.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>CEP</Label>
                  <div className="relative">
                    <Input
                      type="text"
                      value={cepInput}
                      onChange={e => setCepInput(formatCEP(e.target.value))}
                      onBlur={handleCepBlur}
                      placeholder="00000-000"
                      maxLength={9}
                    />
                    {cepLoading && <Loader2 className="w-4 h-4 absolute right-3 top-3 animate-spin text-slate-400" />}
                  </div>
                  {cepError && <span className="text-red-500 text-xs mt-1 block">{cepError}</span>}
                </div>

                <div>
                  <Label>Rua</Label>
                  <Input readOnly value={cepData?.logradouro || ''} className="bg-slate-50 text-slate-500" />
                </div>

                <div>
                  <Label>Bairro</Label>
                  <Input readOnly value={cepData?.bairro || ''} className="bg-slate-50 text-slate-500" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Cidade</Label>
                    <Input readOnly value={cepData?.localidade || ''} className="bg-slate-50 text-slate-500" />
                  </div>
                  <div>
                    <Label>UF</Label>
                    <Input readOnly value={cepData?.uf || ''} className="bg-slate-50 text-slate-500" />
                  </div>
                </div>
              </div>

              {geoError && <div className="text-red-500 text-sm mt-2">{geoError}</div>}

              {cepData && (
                <div className="mt-6">
                  <h5 className="font-medium text-slate-800 mb-3">Núcleo de Atendimento</h5>

                  {geoLoading && <p className="text-sm text-slate-500 flex items-center gap-2 mb-3"><Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Localizando endereço no mapa...</p>}

                  {!fallbackMode && coordinates && import.meta.env.VITE_MAPBOX_ACCESS_TOKEN ? (
                    <MapSelector
                      userLocation={coordinates}
                      nucleos={nucleosProximos}
                      selectedNucleoId={selectedNucleoId}
                      onSelectNucleo={(n) => setSelectedNucleoId(n.id)}
                      loading={loadingNucleos}
                    />
                  ) : (fallbackMode || !coordinates || !import.meta.env.VITE_MAPBOX_ACCESS_TOKEN) && !geoLoading ? (
                    <div className="space-y-4">
                      <div className="p-3 bg-amber-50 text-amber-800 rounded border border-amber-200 text-sm flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Mapa indisponível. Selecione o núcleo de atendimento na lista abaixo.</span>
                      </div>
                      <Select value={selectedNucleoId} onValueChange={setSelectedNucleoId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione um núcleo de atendimento" />
                        </SelectTrigger>
                        <SelectContent>
                          {(nucleosAdminQuery.data || []).map((n: any) => (
                            <SelectItem key={n.id} value={n.id}>
                              {n.nome} ({n.cidade || ''}/{n.estado || ''} - {n.endereco || n.bairro || 'Sem endereço'})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {selectedNucleoId && (
                        <div className="p-3 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded text-sm mt-2 font-medium">
                          Núcleo selecionado com sucesso.
                        </div>
                      )}
                    </div>
                  ) : null}

                  {!selectedNucleoId && !geoLoading && (
                    <p className="text-sm text-red-500 mt-2 font-medium">
                      * A seleção de um núcleo é obrigatória.
                    </p>
                  )}
                </div>
              )}
            </div>
            {/* FIM DO FLUXO DE ENDEREÇO E NÚCLEO */}

            <div className="border-t pt-4 mt-6">
              <label className="flex items-center gap-2 p-4 bg-blue-50 border border-blue-100 rounded-lg cursor-pointer hover:bg-blue-100/50 transition-colors">
                <input
                  type="checkbox"
                  className="w-5 h-5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                  checked={formData.aceitou_termos}
                  onChange={(e) => setFormData({ ...formData, aceitou_termos: e.target.checked })}
                />
                <span className="text-sm font-medium text-blue-900">
                  Declaro que li e concordo com os{' '}
                  <a
                    href={(configSistema?.valor as any)?.links_termos?.termo_emprestimo_url || '/docs/termo_emprestimo.pdf'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-bold text-blue-700 hover:text-blue-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Termos de Empréstimo
                  </a>{' '}
                  do Clube da Bengala. *
                </span>
              </label>
            </div>

          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={handleCreate}
              disabled={
                createMutation.isPending ||
                createBeneficiario.isPending ||
                !formData.tipo_equipamento_id ||
                !formData.beneficiario_id ||
                (formData.beneficiario_id === 'novo' && (
                  !novoBeneficiario.nome_completo ||
                  !novoBeneficiario.cpf ||
                  !novoBeneficiario.data_nascimento ||
                  !novoBeneficiario.altura_cm ||
                  !novoBeneficiario.peso_kg
                )) ||
                !selectedNucleoId
              }
            >
              {(createMutation.isPending || createBeneficiario.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Criar Solicitação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalhes */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-2xl">
          {selected && (() => {
            const selectedRefusalInfo = getSolicitacaoRefusalInfo(selected, rejectionMap, selectedLogs);
            const isSelectedRecusada = Boolean(selectedRefusalInfo);

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    Solicitação #{selected.protocolo || selected.id.slice(0, 8)}
                    <StatusBadge status={selected.status} isRecusada={isSelectedRecusada} />
                  </DialogTitle>
                </DialogHeader>
                {isSelectedRecusada ? (
                  <Tabs defaultValue="dados" className="mt-4">
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="dados">Dados</TabsTrigger>
                      <TabsTrigger value="motivo_recusa">Motivo de recusa</TabsTrigger>
                    </TabsList>
                    <TabsContent value="dados" className="space-y-4 mt-4">
                      <DadosSolicitacaoTab solicitacao={selected} rejectionMap={rejectionMap} />
                    </TabsContent>
                    <TabsContent value="motivo_recusa" className="mt-4">
                      <div className="space-y-4">
                        <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3">
                          <div className="flex items-center gap-2">
                            <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                            <h4 className="font-bold text-red-800 text-base">Motivo da Recusa</h4>
                          </div>
                          <p className="text-slate-800 text-sm leading-relaxed font-medium bg-white p-3.5 rounded-lg border border-red-100 shadow-2xs whitespace-pre-wrap">
                            {selectedRefusalInfo?.motivo || 'Motivo não informado'}
                          </p>
                          {selectedRefusalInfo?.usuarioNome && (
                            <div className="text-xs text-slate-600 flex flex-wrap justify-between items-center pt-2 border-t border-red-200/60 font-medium">
                              <span>Recusado por: <strong className="text-slate-900">{selectedRefusalInfo.usuarioNome}</strong></span>
                              {selectedRefusalInfo.dataRecusa && (
                                <span>Data: {moment(selectedRefusalInfo.dataRecusa).format('DD/MM/YYYY [às] HH:mm')}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </TabsContent>
                  </Tabs>
                ) : (
                  <Tabs defaultValue="dados" className="mt-4">
                    <TabsList className="grid w-full grid-cols-5">
                      <TabsTrigger value="dados">Dados</TabsTrigger>
                      <TabsTrigger value="documentos">Documentos</TabsTrigger>
                      <TabsTrigger value="imagens">Retirada</TabsTrigger>
                      <TabsTrigger value="devolucao">Devolução</TabsTrigger>
                      <TabsTrigger value="recibo">Recibo</TabsTrigger>
                    </TabsList>
                    <TabsContent value="dados" className="space-y-4 mt-4">
                      <DadosSolicitacaoTab solicitacao={selected} rejectionMap={rejectionMap} />
                    </TabsContent>
                    <TabsContent value="documentos" className="mt-4">
                      {selected.solicitante ? (
                        <DocumentosUsuarioTab
                          solicitanteId={selected.solicitante.id}
                          solicitacaoId={selected.id}
                          isBackOffice={isBackOffice}
                          documentoIdentidadeUrl={selected.solicitante.documento_identidade_url}
                          comprovanteResidenciaUrl={selected.solicitante.comprovante_residencia_url}
                          documentosAprovados={selected.solicitante.documentos_aprovados}
                          motivoRejeicaoDocumentos={selected.solicitante.motivo_rejeicao_documentos}
                          onUpdateStatus={() => {
                            // Invalidate solicitacoes to get updated applicant info
                            solicitacoesQuery.refetch();
                          }}
                        />
                      ) : (
                        <div className="p-4 text-center text-slate-500">Solicitante não encontrado para esta solicitação.</div>
                      )}
                    </TabsContent>
                    <TabsContent value="imagens" className="mt-4">
                      <ImagensRetiradaTab solicitacaoId={selected.id} isBackOffice={isBackOffice} solicitacao={selected} />
                    </TabsContent>
                    <TabsContent value="devolucao" className="mt-4">
                      <ImagensDevolucaoTab solicitacaoId={selected.id} isBackOffice={isBackOffice} solicitacao={selected} />
                    </TabsContent>
                    <TabsContent value="recibo" className="mt-4">
                      <RecibosTab solicitacaoId={selected.id} />
                    </TabsContent>
                  </Tabs>
                )}
              </>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailModalOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Triagem - Aprovação/Recusa */}
      <Dialog
        open={triageModalOpen}
        onOpenChange={(open: boolean) => {
          setTriageModalOpen(open);
          if (!open) {
            setTriageDecision(null);
            setTriageMotivo('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Aprovação de Solicitação</DialogTitle>
            <DialogDescription>#{selected?.protocolo || selected?.id?.slice(0, 8)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {triageDecision === 'recusado' ? (
              <div>
                <Label className="text-red-700 flex items-center gap-2 mb-2">
                  <XCircle className="w-4 h-4" />
                  Motivo da Recusa *
                </Label>
                <Textarea
                  placeholder="Informe o motivo da recusa (será enviado ao solicitante)..."
                  value={triageMotivo}
                  onChange={(e) => setTriageMotivo(e.target.value)}
                  className="min-h-24"
                />
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-700 text-center">
                <p>Analise os dados da solicitação.</p>
                <p className="mt-2 text-xs text-slate-500">Se o usuário já possuir documentos aprovados, a solicitação irá direto para <b>Aguardando Retirada</b>. Caso contrário, irá para <b>Aguardando Documentação</b>.</p>
              </div>
            )}
          </div>
          <DialogFooter className="flex sm:justify-between w-full">
            <div className="flex-1">
              {triageDecision !== 'recusado' && (
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setTriageDecision('recusado')}
                >
                  Rejeitar
                </Button>
              )}
            </div>
            
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => {
                setTriageModalOpen(false);
                setTriageDecision(null);
                setTriageMotivo('');
              }}>
                Cancelar
              </Button>
              {triageDecision === 'recusado' ? (
                <Button
                  onClick={() => {
                    if (!selected) return;
                    if (!triageMotivo.trim()) {
                      toast({ variant: 'destructive', title: 'Informe o motivo da recusa' });
                      return;
                    }
                    updateStatus(selected, 'encerrada', triageMotivo);
                  }}
                  variant="destructive"
                  disabled={updateMutation.isPending || !triageMotivo.trim()}
                >
                  {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Confirmar Rejeição
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    if (!selected) return;
                    const proximoStatus = selected.solicitante?.documentos_aprovados 
                      ? 'aguardando_retirada' 
                      : 'aguardando_documentacao';
                    updateStatus(selected, proximoStatus);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Aprovar
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upload de Imagens da Retirada */}
      <Dialog
        open={uploadImagesModalOpen}
        onOpenChange={(open: boolean) => {
          setUploadImagesModalOpen(open);
          if (!open) {
            setSelectedFiles([]);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Anexar Imagens do Equipamento</DialogTitle>
            <DialogDescription>
              #{selected?.protocolo || selected?.id?.slice(0, 8)} - Você pode anexar 0 ou mais imagens
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-slate-400 transition-colors cursor-pointer"
              onClick={() => document.getElementById('file-input')?.click()}
            >
              <Upload className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">Clique para selecionar imagens</p>
              <p className="text-xs text-slate-500 mt-1">ou arraste imagens aqui</p>
              <input
                id="file-input"
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.currentTarget.files || []);
                  setSelectedFiles(prev => [...prev, ...files]);
                }}
              />
            </div>

            {selectedFiles.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">{selectedFiles.length} imagem(ns) selecionada(s)</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {selectedFiles.map((file, idx) => (
                    <div key={idx} className="relative group">
                      <ImagePreview
                        file={file}
                        alt={`preview-${idx}`}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <button
                        onClick={() => setSelectedFiles(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <p className="text-xs text-slate-500 mt-1 truncate">{file.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-700">
                <AlertCircle className="w-4 h-4 inline mr-2" />
                As imagens serão visíveis para o solicitante assim que forem anexadas.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setUploadImagesModalOpen(false);
                setSelectedFiles([]);
              }}
            >
              Pular (Fazer depois)
            </Button>
            <Button
              onClick={async () => {
                if (!selected || selectedFiles.length === 0) return;
                setUploadingImages(true);
                let successCount = 0;

                try {
                  for (const file of selectedFiles) {
                    await new Promise((resolve, reject) => {
                      uploadImagemMutation.mutate(
                        { solicitacaoId: selected.id, file },
                        {
                          onSuccess: () => { successCount++; resolve(null); },
                          onError: reject
                        }
                      );
                    });
                  }

                  if (successCount === selectedFiles.length) {
                    toast({ title: `${successCount} imagem(ns) anexada(s) com sucesso!` });
                    setUploadImagesModalOpen(false);
                    setSelectedFiles([]);
                  }
                } catch (err: any) {
                  toast({
                    variant: 'destructive',
                    title: 'Erro ao anexar imagens',
                    description: err.message
                  });
                } finally {
                  setUploadingImages(false);
                }
              }}
              disabled={uploadingImages || selectedFiles.length === 0}
            >
              {uploadingImages && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Anexar {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reserva */}
      <Dialog open={reserveModalOpen} onOpenChange={setReserveModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Reservar Equipamento</DialogTitle>
            <DialogDescription>Selecione um equipamento disponível</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {(() => {
                const disp = equipamentos.filter(
                  (e) =>
                    e.status === 'disponivel' &&
                    e.tipo_id === selected?.tipo_equipamento_id
                );
                if (disp.length === 0) {
                  return (
                    <div className="text-center py-8 text-slate-500">
                      <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                      <p>Nenhum equipamento disponível deste tipo</p>
                    </div>
                  );
                }
                return disp.map((eq) => (
                  <div
                    key={eq.id}
                    className={`flex items-center justify-between p-3 border rounded-lg hover:bg-slate-50 cursor-pointer ${reservarMutation.isPending ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    onClick={() => handleReserve(eq.id)}
                  >
                    <div className="flex items-center gap-3">
                      <Package className="w-8 h-8 text-blue-600" />
                      <div>
                        <p className="font-medium">{eq.codigo_patrimonio}</p>
                        <p className="text-sm text-slate-500">{eq.tipo?.nome || '—'}</p>
                      </div>
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-700">Disponível</Badge>
                  </div>
                ));
              })()}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReserveModalOpen(false)}>Cancelar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrar Prazo de Retirada */}
      <Dialog open={prazoModalOpen} onOpenChange={setPrazoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Definir Prazo de Retirada</DialogTitle>
            <DialogDescription>Defina a data limite para o solicitante retirar o equipamento</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Data Limite *</Label>
              <DatePicker
                value={prazoData}
                onChange={setPrazoData}
                placeholder="Selecione a data limite"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrazoModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => {
                if (!selected || !prazoData) return;
                registrarPrazoMutation.mutate(
                  { solicitacaoId: selected.id, prazoRetirada: new Date(prazoData) },
                  {
                    onSuccess: () => {
                      toast({ title: 'Prazo definido com sucesso' });
                      setPrazoModalOpen(false);
                      setPrazoData('');
                    },
                    onError: (err: any) =>
                      toast({ variant: 'destructive', title: 'Erro', description: err.message }),
                  }
                );
              }}
              disabled={registrarPrazoMutation.isPending || !prazoData}
            >
              {registrarPrazoMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Definir Prazo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={retiradaModalOpen} onOpenChange={setRetiradaModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900">
              <Package className="w-5 h-5 text-blue-600" /> Registrar Retirada e Vistoria do Equipamento
            </DialogTitle>
            <DialogDescription>
              Preencha os dados do responsável pela entrega, da pessoa que está retirando e anexe as fotos da vistoria.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* Seção 1: Equipamento & Prazos */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">1. Equipamento & Prazos</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(!selected?.equipamento_reservado_id) ? (
                  <div>
                    <Label className="text-xs">Selecionar Equipamento *</Label>
                    <Select
                      value={retiradaEquipamentoId}
                      onValueChange={(val) => {
                        setRetiradaEquipamentoId(val);
                        const eq = equipamentos.find(e => e.id === val);
                        setRetiradaValorNominal('');
                        setRetiradaAtributos(eq?.atributos_especificos ? (eq.atributos_especificos as Record<string, any>) : {});
                      }}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Selecione um equipamento" />
                      </SelectTrigger>
                      <SelectContent>
                        {equipamentos
                          .filter((e) => e.status === 'disponivel' && e.tipo_id === selected?.tipo_equipamento_id)
                          .map((eq) => (
                            <SelectItem key={eq.id} value={eq.id}>
                              {eq.codigo_patrimonio} ({eq.estado_conservacao || 'Bom'})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div>
                    <Label className="text-xs">Equipamento Reservado</Label>
                    <Input
                      disabled
                      className="mt-1 bg-white font-medium"
                      value={
                        equipamentos.find((e) => e.id === selected.equipamento_reservado_id)
                          ?.codigo_patrimonio || 'Equipamento Reservado'
                      }
                    />
                  </div>
                )}

                <div>
                  <Label className="text-xs">Data da Retirada *</Label>
                  <Input
                    type="date"
                    value={retiradaDataRealizada}
                    onChange={(e) => setRetiradaDataRealizada(e.target.value)}
                    className="mt-1 bg-white font-medium text-slate-800"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs">Data Prevista de Devolução *</Label>
                <div className="mt-1">
                  <DatePicker
                    value={retiradaEquipamento}
                    onChange={setRetiradaEquipamento}
                    placeholder="Selecione a data prevista de devolução"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 mt-4 pt-4">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">Valor Nominal e Características Base</h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Valor Nominal (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      className="mt-1 bg-white"
                      placeholder="Ex: 150.00"
                      value={retiradaValorNominal}
                      onChange={(e) => setRetiradaValorNominal(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Seção 2: Responsável pelo Atendimento */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">2. Responsável pelo Atendimento</h4>
              <div>
                <Label className="text-xs">Nome do Responsável / Atendente (Entrega) *</Label>
                <Input
                  className="mt-1 bg-white"
                  placeholder="Nome do atendente ou gestor que realizou a entrega"
                  value={retiradaResponsavel}
                  onChange={(e) => setRetiradaResponsavel(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Seção 3: Dados da Pessoa que Retira */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">3. Dados de Quem Está Retirando</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Nome da Pessoa que Retira *</Label>
                  <Input
                    className="mt-1 bg-white"
                    placeholder="Nome completo do portador"
                    value={retiradaNomeRetirador}
                    onChange={(e) => setRetiradaNomeRetirador(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs">CPF de Quem Retira</Label>
                  <Input
                    className="mt-1 bg-white"
                    placeholder="000.000.000-00"
                    value={retiradaCpfRetirador}
                    onChange={(e) => setRetiradaCpfRetirador(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs">Vínculo / Parentesco com o Beneficiário</Label>
                <Select value={retiradaParentesco} onValueChange={setRetiradaParentesco}>
                  <SelectTrigger className="mt-1 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Próprio Solicitante">Próprio Solicitante</SelectItem>
                    <SelectItem value="Próprio Beneficiário">Próprio Beneficiário</SelectItem>
                    <SelectItem value="Familiar / Parente (Filho, Cônjuge, etc.)">Familiar / Parente</SelectItem>
                    <SelectItem value="Representante Legal / Procurador">Representante Legal</SelectItem>
                    <SelectItem value="Cuidador / Acompanhante">Cuidador / Acompanhante</SelectItem>
                    <SelectItem value="Vizinho / Amigo Autorizado">Vizinho / Amigo Autorizado</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Seção 4: Fotos da Vistoria de Retirada */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">4. Vistoria Fotográfica da Entrega</h4>
                <span className="text-[11px] text-slate-500">{retiradaFiles.length}/5 fotos</span>
              </div>
              <div
                className="border-2 border-dashed border-slate-300 rounded-lg p-5 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/50 transition-colors bg-white"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add('border-blue-400', 'bg-blue-50');
                }}
                onDragLeave={(e) => {
                  e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                  const droppedFiles = Array.from(e.dataTransfer.files);

                  const validImageFiles = droppedFiles.filter(file => file.type.startsWith('image/'));
                  const invalidFiles = droppedFiles.filter(file => !file.type.startsWith('image/'));

                  if (invalidFiles.length > 0) {
                    toast({
                      variant: "destructive",
                      title: "Arquivo inválido",
                      description: "Apenas imagens (JPG, PNG) podem ser anexadas na vistoria.",
                    });
                  }

                  if (validImageFiles.length > 0) {
                    if (validImageFiles.length + retiradaFiles.length <= 5) {
                      setRetiradaFiles([...retiradaFiles, ...validImageFiles]);
                    } else {
                      toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                    }
                  }
                }}
                onClick={() => document.getElementById('retirada-file-input')?.click()}
              >
                <Upload className="w-7 h-7 mx-auto mb-1.5 text-slate-400" />
                <p className="text-xs font-semibold text-slate-700">Clique ou arraste fotos do equipamento aqui</p>
                <p className="text-[10px] text-slate-500">Fotos do estado atual no momento da entrega (armazenadas com segurança)</p>
              </div>
              <input
                id="retirada-file-input"
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length + retiradaFiles.length <= 5) {
                    setRetiradaFiles([...retiradaFiles, ...files]);
                  } else {
                    toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                  }
                }}
              />

              {retiradaFiles.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
                  {retiradaFiles.map((file, idx) => (
                    <div key={idx} className="relative group rounded-md overflow-hidden border border-slate-200">
                      <ImagePreview
                        file={file}
                        alt={`preview-${idx}`}
                        className="w-full h-16 object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRetiradaFiles((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 opacity-80 hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Seção 5: Observações */}
            <div>
              <Label className="text-xs">Observações da Vistoria / Entrega</Label>
              <Textarea
                placeholder="Observações adicionais sobre o estado do equipamento, acessórios entregues, etc."
                value={retiradaObservacoes}
                onChange={(e) => setRetiradaObservacoes(e.target.value)}
                className="mt-1 text-xs"
                rows={2}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 sm:flex sm:items-center sm:justify-between w-full">
            <div className="flex justify-start">
              <a
                href="/docs/termo_emprestimo.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-blue-600 hover:underline flex items-center gap-1"
                aria-label="Abrir Termo de Empréstimo em nova guia"
              >
                <FileText className="w-4 h-4" /> Visualizar Termo de Empréstimo
              </a>
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => setRetiradaModalOpen(false)}
                disabled={uploadingRetirada || registrarRetiradaMutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                onClick={async () => {
                  if (!selected || !retiradaEquipamento) return;
                  const eqId = selected.equipamento_reservado_id || retiradaEquipamentoId;
                  if (!eqId) {
                    toast({
                      variant: 'destructive',
                      title: 'Erro',
                      description: 'Por favor, selecione um equipamento para retirada.',
                    });
                    return;
                  }

                  if (!retiradaFiles || retiradaFiles.length === 0) {
                    toast({
                      variant: 'destructive',
                      title: 'Vistoria Obrigatória',
                      description: 'Você precisa anexar pelo menos 1 foto do estado do equipamento antes de confirmar a retirada.',
                    });
                    return;
                  }

                  setUploadingRetirada(true);
                  const uploadedUrls: string[] = [];

                  try {
                    // 1. Upload de cada foto para o Supabase Storage via useUploadImagemRetirada
                    for (const file of retiradaFiles) {
                      await new Promise((resolve, reject) => {
                        uploadImagemMutation.mutate(
                          {
                            solicitacaoId: selected.id,
                            file,
                            descricao: `Vistoria de Retirada - ${file.name}`,
                          },
                          {
                            onSuccess: (resData: any) => {
                              if (resData?.url_imagem) {
                                uploadedUrls.push(resData.url_imagem);
                              }
                              resolve(null);
                            },
                            onError: reject,
                          }
                        );
                      });
                    }

                    // 2. Registrar a Retirada persistindo dados completos
                    const dataRetiradaFinal = retiradaDataRealizada
                      ? new Date(`${retiradaDataRealizada}T12:00:00`)
                      : new Date();

                    registrarRetiradaMutation.mutate(
                      {
                        solicitacaoId: selected.id,
                        equipamentoId: eqId,
                        dataRetirada: dataRetiradaFinal.toISOString(),
                        dataPrevistaDevolucao: new Date(retiradaEquipamento),
                        nomeResponsavel: retiradaResponsavel.trim(),
                        nomeRetirador: retiradaNomeRetirador.trim(),
                        cpfRetirador: retiradaCpfRetirador.trim(),
                        parentescoRetirador: retiradaParentesco,
                        observacoes: retiradaObservacoes.trim(),
                        imagensUrls: uploadedUrls,
                        valorNominal: retiradaValorNominal ? parseFloat(retiradaValorNominal) : undefined,
                        atributosAtualizados: Object.keys(retiradaAtributos).length > 0 ? retiradaAtributos : undefined,
                      },
                      {
                        onSuccess: () => {
                          toast({
                            title: 'Retirada registrada com sucesso!',
                            description: 'O empréstimo foi iniciado e o termo PDF gerado.',
                          });

                          // 3. Gerar e baixar automaticamente o Termo de Retirada em PDF
                          try {
                            const eqObj = equipamentos.find((e) => e.id === eqId);
                            downloadTermoRetiradaPdf({
                              solicitacao_id: selected.id,
                              protocolo: selected.protocolo,
                              nome_solicitante: selected.solicitante?.nome_completo || 'Solicitante',
                              cpf_solicitante: selected.solicitante?.cpf ?? undefined,
                              nome_beneficiario: selected.beneficiario?.nome_completo,
                              cpf_beneficiario: selected.beneficiario?.cpf ?? undefined,
                              descricao_equipamento: selected.tipo?.nome || 'Equipamento',
                              codigo_patrimonio: eqObj?.codigo_patrimonio,
                              data_retirada: dataRetiradaFinal,
                              data_prevista_devolucao: new Date(retiradaEquipamento),
                              nome_responsavel: retiradaResponsavel.trim() || user?.full_name || 'Clube da Bengala',
                              nome_retirador: retiradaNomeRetirador.trim() || selected.solicitante?.nome_completo || 'Solicitante',
                              cpf_retirador: retiradaCpfRetirador.trim() || selected.solicitante?.cpf || undefined,
                              parentesco_retirador: retiradaParentesco,
                              observacoes: retiradaObservacoes.trim(),
                              imagens_retirada_urls: uploadedUrls,
                            });
                          } catch (pdfErr) {
                            console.warn('[PDF] Erro ao baixar termo de retirada:', pdfErr);
                          }

                          setRetiradaModalOpen(false);
                          setRetiradaData('');
                          setRetiradaEquipamento('');
                          setRetiradaEquipamentoId('');
                          setRetiradaResponsavel('');
                          setRetiradaNomeRetirador('');
                          setRetiradaCpfRetirador('');
                          setRetiradaFiles([]);
                          setRetiradaObservacoes('');
                          setUploadingRetirada(false);
                        },
                        onError: (err: any) => {
                          setUploadingRetirada(false);
                          toast({ variant: 'destructive', title: 'Erro', description: err.message });
                        },
                      }
                    );
                  } catch (uploadErr: any) {
                    setUploadingRetirada(false);
                    toast({
                      variant: 'destructive',
                      title: 'Erro no Upload das Fotos',
                      description: uploadErr.message || 'Falha ao enviar fotos da vistoria.',
                    });
                  }
                }}
                disabled={
                  uploadingRetirada ||
                  registrarRetiradaMutation.isPending ||
                  !retiradaEquipamento ||
                  !retiradaNomeRetirador ||
                  (!selected?.equipamento_reservado_id && !retiradaEquipamentoId)
                }
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {(uploadingRetirada || registrarRetiradaMutation.isPending) && (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                )}
                {uploadingRetirada ? 'Enviando Fotos...' : 'Confirmar Retirada & Gerar Termo'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Solicitar Renovação (Solicitante) */}
      <Dialog open={renovacaoModalOpen} onOpenChange={setRenovacaoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Solicitar Renovação de Empréstimo</DialogTitle>
            <DialogDescription>Para solicitar a renovação, envie fotos atuais do equipamento.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Justificativa para Renovação *</Label>
              <Textarea
                placeholder="Por que você precisa renovar o empréstimo?"
                value={renovacaoJustificativa}
                onChange={(e) => setRenovacaoJustificativa(e.target.value)}
                rows={3}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Fotos do Estado Atual (1 a 5 imagens) *</Label>
              <div
                className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors mt-1"
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedFiles = Array.from(e.dataTransfer.files);
                  const validImageFiles = droppedFiles.filter(file => file.type.startsWith('image/'));
                  if (validImageFiles.length > 0) {
                    if (validImageFiles.length + renovacaoFiles.length <= 5) {
                      setRenovacaoFiles([...renovacaoFiles, ...validImageFiles]);
                    } else {
                      toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                    }
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onClick={() => document.getElementById('renovacao-file-input')?.click()}
              >
                <Upload className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">Clique ou arraste imagens aqui</p>
              </div>
              <input
                id="renovacao-file-input"
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length + renovacaoFiles.length <= 5) {
                    setRenovacaoFiles([...renovacaoFiles, ...files]);
                  } else {
                    toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                  }
                }}
              />
            </div>
            {renovacaoFiles.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {renovacaoFiles.map((file, idx) => (
                  <div key={idx} className="relative group">
                    <ImagePreview file={file} alt="preview" className="w-full h-20 object-cover rounded" />
                    <button
                      onClick={() => setRenovacaoFiles(prev => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-80 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenovacaoModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={async () => {
                if (!selected || renovacaoFiles.length === 0 || !renovacaoJustificativa.trim()) return;
                setUploadingRenovacao(true);
                try {
                  const urls: string[] = [];
                  for (const file of renovacaoFiles) {
                    await new Promise((resolve, reject) => {
                      uploadImagemMutation.mutate(
                        { solicitacaoId: selected.id, file, descricao: 'Foto Renovação' },
                        {
                          onSuccess: (res: any) => { if (res?.url_imagem) urls.push(res.url_imagem); resolve(null); },
                          onError: reject
                        }
                      );
                    });
                  }
                  
                  const auditRes = await createAuditLog({
                    requestId: selected.id,
                    actionType: 'RENOVACAO_SOLICITADA',
                    details: {
                      justificativa: renovacaoJustificativa,
                      fotos: urls,
                    },
                  });
                  if (auditRes.error) {
                    throw new Error(auditRes.error.message);
                  }
                  
                  toast({ title: 'Renovação Solicitada', description: 'Seu pedido de renovação foi enviado e está em análise.' });
                  setRenovacaoModalOpen(false);
                  setRenovacaoFiles([]);
                  setRenovacaoJustificativa('');
                } catch (err: any) {
                  toast({ variant: 'destructive', title: 'Erro', description: err.message });
                } finally {
                  setUploadingRenovacao(false);
                }
              }}
              disabled={uploadingRenovacao || renovacaoFiles.length === 0 || !renovacaoJustificativa.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {uploadingRenovacao && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Enviar Solicitação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrar Devolução */}
      <Dialog open={devolucaoModalOpen} onOpenChange={setDevolucaoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Devolução do Equipamento</DialogTitle>
            <DialogDescription>Adicione fotos e indique o estado de conservação</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Estado de Conservação *</Label>
              <Select value={devolucaoEstado} onValueChange={setDevolucaoEstado}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excelente">Excelente</SelectItem>
                  <SelectItem value="bom">Bom</SelectItem>
                  <SelectItem value="razoavel">Razoável</SelectItem>
                  <SelectItem value="ruim">Ruim</SelectItem>
                  <SelectItem value="danificado">Danificado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Fotos (1-5 imagens)</Label>
              <div
                className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center cursor-pointer hover:border-slate-400 transition-colors"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add('border-blue-400', 'bg-blue-50');
                }}
                onDragLeave={(e) => {
                  e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                  const droppedFiles = Array.from(e.dataTransfer.files);

                  const validImageFiles = droppedFiles.filter(file => file.type.startsWith('image/'));
                  const invalidFiles = droppedFiles.filter(file => !file.type.startsWith('image/'));

                  if (invalidFiles.length > 0) {
                    toast({
                      variant: "destructive",
                      title: "Arquivo inválido",
                      description: "Apenas imagens (JPG, PNG) podem ser anexadas na vistoria.",
                    });
                  }

                  if (validImageFiles.length > 0) {
                    if (validImageFiles.length + devolucaoFiles.length <= 5) {
                      setDevolucaoFiles([...devolucaoFiles, ...validImageFiles]);
                    } else {
                      toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                    }
                  }
                }}
                onClick={() => document.getElementById('devolucao-file-input')?.click()}
              >
                <Upload className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">Clique ou arraste imagens aqui</p>
                <p className="text-xs text-slate-500">Até 5 imagens</p>
              </div>
              <input
                id="devolucao-file-input"
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length + devolucaoFiles.length <= 5) {
                    setDevolucaoFiles([...devolucaoFiles, ...files]);
                  } else {
                    toast({ variant: 'destructive', title: 'Máximo de 5 imagens permitidas' });
                  }
                }}
              />
            </div>

            {devolucaoFiles.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">{devolucaoFiles.length} imagem(ns) selecionada(s)</p>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {devolucaoFiles.map((file, idx) => (
                    <div key={idx} className="relative group">
                      <ImagePreview
                        file={file}
                        alt={`preview-${idx}`}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <button
                        onClick={() => setDevolucaoFiles(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDevolucaoModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={async () => {
                if (!selected) return;
                setUploadingDevolucao(true);
                let successCount = 0;

                try {
                  for (const file of devolucaoFiles) {
                    await new Promise((resolve, reject) => {
                      uploadImagemDevolucaoMutation.mutate(
                        {
                          solicitacaoId: selected.id,
                          file,
                          estadoConservacao: devolucaoEstado,
                        },
                        {
                          onSuccess: () => { successCount++; resolve(null); },
                          onError: reject,
                        }
                      );
                    });
                  }

                  registrarDevolucaoMutation.mutate(
                    {
                      solicitacaoId: selected.id,
                      equipamentoId: selected.equipamento_reservado_id || undefined,
                      novoEstadoConservacao: devolucaoEstado,
                    },
                    {
                      onSuccess: () => {
                        toast({ title: 'Devolução registrada com sucesso' });
                        setDevolucaoModalOpen(false);
                        setDevolucaoFiles([]);
                        setDevolucaoEstado('bom');
                      },
                      onError: (err: any) =>
                        toast({ variant: 'destructive', title: 'Erro', description: err.message }),
                    }
                  );
                } catch (err: any) {
                  toast({
                    variant: 'destructive',
                    title: 'Erro ao anexar imagens',
                    description: err.message,
                  });
                } finally {
                  setUploadingDevolucao(false);
                }
              }}
              disabled={uploadingDevolucao || !devolucaoEstado || devolucaoFiles.length === 0}
            >
              {uploadingDevolucao && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar Devolução
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrar Boleto de Ressarcimento */}
      <Dialog open={boletoModalOpen} onOpenChange={setBoletoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Boleto de Ressarcimento</DialogTitle>
            <DialogDescription>Preencha os dados do boleto para cobrança</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-1">
              <span className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-amber-600" /> Ressarcimento Manual (Decisão #8)
              </span>
              <p className="text-[11px] text-amber-800">
                Gere o boleto ou cobrança PIX fora da plataforma (75% para aquisição acordada no prazo ou 100% em caso de não devolução/dano) e registre abaixo o link, valor e vencimento para acompanhamento e baixa manual.
              </p>
            </div>

            <div>
              <Label>Link do Boleto *</Label>
              <Input
                type="url"
                value={boletoLink}
                onChange={(e) => setBoletoLink(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div>
              <Label>Valor do Boleto *</Label>
              <Input
                type="number"
                step="0.01"
                value={boletoValor}
                onChange={(e) => setBoletoValor(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div>
              <Label>Data de Vencimento *</Label>
              <DatePicker
                value={boloPrazo}
                onChange={setBoloPrazo}
                placeholder="Selecione a data de vencimento"
              />
            </div>
            <div>
              <Label>Texto de Notificação (Customizável)</Label>
              <Textarea
                value={boletoTexto}
                onChange={(e) => setBoletoTexto(e.target.value)}
                placeholder="Mensagem que será enviada ao solicitante..."
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBoletoModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => {
                if (!selected || !boletoLink || !boletoValor || !boloPrazo) return;
                registrarBoletoMutation.mutate(
                  {
                    solicitacaoId: selected.id,
                    linkBoleto: boletoLink,
                    valorBoleto: parseFloat(boletoValor),
                    prazoVencimento: new Date(boloPrazo),
                    textoNotificacao: boletoTexto,
                    solicitanteId: selected.solicitante_id,
                  },
                  {
                    onSuccess: () => {
                      toast({ title: 'Boleto registrado e notificação enviada ao solicitante' });
                      setBoletoModalOpen(false);
                      setBoletoLink('');
                      setBoletoValor('');
                      setBoloPrazo('');
                      setBoletoTexto('');
                    },
                    onError: (err: any) =>
                      toast({ variant: 'destructive', title: 'Erro', description: err.message }),
                  }
                );
              }}
              disabled={registrarBoletoMutation.isPending || !boletoLink || !boletoValor || !boloPrazo}
            >
              {registrarBoletoMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Registrar Boleto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrar Pagamento */}
      <Dialog open={pagamentoModalOpen} onOpenChange={setPagamentoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar Pagamento</DialogTitle>
            <DialogDescription>Registre o pagamento do boleto de ressarcimento</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 py-4">
              <div className="bg-slate-50 p-4 rounded-lg space-y-2">
                <div>
                  <p className="text-sm text-slate-500">Valor do Boleto</p>
                  <p className="font-bold text-lg">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(selected.valor_boleto_ressarcimento || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">Vencimento</p>
                  <p className="font-medium">
                    {selected.prazo_vencimento_boleto ? moment(selected.prazo_vencimento_boleto).format('DD/MM/YYYY') : '—'}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-600 bg-blue-50 p-3 rounded-lg border border-blue-200">
                Ao confirmar, será gerado um recibo de pagamento automaticamente.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPagamentoModalOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => {
                if (!selected || !selected.solicitante) return;
                registrarPagamentoMutation.mutate(
                  {
                    solicitacaoId: selected.id,
                    solicitanteId: selected.solicitante_id,
                    nomeCompleto: selected.solicitante.nome_completo,
                    cpf: selected.solicitante.cpf || '',
                    descricaoEquipamento: selected.tipo?.nome || 'Equipamento',
                    valorPago: selected.valor_boleto_ressarcimento || 0,
                    textoCustomizado: selected.texto_notificacao_boleto || '',
                  },
                  {
                    onSuccess: () => {
                      toast({ title: 'Pagamento registrado e recibo gerado com sucesso!' });
                      setPagamentoModalOpen(false);
                    },
                    onError: (err: any) =>
                      toast({ variant: 'destructive', title: 'Erro', description: err.message }),
                  }
                );
              }}
              disabled={registrarPagamentoMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {registrarPagamentoMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={transferModalOpen} onOpenChange={setTransferModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transferir Solicitação</DialogTitle>
            <DialogDescription>
              Transfira esta solicitação para outro núcleo. Informe o núcleo de destino e o motivo da transferência.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Núcleo de Destino</Label>
              <Select value={transferDestino} onValueChange={setTransferDestino}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o núcleo..." />
                </SelectTrigger>
                <SelectContent>
                  {nucleosAtivos
                    .filter((n) => n.id !== selected?.nucleo_id)
                    .map((nucleo) => (
                      <SelectItem key={nucleo.id} value={nucleo.id}>
                        {nucleo.nome}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Motivo da Transferência</Label>
              <Textarea
                placeholder="Informe o motivo da transferência..."
                value={transferMotivo}
                onChange={(e) => setTransferMotivo(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferModalOpen(false)}>Cancelar</Button>
            <Button
              disabled={!transferDestino || transferirMutation.isPending}
              onClick={() => {
                if (!selected || !transferDestino) return;
                transferirMutation.mutate(
                  {
                    solicitacaoId: selected.id,
                    novoNucleoId: transferDestino,
                    motivo: transferMotivo,
                  },
                  {
                    onSuccess: () => {
                      toast({ title: 'Solicitação transferida!' });
                      setTransferModalOpen(false);
                    },
                    onError: (err: any) => {
                      toast({ variant: 'destructive', title: 'Erro na transferência', description: err.message });
                    }
                  }
                );
              }}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {transferirMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Transferir solicitação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
