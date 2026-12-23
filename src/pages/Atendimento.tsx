import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUsuariosQuery } from '@/hooks/useUsuarios';
import { useBeneficiariosQuery } from '@/hooks/useBeneficiarios';
import { useSolicitacoesQuery } from '@/hooks/useSolicitacoes';
import { useEmprestimosQuery } from '@/hooks/useEmprestimos';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Search, User, FileText, Truck, Loader2, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';
import { getStatusSolicitacaoUi } from '@/types/domain';
import { cleanCPF, formatCPF } from '@/utils/cpf';

export default function Atendimento() {
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();
  const usuariosQuery = useUsuariosQuery();
  const beneficiariosQuery = useBeneficiariosQuery();
  const solicitacoesQuery = useSolicitacoesQuery();
  const emprestimosQuery = useEmprestimosQuery();

  const isLoading =
    usuariosQuery.isLoading ||
    beneficiariosQuery.isLoading ||
    solicitacoesQuery.isLoading ||
    emprestimosQuery.isLoading;

  const hasError =
    usuariosQuery.isError ||
    beneficiariosQuery.isError ||
    solicitacoesQuery.isError ||
    emprestimosQuery.isError;

  const handleRetry = () => {
    void usuariosQuery.refetch();
    void beneficiariosQuery.refetch();
    void solicitacoesQuery.refetch();
    void emprestimosQuery.refetch();
  };

  const results = useMemo(() => {
    const t = searchTerm.trim().toLowerCase();
    if (!t) return null;
    const digits = cleanCPF(t);
    const matchCpf = (cpf?: string | null) => {
      if (!cpf) return false;
      if (digits.length >= 3 && cleanCPF(cpf).includes(digits)) return true;
      return cpf.toLowerCase().includes(t);
    };

    const usuarios = (usuariosQuery.data ?? []).filter(
      (u) =>
        matchCpf(u.cpf) ||
        (u.nome_completo || '').toLowerCase().includes(t) ||
        (u.email || '').toLowerCase().includes(t)
    );
    const beneficiarios = (beneficiariosQuery.data ?? []).filter(
      (b) => matchCpf(b.cpf) || (b.nome_completo || '').toLowerCase().includes(t)
    );
    const solicitacoes = (solicitacoesQuery.data ?? []).filter(
      (s) =>
        (s.protocolo || '').toLowerCase().includes(t) ||
        (s.solicitante?.nome_completo || '').toLowerCase().includes(t) ||
        matchCpf(s.solicitante?.cpf) ||
        (s.beneficiario?.nome_completo || '').toLowerCase().includes(t) ||
        matchCpf(s.beneficiario?.cpf)
    );
    const emprestimos = (emprestimosQuery.data ?? []).filter(
      (e) =>
        (e.solicitacao?.protocolo || '').toLowerCase().includes(t) ||
        (e.equipamento?.codigo_patrimonio || '').toLowerCase().includes(t) ||
        (e.solicitacao?.solicitante?.nome_completo || '').toLowerCase().includes(t) ||
        matchCpf(e.solicitacao?.solicitante?.cpf)
    );
    return { usuarios, beneficiarios, solicitacoes, emprestimos };
  }, [searchTerm, usuariosQuery.data, beneficiariosQuery.data, solicitacoesQuery.data, emprestimosQuery.data]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-xl font-bold">Atendimento</h2>
        {isLoading && (
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" /> Carregando base...
          </span>
        )}
      </div>

      {hasError && (
        <Card className="border-red-200 bg-red-50/50">
          <CardContent className="p-4 flex items-center justify-between gap-4 text-red-800 text-sm">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>Não foi possível carregar todos os dados de atendimento.</span>
            </div>
            <Button size="sm" variant="outline" onClick={handleRetry} className="gap-1.5 bg-white">
              <RefreshCw className="w-3.5 h-3.5" /> Tentar novamente
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-lg">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <Input
          className="pl-10"
          placeholder="Buscar por CPF (com ou sem máscara), nome, patrimônio ou protocolo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {!results ? (
        <p className="text-slate-500">Digite para buscar em usuários, beneficiários, solicitações e empréstimos.</p>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><User className="w-4 h-4" /> Usuários ({results.usuarios.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {results.usuarios.length === 0 ? <p className="text-sm text-slate-500">Nenhum</p> : results.usuarios.map((u) => (
                <div key={u.id} className="p-2 border rounded">
                  <p className="font-medium">{u.nome_completo || 'Sem nome'}</p>
                  <p className="text-xs text-slate-500">{u.cpf ? formatCPF(u.cpf) : 'Sem CPF'} • {u.papel}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><User className="w-4 h-4" /> Beneficiários ({results.beneficiarios.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {results.beneficiarios.length === 0 ? <p className="text-sm text-slate-500">Nenhum</p> : results.beneficiarios.map((b) => (
                <div key={b.id} className="p-2 border rounded">
                  <p className="font-medium">{b.nome_completo}</p>
                  <p className="text-xs text-slate-500">{b.cpf ? formatCPF(b.cpf) : 'Sem CPF'}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="w-4 h-4" /> Solicitações ({results.solicitacoes.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {results.solicitacoes.length === 0 ? <p className="text-sm text-slate-500">Nenhuma</p> : results.solicitacoes.map((s) => {
                const ui = getStatusSolicitacaoUi(s.status);
                return (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => navigate('/Solicitacoes')}
                    className="w-full text-left p-2 border rounded flex items-center justify-between hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <span className="font-medium text-sm">#{s.protocolo}</span>
                      {s.solicitante?.nome_completo && (
                        <p className="text-xs text-slate-500">{s.solicitante.nome_completo}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={ui.className}>{ui.label}</Badge>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Truck className="w-4 h-4" /> Empréstimos ({results.emprestimos.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {results.emprestimos.length === 0 ? <p className="text-sm text-slate-500">Nenhum</p> : results.emprestimos.map((e) => (
                <button
                  type="button"
                  key={e.id}
                  onClick={() => navigate('/Solicitacoes')}
                  className="w-full text-left p-2 border rounded flex items-center justify-between hover:bg-slate-50 transition-colors"
                >
                  <div>
                    <p className="font-medium text-sm">{e.equipamento?.codigo_patrimonio || 'Equipamento'}</p>
                    <p className="text-xs text-slate-500">Sol. #{e.solicitacao?.protocolo || '—'}</p>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
