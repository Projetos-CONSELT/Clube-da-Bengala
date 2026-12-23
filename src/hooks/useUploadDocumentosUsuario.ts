import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ui/use-toast';

const BUCKET_DOCUMENTOS = 'documentos-usuarios';

export interface UploadDocumentoResult {
  path: string;
  url: string;
}

/**
 * Extrai o caminho interno do objeto no bucket privado `documentos-usuarios`,
 * mantendo retrocompatibilidade com registros legados que salvaram URL pública.
 */
export function extractDocumentoStoragePath(value: string): string {
  const trimmed = value.trim();
  const markers = [
    `/storage/v1/object/public/${BUCKET_DOCUMENTOS}/`,
    `/storage/v1/object/sign/${BUCKET_DOCUMENTOS}/`,
    `/storage/v1/object/authenticated/${BUCKET_DOCUMENTOS}/`,
  ];
  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      return decodeURIComponent(trimmed.slice(idx + marker.length).split('?')[0]);
    }
  }
  return trimmed.replace(/^\/+/, '');
}

/**
 * Gera uma URL assinada temporária (1 hora) para visualização segura de documento privado (F-06 / AUD-030).
 */
export async function createDocumentoSignedUrl(pathOrUrl: string, expiresInSeconds = 3600): Promise<string> {
  const storagePath = extractDocumentoStoragePath(pathOrUrl);
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Não foi possível gerar o link seguro do documento.');
  }
  return data.signedUrl;
}

export function useUploadDocumentosUsuario() {
  const [isUploading, setIsUploading] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const uploadDocumento = async (
    file: File,
    type: 'identidade' | 'residencia',
    userId?: string
  ): Promise<UploadDocumentoResult> => {
    setIsUploading(true);
    try {
      const targetUserId = userId || user?.id;
      if (!targetUserId) {
        throw new Error('Usuário não identificado para upload de documento.');
      }

      const cleanType = type === 'identidade' ? 'rg' : 'residencia';
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const timestamp = new Date().getTime();
      const fileName = `${cleanType}_${timestamp}.${fileExt}`;
      const filePath = `${targetUserId}/${fileName}`;

      // 1. Upload para o bucket privado documentos-usuarios
      const { error: uploadError } = await supabase.storage
        .from(BUCKET_DOCUMENTOS)
        .upload(filePath, file, {
          upsert: true,
          contentType: file.type || undefined,
        });

      if (uploadError) {
        throw new Error(`Falha no upload do documento: ${uploadError.message}`);
      }

      // 2. Gera URL assinada temporária para uso imediato em UI (bucket privado)
      const { data: signedData } = await supabase.storage
        .from(BUCKET_DOCUMENTOS)
        .createSignedUrl(filePath, 3600);

      // 3. Persiste o path interno na tabela usuarios (e limpa motivo de rejeição ao reenviar)
      if (user?.id) {
        const updatePayload: Record<string, string | null> =
          type === 'identidade'
            ? {
                documento_identidade_url: filePath,
                url_documento_foto: filePath,
                motivo_rejeicao_documentos: null,
              }
            : {
                comprovante_residencia_url: filePath,
                url_comprovante_residencia: filePath,
                motivo_rejeicao_documentos: null,
              };

        const { error: updateError } = await supabase
          .from('usuarios')
          .update(updatePayload as never)
          .eq('id', targetUserId);

        if (updateError) {
          throw new Error(`Arquivo enviado, mas falhou ao vincular ao perfil: ${updateError.message}`);
        }
      }

      return {
        path: filePath,
        url: signedData?.signedUrl || filePath,
      };
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Erro no upload de documentos',
        description: error.message || 'Ocorreu um erro ao enviar o documento.',
      });
      throw error;
    } finally {
      setIsUploading(false);
    }
  };

  return { uploadDocumento, isUploading };
}
