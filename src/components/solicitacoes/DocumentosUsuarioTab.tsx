import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Upload, FileText, CheckCircle, XCircle, ExternalLink } from 'lucide-react';
import { createDocumentoSignedUrl, useUploadDocumentosUsuario } from '@/hooks/useUploadDocumentosUsuario';
import { supabase } from '@/lib/supabase';
import { Textarea } from '@/components/ui/textarea';

interface DocumentosUsuarioTabProps {
  solicitanteId: string;
  solicitacaoId: string;
  isBackOffice: boolean;
  documentoIdentidadeUrl?: string | null;
  comprovanteResidenciaUrl?: string | null;
  urlDocumentoFoto?: string | null;
  urlComprovanteResidencia?: string | null;
  documentosAprovados?: boolean | null;
  motivoRejeicaoDocumentos?: string | null;
  onUpdateStatus?: () => void;
}

export function DocumentosUsuarioTab({
  solicitanteId,
  solicitacaoId,
  isBackOffice,
  documentoIdentidadeUrl,
  comprovanteResidenciaUrl,
  urlDocumentoFoto,
  urlComprovanteResidencia,
  documentosAprovados,
  motivoRejeicaoDocumentos,
  onUpdateStatus
}: DocumentosUsuarioTabProps) {
  const docIdentidade = documentoIdentidadeUrl || urlDocumentoFoto;
  const docResidencia = comprovanteResidenciaUrl || urlComprovanteResidencia;

  const { uploadDocumento, isUploading } = useUploadDocumentosUsuario();
  const { toast } = useToast();
  const [motivoRejeicao, setMotivoRejeicao] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [openingDoc, setOpeningDoc] = useState<'identidade' | 'residencia' | null>(null);

  const idUploadIdentidade = `upload-identidade-${solicitacaoId || solicitanteId}`;
  const idUploadResidencia = `upload-residencia-${solicitacaoId || solicitanteId}`;

  const handleOpenDocument = async (rawPathOrUrl: string, kind: 'identidade' | 'residencia') => {
    setOpeningDoc(kind);
    try {
      const signedUrl = await createDocumentoSignedUrl(rawPathOrUrl, 3600);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível abrir o documento',
        description: err?.message || 'Verifique suas permissões e tente novamente.',
      });
    } finally {
      setOpeningDoc(null);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, tipo: 'identidade' | 'residencia') => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      await uploadDocumento(file, tipo, solicitanteId);
      toast({ title: 'Documento enviado com sucesso!' });
      if (onUpdateStatus) onUpdateStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Erro ao enviar', description: err.message });
    } finally {
      e.target.value = '';
    }
  };

  const handleAprovar = async () => {
    if (!solicitanteId) return;
    setIsUpdating(true);
    try {
      const { error } = await supabase
        .from('usuarios')
        .update({ documentos_aprovados: true, motivo_rejeicao_documentos: null })
        .eq('id', solicitanteId);
      if (error) throw error;
      toast({ title: 'Documentos aprovados!' });
      if (onUpdateStatus) onUpdateStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRejeitar = async () => {
    if (!solicitanteId) return;
    if (!motivoRejeicao.trim()) {
      toast({ variant: 'destructive', title: 'Informe o motivo da rejeição' });
      return;
    }
    setIsUpdating(true);
    try {
      const { error: updateErr } = await supabase
        .from('usuarios')
        .update({ documentos_aprovados: false, motivo_rejeicao_documentos: motivoRejeicao.trim() })
        .eq('id', solicitanteId);
      if (updateErr) throw updateErr;

      // Notificar o usuário
      const { error: notifErr } = await supabase.from('notificacoes').insert({
        solicitacao_id: solicitacaoId,
        usuario_id: solicitanteId,
        tipo: 'boleto',
        titulo: 'Documentos Rejeitados',
        descricao: `Seus documentos foram rejeitados. Motivo: ${motivoRejeicao.trim()}`,
        lido: false,
      });
      if (notifErr) throw notifErr;

      toast({ title: 'Documentos rejeitados com sucesso.' });
      setMotivoRejeicao('');
      if (onUpdateStatus) onUpdateStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Alert */}
      {documentosAprovados === true && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-emerald-800">
          <CheckCircle className="w-5 h-5" />
          <span>Documentos Aprovados</span>
        </div>
      )}
      {documentosAprovados === false && motivoRejeicaoDocumentos && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2 text-red-800">
          <div className="flex items-center gap-2 font-semibold">
            <XCircle className="w-5 h-5" />
            <span>Documentos Rejeitados</span>
          </div>
          <p className="text-sm bg-white p-2 rounded border border-red-100">{motivoRejeicaoDocumentos}</p>
        </div>
      )}

      {/* Grid de Documentos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Identidade */}
        <div className="border border-slate-200 rounded-lg p-4">
          <h4 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-500" />
            Documento de Identidade
          </h4>
          {docIdentidade ? (
            <div className="space-y-3">
              <Button
                type="button"
                variant="link"
                className="p-0 h-auto text-blue-600 text-sm inline-flex items-center gap-1.5"
                onClick={() => handleOpenDocument(docIdentidade, 'identidade')}
                disabled={openingDoc === 'identidade'}
              >
                {openingDoc === 'identidade' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                Visualizar Arquivo Atual
              </Button>
              {(!documentosAprovados || isBackOffice) && (
                <div className="mt-2">
                  <input
                    type="file"
                    id={idUploadIdentidade}
                    className="hidden"
                    onChange={(e) => handleUpload(e, 'identidade')}
                    accept="image/*,.pdf"
                  />
                  <Button variant="outline" size="sm" onClick={() => document.getElementById(idUploadIdentidade)?.click()} disabled={isUploading}>
                    {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                    Substituir Documento
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-slate-500 mb-3">Nenhum documento enviado.</p>
              <input
                type="file"
                id={idUploadIdentidade}
                className="hidden"
                onChange={(e) => handleUpload(e, 'identidade')}
                accept="image/*,.pdf"
              />
              <Button onClick={() => document.getElementById(idUploadIdentidade)?.click()} disabled={isUploading}>
                {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                Enviar Documento
              </Button>
            </div>
          )}
        </div>

        {/* Residencia */}
        <div className="border border-slate-200 rounded-lg p-4">
          <h4 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-500" />
            Comprovante de Residência
          </h4>
          {docResidencia ? (
            <div className="space-y-3">
              <Button
                type="button"
                variant="link"
                className="p-0 h-auto text-blue-600 text-sm inline-flex items-center gap-1.5"
                onClick={() => handleOpenDocument(docResidencia, 'residencia')}
                disabled={openingDoc === 'residencia'}
              >
                {openingDoc === 'residencia' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                Visualizar Arquivo Atual
              </Button>
              {(!documentosAprovados || isBackOffice) && (
                <div className="mt-2">
                  <input
                    type="file"
                    id={idUploadResidencia}
                    className="hidden"
                    onChange={(e) => handleUpload(e, 'residencia')}
                    accept="image/*,.pdf"
                  />
                  <Button variant="outline" size="sm" onClick={() => document.getElementById(idUploadResidencia)?.click()} disabled={isUploading}>
                    {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                    Substituir Comprovante
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-slate-500 mb-3">Nenhum comprovante enviado.</p>
              <input
                type="file"
                id={idUploadResidencia}
                className="hidden"
                onChange={(e) => handleUpload(e, 'residencia')}
                accept="image/*,.pdf"
              />
              <Button onClick={() => document.getElementById(idUploadResidencia)?.click()} disabled={isUploading}>
                {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
                Enviar Comprovante
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Ações do Backoffice */}
      {isBackOffice && !documentosAprovados && (
        <div className="border-t pt-4 mt-6">
          <h4 className="font-semibold text-slate-800 mb-4">Ações de Aprovação</h4>
          <div className="space-y-4 max-w-lg">
            <div className="flex gap-4">
              <Button 
                onClick={handleAprovar} 
                disabled={!docIdentidade || !docResidencia || isUpdating}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                {isUpdating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                Aprovar Documentos
              </Button>
            </div>
            
            <div className="space-y-2 pt-4 border-t border-slate-100">
              <h5 className="text-sm font-medium text-slate-700">Rejeitar Documentos</h5>
              <Textarea
                placeholder="Informe o motivo da rejeição..."
                value={motivoRejeicao}
                onChange={(e) => setMotivoRejeicao(e.target.value)}
              />
              <Button 
                variant="destructive" 
                onClick={handleRejeitar}
                disabled={isUpdating || !motivoRejeicao.trim() || (!docIdentidade && !docResidencia)}
              >
                {isUpdating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <XCircle className="w-4 h-4 mr-2" />}
                Rejeitar Documentos
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
