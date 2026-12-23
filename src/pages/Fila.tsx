import { useMemo, useState } from 'react';
import {
  Package, Clock, CheckCircle, Loader2, RefreshCw, Filter, ChevronRight, Star, AlertCircle, User, Calendar,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/AuthContext';
import { supabase } from '@/lib/supabase';
import { createAuditLog } from '@/lib/audit';
import {
  useSolicitacoesQuery,
  useTiposEquipamentoQuery,
  useEquipamentosQuery,
  useUpdateSolicitacao,
  FILA_STATUSES,
} from '@/hooks/useSolicitacoes';
import { getStatusSolicitacaoUi, isBackOfficeRole, parseCaracteristicasSolicitadas, type SolicitacaoComRelacoes } from '@/types/domain';
import type { TipoEquipamento } from '@/types/database.types';

function formatRelativePtBr(dateInput?: string | null): string {
  if (!dateInput) return 'data desconhecida';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return 'data desconhecida';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'agora mesmo';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} hora${diffHours > 1 ? 's' : ''}`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `há ${diffDays} dia${diffDays > 1 ? 's' : ''}`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `há ${diffMonths} ${diffMonths > 1 ? 'meses' : 'mês'}`;
  const diffYears = Math.floor(diffMonths / 12);
  return `há ${diffYears} ano${diffYears > 1 ? 's' : ''}`;
}

function pickName(sol: SolicitacaoComRelacoes) {
  return sol.solicitante?.nome_completo || sol.solicitante?.email || 'Solicitante';
}

export default function Fila() {
  const { toast } = useToast();
  const { role } = useAuth();
  const isBackOffice = isBackOfficeRole(role);

  const [tipoSelecionado, setTipoSelecionado] = useState('todos');
  const [ordenacao, setOrdenacao] = useState<'antigos' | 'recentes'>('antigos');
  const [filtroStatus, setFiltroStatus] = useState<string>('todos');
  const [liberarOpen, setLiberarOpen] = useState(false);
  const [selected, setSelected] = useState<SolicitacaoComRelacoes | null>(null);
  const [observacao, setObservacao] = useState('');
  const [equipamentoReservadoId, setEquipamentoReservadoId] = useState('');
  const [dataLimiteRetirada, setDataLimiteRetirada] = useState('');
  const [liberando, setLiberando] = useState(false);

  const solicitacoesQuery = useSolicitacoesQuery({ statuses: FILA_STATUSES });
  const tiposQuery = useTiposEquipamentoQuery();
  const equipamentosQuery = useEquipamentosQuery();
  const updateMutation = useUpdateSolicitacao();

  const tipos = tiposQuery.data ?? [];
  const equipamentos = equipamentosQuery.data ?? [];
  const solicitacoes = solicitacoesQuery.data ?? [];

  const filas = useMemo(() => {
    const grouped: Record<string, { tipo: TipoEquipamento; itens: SolicitacaoComRelacoes[] }> = {};
    tipos.forEach((tipo) => {
      grouped[tipo.id] = {
        tipo,
        itens: solicitacoes
          .filter((s) => s.tipo_equipamento_id === tipo.id)
          .filter((sol) => filtroStatus === 'todos' ? true : sol.status === filtroStatus)
          .sort((a, b) => {
            const dataA = new Date(a.created_at || 0).getTime();
            const dataB = new Date(b.created_at || 0).getTime();
            return ordenacao === 'antigos' ? dataA - dataB : dataB - dataA;
          }),
      };
    });
    return grouped;
  }, [tipos, solicitacoes, filtroStatus, ordenacao]);

  const tiposFiltrados =
    tipoSelecionado === 'todos'
      ? Object.values(filas)
      : Object.values(filas).filter((f) => f.tipo.id === tipoSelecionado);

  const totalNaFila = solicitacoes.length;

  const handleRefresh = () => {
    solicitacoesQuery.refetch();
    equipamentosQuery.refetch();
  };

  const openLiberar = (sol: SolicitacaoComRelacoes) => {
    setSelected(sol);
    setObservacao('');
    const disponiveisDoTipo = equipamentos.filter(
      (e) => e.tipo_id === sol.tipo_equipamento_id && e.status === 'disponivel'
    );
    setEquipamentoReservadoId(sol.equipamento_reservado_id || disponiveisDoTipo[0]?.id || '');
    const defaultPrazo = new Date();
    defaultPrazo.setDate(defaultPrazo.getDate() + 7);
    setDataLimiteRetirada(
      sol.prazo_limite_retirada
        ? String(sol.prazo_limite_retirada).slice(0, 10)
        : defaultPrazo.toISOString().slice(0, 10)
    );
    setLiberarOpen(true);
  };

  const handleLiberar = async () => {
    if (!selected) return;
    if (!equipamentoReservadoId) {
      toast({
        variant: 'destructive',
        title: 'Selecione o equipamento',
        description: 'É obrigatório vincular e reservar um equipamento disponível antes de liberar para retirada.',
      });
      return;
    }
    if (!dataLimiteRetirada) {
      toast({
        variant: 'destructive',
        title: 'Informe o prazo limite',
        description: 'Defina a data limite para retirada do equipamento.',
      });
      return;
    }

    setLiberando(true);
    try {
      // 1. Reserva o equipamento selecionado no estoque
      const { error: eqErr } = await supabase
        .from('equipamentos')
        .update({ status: 'reservado' })
        .eq('id', equipamentoReservadoId)
        .eq('status', 'disponivel');
      if (eqErr) throw eqErr;

      // 2. Atualiza a solicitação preservando motivo_solicitacao (F-13)
      await updateMutation.mutateAsync({
        id: selected.id,
        patch: {
          status: 'aguardando_retirada',
          equipamento_reservado_id: equipamentoReservadoId,
          prazo_limite_retirada: `${dataLimiteRetirada}T23:59:59`,
        },
      });

      if (observacao.trim()) {
        await createAuditLog({
          requestId: selected.id,
          actionType: 'STATUS_CHANGED',
          details: {
            from_status: selected.status,
            to_status: 'aguardando_retirada',
            equipamento_reservado_id: equipamentoReservadoId,
            prazo_limite_retirada: dataLimiteRetirada,
            motivo: observacao.trim(),
          },
        });
      }

      toast({ title: 'Equipamento reservado e solicitação liberada para retirada' });
      void equipamentosQuery.refetch();
      setLiberarOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Erro ao liberar',
        description: err?.message || 'Não foi possível concluir a liberação.',
      });
    } finally {
      setLiberando(false);
    }
  };

  const handleAvancarTriagem = (sol: SolicitacaoComRelacoes) => {
    if (!isBackOffice) return;
    updateMutation.mutate(
      { id: sol.id, patch: { status: 'aguardando_documentacao' } },
      {
        onSuccess: () => toast({ title: 'Enviada para documentação' }),
        onError: (err) =>
          toast({ variant: 'destructive', title: 'Erro', description: err.message }),
      }
    );
  };

  // ---------- Renders ----------
  if (solicitacoesQuery.isLoading || tiposQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (solicitacoesQuery.isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-500" />
          <p className="text-slate-700 font-medium">Não foi possível carregar a fila.</p>
          <p className="text-sm text-slate-500 mb-4">{solicitacoesQuery.error?.message}</p>
          <Button variant="outline" onClick={handleRefresh}>
            <RefreshCw className="w-4 h-4 mr-2" /> Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Gerenciamento de Fila</h2>
          <p className="text-sm text-slate-500">
            {totalNaFila} solicitação(ões) aguardando
            {role === 'solicitante' ? ' (apenas suas)' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={ordenacao} onValueChange={(val: string) => setOrdenacao(val === 'recentes' ? 'recentes' : 'antigos')}>
            <SelectTrigger className="w-56">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Ordenar por" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="antigos">Mais antigos primeiro</SelectItem>
              <SelectItem value="recentes">Mais recentes primeiro</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filtroStatus} onValueChange={setFiltroStatus}>
            <SelectTrigger className="w-48">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              <SelectItem value="triagem">Em triagem</SelectItem>
              <SelectItem value="aguardando_documentacao">Aguardando doc.</SelectItem>
              <SelectItem value="aguardando_retirada">Aguardando retirada</SelectItem>
            </SelectContent>
          </Select>

          <Select value={tipoSelecionado} onValueChange={setTipoSelecionado}>
            <SelectTrigger className="w-52">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Filtrar por tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {tipos.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleRefresh} className="gap-2">
            <RefreshCw className={`w-4 h-4 ${solicitacoesQuery.isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {tiposFiltrados.every((f) => f.itens.length === 0) || totalNaFila === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-slate-500">
            <Clock className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg font-medium">Nenhuma solicitação na fila</p>
            <p className="text-sm">
              {role === 'solicitante'
                ? 'Você não possui solicitações em aberto.'
                : 'Todas as solicitações foram atendidas.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {tiposFiltrados.map(({ tipo, itens }) => {
            if (itens.length === 0 && tipoSelecionado === 'todos') return null;
            const isEmManut = (e: any) =>
              e.status === 'manutencao' ||
              Boolean(e.em_manutencao) ||
              Boolean(e.atributos_especificos?.em_manutencao);
            const disponiveis = equipamentos.filter(
              (e) => e.tipo_id === tipo.id && e.status === 'disponivel' && !isEmManut(e)
            ).length;
            return (
              <Card key={tipo.id} className="overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-slate-800 to-slate-700 text-white pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-500/30 flex items-center justify-center">
                        <Package className="w-5 h-5 text-blue-200" />
                      </div>
                      <div>
                        <CardTitle className="text-white text-base">{tipo.nome}</CardTitle>
                        <p className="text-slate-300 text-xs">
                          {itens.length} na fila
                          {isBackOffice ? ` • ${disponiveis} disponíveis` : ''}
                        </p>
                      </div>
                    </div>
                    {isBackOffice && (
                      <div className="flex gap-2">
                        {disponiveis > 0 && (
                          <Badge className="bg-emerald-500/30 text-emerald-200 border-0">
                            {disponiveis} livre{disponiveis > 1 ? 's' : ''}
                          </Badge>
                        )}
                        {disponiveis === 0 && itens.length > 0 && (
                          <Badge className="bg-red-500/30 text-red-200 border-0">Sem estoque</Badge>
                        )}
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {itens.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">
                      <CheckCircle className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">Fila vazia</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {itens.map((item, index) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 p-4 hover:bg-slate-50 transition-colors"
                        >
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-slate-100 text-slate-600"
                          >
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-slate-900 text-sm truncate">
                                <User className="inline w-3 h-3 mr-1 text-slate-400" />
                                {pickName(item)}
                              </p>
                              <Badge variant="outline" className="text-[10px] uppercase">
                                {getStatusSolicitacaoUi(item.status).label}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              #{item.protocolo || item.id.slice(0, 8)} •{' '}
                              <Calendar className="inline w-3 h-3" />{' '}
                              {formatRelativePtBr(item.created_at)}
                            </p>
                            {(() => {
                              const caracts = parseCaracteristicasSolicitadas(item.caracteristicas_solicitadas);
                              const entries = Object.entries(caracts);
                              if (entries.length === 0) return null;
                              return (
                                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                  {entries.map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="inline-flex items-center text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200/70 rounded px-1.5 py-0.5"
                                    >
                                      <span className="font-semibold mr-1">{k}:</span> {String(v)}
                                    </span>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                          {isBackOffice && (
                            <div className="flex items-center gap-1">
                              {item.status === 'triagem' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => handleAvancarTriagem(item)}
                                  disabled={updateMutation.isPending}
                                >
                                  Documentação
                                </Button>
                              )}
                              {disponiveis > 0 && item.status === 'aguardando_documentacao' && (
                                  <Button
                                    size="sm"
                                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                                    onClick={() => openLiberar(item)}
                                    disabled={updateMutation.isPending}
                                  >
                                    Liberar
                                    <ChevronRight className="w-3 h-3 ml-1" />
                                  </Button>
                                )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={liberarOpen} onOpenChange={setLiberarOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Liberar para Retirada</DialogTitle>
            <DialogDescription>
              {selected && (
                <>Solicitação #{selected.protocolo || selected.id.slice(0, 8)} — {pickName(selected)}</>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm">
              <CheckCircle className="w-4 h-4 inline mr-2" />
              O equipamento selecionado será reservado e o status alterado para <strong>Aguardando Retirada</strong>.
            </div>
            <div className="space-y-1.5">
              <Label>Equipamento para Reserva *</Label>
              <Select value={equipamentoReservadoId} onValueChange={setEquipamentoReservadoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um equipamento disponível" />
                </SelectTrigger>
                <SelectContent>
                  {equipamentos
                    .filter((e) => selected && e.tipo_id === selected.tipo_equipamento_id && e.status === 'disponivel')
                    .map((eq) => (
                      <SelectItem key={eq.id} value={eq.id}>
                        {eq.codigo_patrimonio} ({eq.estado_conservacao || 'Bom'})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fila-prazo-retirada">Prazo Limite para Retirada *</Label>
              <input
                id="fila-prazo-retirada"
                type="date"
                value={dataLimiteRetirada}
                onChange={(e) => setDataLimiteRetirada(e.target.value)}
                className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Observação de Atendimento (opcional)</Label>
              <Textarea
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Informações adicionais para o responsável (não sobrescreve o motivo do pedido)..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLiberarOpen(false)} disabled={liberando}>Cancelar</Button>
            <Button
              onClick={() => void handleLiberar()}
              disabled={liberando || updateMutation.isPending || !equipamentoReservadoId || !dataLimiteRetirada}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {(liberando || updateMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar Reserva e Liberação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
