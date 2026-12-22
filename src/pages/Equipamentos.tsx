/**
 * Clube da Bengala — Gestão de Estoque Físico, Manutenção por Tag e Características Dinâmicas
 * Desenvolvido por: CONSELT (https://github.com/Projetos-CONSELT)
 * Decisões #3 e #4: Controle unitário físico + Tipos/Características/Valores (sem subtipos) + Manutenção por tag.
 */

import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  MoreVertical,
  Package,
  Tag,
  MapPin,
  Loader2,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Wrench,
  Sparkles,
  X,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/AuthContext';
import { useEquipamentosQuery, useTiposEquipamentoQuery } from '@/hooks/useSolicitacoes';
import {
  useCreateEquipamento,
  useUpdateEquipamento,
  useDeleteEquipamento,
  useCreateTipoEquipamento,
  useUpdateTipoEquipamento,
  useDeleteTipoEquipamento,
  useAllCaracteristicasQuery,
  useSaveCaracteristicasTipo,
  type EquipamentoFormPayload,
  type CaracteristicaInput,
} from '@/hooks/useEquipamentos';
import {
  generateCodigoPatrimonio,
  getAtributosEquipamento,
  getStatusEquipamentoUi,
  STATUS_EQUIPAMENTO_UI,
  type EquipamentoComTipo,
} from '@/types/domain';
import type { StatusEquipamento, TipoEquipamento } from '@/types/database.types';

interface FormState {
  codigo_patrimonio: string;
  tipo_id: string;
  estado_conservacao: string;
  status: StatusEquipamento;
  localizacao: string;
  observacoes: string;
}

const EMPTY_FORM: FormState = {
  codigo_patrimonio: '',
  tipo_id: '',
  estado_conservacao: 'Bom',
  status: 'disponivel',
  localizacao: '',
  observacoes: '',
};

interface DraftCaracteristica {
  id?: string;
  tempKey: string;
  nome: string;
  valores: string[];
  novoValor: string;
}

const StatusBadge = ({ status }: { status: string | null | undefined }) => {
  const c = getStatusEquipamentoUi(status);
  return <Badge className={c.className}>{c.label}</Badge>;
};

export default function Equipamentos() {
  const { toast } = useToast();
  const { role } = useAuth();
  const isManager = role === 'gerente' || role === 'ceo';

  const equipamentosQuery = useEquipamentosQuery();
  const tiposQuery = useTiposEquipamentoQuery();
  const caracteristicasQuery = useAllCaracteristicasQuery();

  const createMut = useCreateEquipamento();
  const updateMut = useUpdateEquipamento();
  const deleteMut = useDeleteEquipamento();
  const createTipoMut = useCreateTipoEquipamento();
  const updateTipoMut = useUpdateTipoEquipamento();
  const deleteTipoMut = useDeleteTipoEquipamento();
  const saveCaracteristicasMut = useSaveCaracteristicasTipo();

  const equipamentos = equipamentosQuery.data ?? [];
  const tipos = tiposQuery.data ?? [];
  const allCaracteristicas = caracteristicasQuery.data ?? [];

  // Filtros do estoque físico
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [tipoFilter, setTipoFilter] = useState<string>('todos');

  // Modais de Equipamento Físico
  const [equipModalOpen, setEquipModalOpen] = useState(false);
  const [editingEquip, setEditingEquip] = useState<EquipamentoComTipo | null>(null);
  const [formData, setFormData] = useState<FormState>(EMPTY_FORM);
  const [detailEquip, setDetailEquip] = useState<EquipamentoComTipo | null>(null);

  // Modais de Tipo de Equipamento
  const [tipoModalOpen, setTipoModalOpen] = useState(false);
  const [editingTipo, setEditingTipo] = useState<TipoEquipamento | null>(null);
  const [tipoForm, setTipoForm] = useState({
    nome: '',
    descricao: '',
    imagem_ilustrativa_url: '',
    limite_renovacoes: 2,
  });

  // Modal de Características Dinâmicas do Tipo (Decisão #3)
  const [caractModalOpen, setCaractModalOpen] = useState(false);
  const [caractTargetTipo, setCaractTargetTipo] = useState<TipoEquipamento | null>(null);
  const [draftCaracteristicas, setDraftCaracteristicas] = useState<DraftCaracteristica[]>([]);

  const kpis = useMemo(() => {
    return {
      total: equipamentos.length,
      disponivel: equipamentos.filter((e) => e.status === 'disponivel').length,
      emprestado: equipamentos.filter((e) => e.status === 'emprestado').length,
      manutencao: equipamentos.filter((e) => e.status === 'manutencao').length,
      tipos: tipos.length,
    };
  }, [equipamentos, tipos]);

  const filteredEquipamentos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return equipamentos.filter((eq) => {
      if (statusFilter !== 'todos' && eq.status !== statusFilter) return false;
      if (tipoFilter !== 'todos' && eq.tipo_id !== tipoFilter) return false;
      if (!q) return true;
      const attrs = getAtributosEquipamento(eq.atributos_especificos);
      return (
        eq.codigo_patrimonio.toLowerCase().includes(q) ||
        (eq.tipo?.nome || '').toLowerCase().includes(q) ||
        String(attrs.localizacao || '').toLowerCase().includes(q)
      );
    });
  }, [equipamentos, searchTerm, statusFilter, tipoFilter]);

  // Handlers de Equipamento Físico
  const openNewEquipModal = () => {
    setEditingEquip(null);
    setFormData({
      ...EMPTY_FORM,
      codigo_patrimonio: generateCodigoPatrimonio(),
      tipo_id: tipos[0]?.id || '',
    });
    setEquipModalOpen(true);
  };

  const openEditEquipModal = (eq: EquipamentoComTipo) => {
    const attrs = getAtributosEquipamento(eq.atributos_especificos);
    setEditingEquip(eq);
    setFormData({
      codigo_patrimonio: eq.codigo_patrimonio,
      tipo_id: eq.tipo_id,
      estado_conservacao: eq.estado_conservacao || String(attrs.estado_conservacao || 'Bom'),
      status: eq.status,
      localizacao: String(attrs.localizacao || ''),
      observacoes: String(attrs.observacoes || ''),
    });
    setEquipModalOpen(true);
  };

  const handleSaveEquip = () => {
    if (!formData.codigo_patrimonio.trim() || !formData.tipo_id) {
      toast({ variant: 'destructive', title: 'Preencha código de patrimônio e tipo.' });
      return;
    }

    const atributos = {
      estado_conservacao: formData.estado_conservacao,
      localizacao: formData.localizacao.trim(),
      observacoes: formData.observacoes.trim(),
    };

    if (editingEquip) {
      updateMut.mutate(
        {
          id: editingEquip.id,
          patch: {
            codigo_patrimonio: formData.codigo_patrimonio.trim(),
            tipo_id: formData.tipo_id,
            status: formData.status,
            estado_conservacao: formData.estado_conservacao,
            atributos_especificos: atributos,
          },
        },
        {
          onSuccess: () => {
            toast({ title: 'Equipamento atualizado!' });
            setEquipModalOpen(false);
          },
          onError: (err: any) =>
            toast({ variant: 'destructive', title: 'Erro ao atualizar', description: err.message }),
        }
      );
    } else {
      const payload: EquipamentoFormPayload = {
        codigo_patrimonio: formData.codigo_patrimonio.trim(),
        tipo_id: formData.tipo_id,
        status: formData.status,
        atributos,
      };
      createMut.mutate(payload, {
        onSuccess: () => {
          toast({ title: 'Equipamento cadastrado no estoque!' });
          setEquipModalOpen(false);
        },
        onError: (err: any) =>
          toast({ variant: 'destructive', title: 'Erro ao cadastrar', description: err.message }),
      });
    }
  };

  const handleToggleManutencao = (eq: EquipamentoComTipo) => {
    if (eq.status === 'emprestado' || eq.status === 'reservado') {
      toast({
        variant: 'destructive',
        title: 'Ação indisponível',
        description: 'Itens emprestados ou reservados não podem ser enviados diretamente para manutenção.',
      });
      return;
    }
    const nextStatus: StatusEquipamento = eq.status === 'manutencao' ? 'disponivel' : 'manutencao';
    updateMut.mutate(
      { id: eq.id, patch: { status: nextStatus } },
      {
        onSuccess: () => {
          toast({
            title: nextStatus === 'manutencao' ? 'Marcado em Manutenção' : 'Retornado ao Estoque Disponível',
            description:
              nextStatus === 'manutencao'
                ? `${eq.codigo_patrimonio} está bloqueado para novas reservas.`
                : `${eq.codigo_patrimonio} está disponível para empréstimo.`,
          });
        },
        onError: (err: any) =>
          toast({ variant: 'destructive', title: 'Erro ao alterar status', description: err.message }),
      }
    );
  };

  const handleDeleteEquip = (eq: EquipamentoComTipo) => {
    if (!window.confirm(`Deseja excluir o equipamento "${eq.codigo_patrimonio}"?`)) return;
    deleteMut.mutate(eq.id, {
      onSuccess: () => toast({ title: 'Equipamento excluído.' }),
      onError: (err: any) =>
        toast({ variant: 'destructive', title: 'Erro ao excluir', description: err.message }),
    });
  };

  // Handlers de Tipo de Equipamento
  const openNewTipoModal = () => {
    setEditingTipo(null);
    setTipoForm({ nome: '', descricao: '', imagem_ilustrativa_url: '', limite_renovacoes: 2 });
    setTipoModalOpen(true);
  };

  const openEditTipoModal = (tipo: TipoEquipamento) => {
    setEditingTipo(tipo);
    setTipoForm({
      nome: tipo.nome,
      descricao: tipo.descricao || '',
      imagem_ilustrativa_url: tipo.imagem_ilustrativa_url || '',
      limite_renovacoes: tipo.limite_renovacoes ?? 2,
    });
    setTipoModalOpen(true);
  };

  const handleSaveTipo = () => {
    if (!tipoForm.nome.trim()) {
      toast({ variant: 'destructive', title: 'Informe o nome do tipo de equipamento.' });
      return;
    }
    const payload = {
      nome: tipoForm.nome.trim(),
      descricao: tipoForm.descricao.trim() || null,
      imagem_ilustrativa_url: tipoForm.imagem_ilustrativa_url.trim() || null,
      limite_renovacoes: Math.max(1, Number(tipoForm.limite_renovacoes) || 2),
    };

    if (editingTipo) {
      updateTipoMut.mutate(
        { id: editingTipo.id, patch: payload },
        {
          onSuccess: () => {
            toast({ title: 'Tipo atualizado!' });
            setTipoModalOpen(false);
          },
          onError: (err: any) =>
            toast({ variant: 'destructive', title: 'Erro ao atualizar tipo', description: err.message }),
        }
      );
    } else {
      createTipoMut.mutate(payload, {
        onSuccess: () => {
          toast({ title: 'Tipo de equipamento criado!' });
          setTipoModalOpen(false);
        },
        onError: (err: any) =>
          toast({ variant: 'destructive', title: 'Erro ao criar tipo', description: err.message }),
      });
    }
  };

  const handleDeleteTipo = (tipo: TipoEquipamento) => {
    if (!window.confirm(`Deseja excluir o tipo "${tipo.nome}"?`)) return;
    deleteTipoMut.mutate(tipo.id, {
      onSuccess: () => toast({ title: 'Tipo excluído.' }),
      onError: (err: any) =>
        toast({ variant: 'destructive', title: 'Erro ao excluir tipo', description: err.message }),
    });
  };

  // Handlers de Características Dinâmicas (Decisão #3)
  const openCaracteristicasModal = (tipo: TipoEquipamento) => {
    const existing = allCaracteristicas.filter((c) => c.tipo_equipamento_id === tipo.id);
    setCaractTargetTipo(tipo);
    setDraftCaracteristicas(
      existing.map((c) => ({
        id: c.id,
        tempKey: c.id,
        nome: c.nome,
        valores: (c.valores_caracteristica || []).map((v) => v.valor),
        novoValor: '',
      }))
    );
    setCaractModalOpen(true);
  };

  const addDraftCaracteristica = () => {
    setDraftCaracteristicas((prev) => [
      ...prev,
      {
        tempKey: `new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        nome: '',
        valores: [],
        novoValor: '',
      },
    ]);
  };

  const addValorToDraft = (tempKey: string) => {
    setDraftCaracteristicas((prev) =>
      prev.map((c) => {
        if (c.tempKey !== tempKey) return c;
        const val = c.novoValor.trim();
        if (!val || c.valores.includes(val)) return { ...c, novoValor: '' };
        return { ...c, valores: [...c.valores, val], novoValor: '' };
      })
    );
  };

  const removeValorFromDraft = (tempKey: string, valToRemove: string) => {
    setDraftCaracteristicas((prev) =>
      prev.map((c) =>
        c.tempKey === tempKey ? { ...c, valores: c.valores.filter((v) => v !== valToRemove) } : c
      )
    );
  };

  const handleSaveCaracteristicas = async () => {
    if (!caractTargetTipo) return;
    const payload: CaracteristicaInput[] = draftCaracteristicas
      .map((c) => ({
        id: c.id,
        nome: c.nome.trim(),
        valores: c.valores.filter(Boolean),
      }))
      .filter((c) => c.nome.length > 0);

    try {
      await saveCaracteristicasMut.mutateAsync({
        tipoId: caractTargetTipo.id,
        caracteristicas: payload,
      });
      toast({
        title: 'Características salvas!',
        description: `As especificações dinâmicas de "${caractTargetTipo.nome}" foram atualizadas.`,
      });
      setCaractModalOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar características',
        description: err.message,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-blue-600" />
            Equipamentos & Características
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Controle unitário de estoque físico, tag de manutenção e características dinâmicas por tipo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void equipamentosQuery.refetch();
              void tiposQuery.refetch();
              void caracteristicasQuery.refetch();
            }}
          >
            <RefreshCw className="w-4 h-4 mr-1.5" /> Atualizar
          </Button>
          <Button onClick={openNewEquipModal} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
            <Plus className="w-4 h-4" /> Novo Equipamento
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Total no Estoque</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{kpis.total}</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-200/70 bg-emerald-50/30">
          <CardContent className="p-4">
            <p className="text-xs text-emerald-700">Disponíveis</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{kpis.disponivel}</p>
          </CardContent>
        </Card>
        <Card className="border-blue-200/70 bg-blue-50/30">
          <CardContent className="p-4">
            <p className="text-xs text-blue-700">Emprestados</p>
            <p className="text-2xl font-bold text-blue-700 mt-1">{kpis.emprestado}</p>
          </CardContent>
        </Card>
        <Card
          className="border-amber-200/80 bg-amber-50/40 cursor-pointer hover:shadow-xs transition-shadow"
          onClick={() => setStatusFilter(statusFilter === 'manutencao' ? 'todos' : 'manutencao')}
        >
          <CardContent className="p-4">
            <p className="text-xs text-amber-800 flex items-center gap-1">
              <Wrench className="w-3.5 h-3.5" /> Em Manutenção
            </p>
            <p className="text-2xl font-bold text-amber-700 mt-1">{kpis.manutencao}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Tipos Cadastrados</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{kpis.tipos}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="estoque" className="space-y-4">
        <TabsList className="bg-slate-100 p-1 rounded-xl">
          <TabsTrigger value="estoque" className="rounded-lg gap-2">
            <Package className="w-4 h-4" /> Estoque Físico ({equipamentos.length})
          </TabsTrigger>
          <TabsTrigger value="tipos" className="rounded-lg gap-2">
            <Sparkles className="w-4 h-4" /> Tipos & Características ({tipos.length})
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: ESTOQUE FÍSICO */}
        <TabsContent value="estoque" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por patrimônio, tipo ou localização..."
                className="pl-9 bg-white"
              />
            </div>
            <Select value={tipoFilter} onValueChange={setTipoFilter}>
              <SelectTrigger className="w-full sm:w-52 bg-white">
                <SelectValue placeholder="Filtrar por tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {tipos.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48 bg-white">
                <SelectValue placeholder="Filtrar por status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {Object.entries(STATUS_EQUIPAMENTO_UI).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {equipamentosQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : filteredEquipamentos.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-slate-500">
                <Package className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                Nenhum equipamento encontrado para os filtros selecionados.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredEquipamentos.map((eq) => {
                const attrs = getAtributosEquipamento(eq.atributos_especificos);
                const isManutencao = eq.status === 'manutencao';
                return (
                  <Card
                    key={eq.id}
                    className={`border transition-all hover:shadow-sm ${
                      isManutencao ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                    }`}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-bold text-slate-900 truncate">
                            {eq.codigo_patrimonio}
                          </p>
                          <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                            <Tag className="w-3 h-3 text-blue-600" />
                            {eq.tipo?.nome || 'Tipo não informado'}
                          </p>
                        </div>
                        <StatusBadge status={eq.status} />
                      </div>

                      <div className="text-xs text-slate-500 space-y-1">
                        <p>
                          Conservação:{' '}
                          <span className="font-medium text-slate-700">
                            {eq.estado_conservacao || String(attrs.estado_conservacao || 'Bom')}
                          </span>
                        </p>
                        {attrs.localizacao && (
                          <p className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {String(attrs.localizacao)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        {(eq.status === 'disponivel' || eq.status === 'manutencao') ? (
                          <Button
                            size="sm"
                            variant={isManutencao ? 'default' : 'outline'}
                            className={
                              isManutencao
                                ? 'h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1'
                                : 'h-7 text-xs border-amber-300 text-amber-800 hover:bg-amber-50 gap-1'
                            }
                            onClick={() => handleToggleManutencao(eq)}
                            disabled={updateMut.isPending}
                          >
                            {isManutencao ? (
                              <>
                                <CheckCircle className="w-3.5 h-3.5" /> Concluir Reparo
                              </>
                            ) : (
                              <>
                                <Wrench className="w-3.5 h-3.5" /> Manutenção
                              </>
                            )}
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Em uso / bloqueado</span>
                        )}

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreVertical className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setDetailEquip(eq)}>
                              <Eye className="w-4 h-4 mr-2" /> Detalhes
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEditEquipModal(eq)}>
                              <Edit className="w-4 h-4 mr-2" /> Editar
                            </DropdownMenuItem>
                            {isManager && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleDeleteEquip(eq)}
                                  className="text-red-600"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" /> Excluir
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ABA 2: TIPOS E CARACTERÍSTICAS DINÂMICAS (DECISÃO #3) */}
        <TabsContent value="tipos" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-600">
              Cadastre características e valores possíveis para cada tipo de equipamento (exibidos como opcionais com &quot;Não sei&quot; na Nova Solicitação).
            </p>
            {isManager && (
              <Button onClick={openNewTipoModal} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <Plus className="w-4 h-4" /> Novo Tipo
              </Button>
            )}
          </div>

          {tiposQuery.isLoading ? (
            <Skeleton className="h-40" />
          ) : tipos.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-slate-500">
                <Layers className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                Nenhum tipo de equipamento cadastrado.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tipos.map((tipo) => {
                const caractsDoTipo = allCaracteristicas.filter((c) => c.tipo_equipamento_id === tipo.id);
                const qtdUnidades = equipamentos.filter((e) => e.tipo_id === tipo.id).length;

                return (
                  <Card key={tipo.id} className="border-slate-200 shadow-xs">
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {tipo.imagem_ilustrativa_url ? (
                            <img
                              src={tipo.imagem_ilustrativa_url}
                              alt={tipo.nome}
                              className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                              <Package className="w-6 h-6 text-blue-600" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="font-bold text-slate-900 text-base truncate">{tipo.nome}</h3>
                            <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                              {tipo.descricao || 'Sem descrição.'}
                            </p>
                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                              <Badge variant="outline" className="text-[11px]">
                                {qtdUnidades} unidade(s)
                              </Badge>
                              <Badge variant="secondary" className="text-[11px]">
                                Limite: {tipo.limite_renovacoes ?? 2} renovações
                              </Badge>
                            </div>
                          </div>
                        </div>

                        {isManager && (
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs gap-1 border-blue-200 text-blue-700 hover:bg-blue-50"
                              onClick={() => openCaracteristicasModal(tipo)}
                            >
                              <Sparkles className="w-3.5 h-3.5" /> Características
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openEditTipoModal(tipo)}>
                                  <Edit className="w-4 h-4 mr-2" /> Editar Tipo
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleDeleteTipo(tipo)}
                                  className="text-red-600"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" /> Excluir Tipo
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Características Dinâmicas ({caractsDoTipo.length})
                        </p>
                        {caractsDoTipo.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">
                            Nenhuma característica cadastrada para este tipo.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {caractsDoTipo.map((c) => (
                              <div key={c.id} className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                                <p className="text-xs font-semibold text-slate-800">{c.nome}</p>
                                <div className="flex flex-wrap gap-1.5 mt-1.5">
                                  {(c.valores_caracteristica || []).map((v) => (
                                    <Badge
                                      key={v.id}
                                      variant="secondary"
                                      className="bg-white border border-slate-200 text-slate-700 text-[11px]"
                                    >
                                      {v.valor}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Modal Criar/Editar Equipamento Físico */}
      <Dialog open={equipModalOpen} onOpenChange={setEquipModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEquip ? 'Editar Equipamento' : 'Novo Equipamento Físico'}</DialogTitle>
            <DialogDescription>
              Controle patrimonial unitário em estoque. Itens com status &quot;Em Manutenção&quot; ficam bloqueados para reserva.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Código de Patrimônio *</Label>
              <Input
                value={formData.codigo_patrimonio}
                onChange={(e) => setFormData({ ...formData, codigo_patrimonio: e.target.value })}
                placeholder="Ex: CDB-2026-0001"
              />
            </div>
            <div>
              <Label>Tipo de Equipamento *</Label>
              <Select
                value={formData.tipo_id}
                onValueChange={(v) => setFormData({ ...formData, tipo_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {tipos.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(v) => setFormData({ ...formData, status: v as StatusEquipamento })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_EQUIPAMENTO_UI).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Estado de Conservação</Label>
                <Select
                  value={formData.estado_conservacao}
                  onValueChange={(v) => setFormData({ ...formData, estado_conservacao: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Novo">Novo</SelectItem>
                    <SelectItem value="Bom">Bom</SelectItem>
                    <SelectItem value="Regular">Regular</SelectItem>
                    <SelectItem value="Necessita reparo">Necessita reparo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Localização no Estoque</Label>
              <Input
                value={formData.localizacao}
                onChange={(e) => setFormData({ ...formData, localizacao: e.target.value })}
                placeholder="Ex: Prateleira B2 - Sede"
              />
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEquipModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveEquip}
              disabled={createMut.isPending || updateMut.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {(createMut.isPending || updateMut.isPending) && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Detalhes Equipamento */}
      <Dialog open={!!detailEquip} onOpenChange={(o: boolean) => !o && setDetailEquip(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Detalhes do Equipamento</DialogTitle>
            <DialogDescription>{detailEquip?.codigo_patrimonio}</DialogDescription>
          </DialogHeader>
          {detailEquip && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Tipo:</span>
                <span className="font-semibold">{detailEquip.tipo?.nome || '—'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Status:</span>
                <StatusBadge status={detailEquip.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Conservação:</span>
                <span className="font-medium">{detailEquip.estado_conservacao || 'Bom'}</span>
              </div>
              {getAtributosEquipamento(detailEquip.atributos_especificos).localizacao && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Localização:</span>
                  <span>{String(getAtributosEquipamento(detailEquip.atributos_especificos).localizacao)}</span>
                </div>
              )}
              {getAtributosEquipamento(detailEquip.atributos_especificos).observacoes && (
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <p className="text-xs text-slate-500 mb-1">Observações</p>
                  <p>{String(getAtributosEquipamento(detailEquip.atributos_especificos).observacoes)}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setDetailEquip(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Criar/Editar Tipo */}
      <Dialog open={tipoModalOpen} onOpenChange={setTipoModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingTipo ? 'Editar Tipo de Equipamento' : 'Novo Tipo de Equipamento'}</DialogTitle>
            <DialogDescription>
              Defina o nome, imagem ilustrativa e limite de renovações (2 padrão; 5 para cama hospitalar).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Nome *</Label>
              <Input
                value={tipoForm.nome}
                onChange={(e) => setTipoForm({ ...tipoForm, nome: e.target.value })}
                placeholder="Ex: Cadeira de Rodas, Muleta, Cama Hospitalar"
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea
                value={tipoForm.descricao}
                onChange={(e) => setTipoForm({ ...tipoForm, descricao: e.target.value })}
                rows={2}
              />
            </div>
            <div>
              <Label>URL da Imagem Ilustrativa</Label>
              <Input
                value={tipoForm.imagem_ilustrativa_url}
                onChange={(e) => setTipoForm({ ...tipoForm, imagem_ilustrativa_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div>
              <Label>Limite de Renovações</Label>
              <Input
                type="number"
                min={1}
                max={12}
                value={tipoForm.limite_renovacoes}
                onChange={(e) => setTipoForm({ ...tipoForm, limite_renovacoes: Number(e.target.value) })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTipoModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveTipo}
              disabled={createTipoMut.isPending || updateTipoMut.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {(createTipoMut.isPending || updateTipoMut.isPending) && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              Salvar Tipo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Gerenciar Características Dinâmicas (Decisão #3) */}
      <Dialog open={caractModalOpen} onOpenChange={setCaractModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              Características Dinâmicas — {caractTargetTipo?.nome}
            </DialogTitle>
            <DialogDescription>
              Cadastre perguntas (ex.: Tamanho, É reclinável?) e seus valores possíveis. No formulário de solicitação todas são opcionais e incluem &quot;Não sei&quot;.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-4 py-2 pr-1">
            {draftCaracteristicas.length === 0 ? (
              <div className="text-center p-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-sm text-slate-500">
                <AlertTriangle className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                Nenhuma característica adicionada ainda. Clique no botão abaixo para começar.
              </div>
            ) : (
              draftCaracteristicas.map((item, idx) => (
                <div
                  key={item.tempKey}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={item.nome}
                      onChange={(e) =>
                        setDraftCaracteristicas((prev) =>
                          prev.map((c) =>
                            c.tempKey === item.tempKey ? { ...c, nome: e.target.value } : c
                          )
                        )
                      }
                      placeholder={`Característica #${idx + 1} (ex.: Tamanho, Reclinável?)`}
                      className="bg-white font-medium"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-red-500 hover:bg-red-50 shrink-0"
                      onClick={() =>
                        setDraftCaracteristicas((prev) => prev.filter((c) => c.tempKey !== item.tempKey))
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs text-slate-600">Valores possíveis</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {item.valores.map((val) => (
                        <Badge
                          key={val}
                          variant="secondary"
                          className="bg-white border border-slate-300 text-slate-800 gap-1 pr-1"
                        >
                          {val}
                          <button
                            type="button"
                            onClick={() => removeValorFromDraft(item.tempKey, val)}
                            className="text-slate-400 hover:text-red-600 rounded-full p-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={item.novoValor}
                        onChange={(e) =>
                          setDraftCaracteristicas((prev) =>
                            prev.map((c) =>
                              c.tempKey === item.tempKey ? { ...c, novoValor: e.target.value } : c
                            )
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addValorToDraft(item.tempKey);
                          }
                        }}
                        placeholder="Digite um valor (ex.: P, M, G, Sim, Não) e pressione Enter"
                        className="bg-white h-8 text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs shrink-0"
                        onClick={() => addValorToDraft(item.tempKey)}
                      >
                        Adicionar
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}

            <Button
              type="button"
              variant="outline"
              onClick={addDraftCaracteristica}
              className="w-full border-dashed border-blue-300 text-blue-700 hover:bg-blue-50 gap-1.5"
            >
              <Plus className="w-4 h-4" /> Adicionar Característica
            </Button>
          </div>

          <DialogFooter className="pt-2 border-t border-slate-100">
            <Button variant="outline" onClick={() => setCaractModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveCaracteristicas}
              disabled={saveCaracteristicasMut.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {saveCaracteristicasMut.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar Características
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
