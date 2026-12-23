import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/AuthContext';
import type { ColaboradorInsert, ColaboradorUpdate } from '@/types/database.types';
import { isBackOfficeRole } from '@/types/domain';
import { useCeoContext } from '@/lib/CeoContext';

export const COLABORADORES_KEY = ['colaboradores'] as const;
export const COLABORADORES_ATIVOS_KEY = ['colaboradores_ativos'] as const;

export function useColaboradoresQuery() {
  const { isAuthenticated, role } = useAuth();
  const { selectedNucleusId } = useCeoContext();
  return useQuery({
    queryKey: [...COLABORADORES_KEY, selectedNucleusId],
    enabled: isAuthenticated && isBackOfficeRole(role),
    queryFn: async () => {
      let q = supabase
        .from('colaboradores')
        .select('*');
        
      if (selectedNucleusId) {
        q = q.eq('nucleo_id', selectedNucleusId);
      }
      
      const { data, error } = await q;
      if (error) {
        console.error('[colaboradores] Erro ao buscar colaboradores:', error);
        throw error;
      }
      return data ?? [];
    },
  });
}

export function useVoluntariosQuery() {
  const { isAuthenticated, role } = useAuth();
  const { selectedNucleusId } = useCeoContext();
  return useQuery({
    queryKey: [...COLABORADORES_KEY, 'voluntarios', selectedNucleusId],
    enabled: isAuthenticated && isBackOfficeRole(role),
    queryFn: async () => {
      let q = supabase
        .from('colaboradores')
        .select('*');
        
      if (selectedNucleusId) {
        q = q.eq('nucleo_id', selectedNucleusId);
      }
      
      const { data, error } = await q;
      if (error) {
        console.error('[voluntarios] Erro ao buscar voluntarios:', error);
        throw error;
      }
      return data ?? [];
    },
  });
}

export function useAtivosColaboradoresQuery(nucleoId?: string | null) {
  return useQuery({
    queryKey: [...COLABORADORES_ATIVOS_KEY, nucleoId ?? 'all'],
    queryFn: async () => {
      let q = supabase
        .from('colaboradores')
        .select('*')
        .eq('is_ativo', true);
      if (nucleoId) {
        q = q.eq('nucleo_id', nucleoId);
      }
      const { data, error } = await q;
      if (error) {
        console.error('[colaboradores_ativos] Erro ao buscar colaboradores ativos:', error);
        throw error;
      }
      return data ?? [];
    },
  });
}

export function useUpdateColaborador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ColaboradorUpdate }) => {
      const { data, error } = await supabase
        .from('colaboradores')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COLABORADORES_KEY });
      void qc.invalidateQueries({ queryKey: COLABORADORES_ATIVOS_KEY });
      void qc.invalidateQueries({ queryKey: ['colaboradores'] });
      void qc.invalidateQueries({ queryKey: ['colaboradores_ativos'] });
    },
  });
}

export function useCreateColaborador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (colaborador: Omit<ColaboradorInsert, 'id'>) => {
      const id = window.crypto.randomUUID();
      const payload: ColaboradorInsert = {
        ...colaborador,
        id,
        // F-01: Novos cadastros públicos entram pendentes (is_ativo: false) para triagem
        is_ativo: colaborador.is_ativo !== undefined ? colaborador.is_ativo : false,
      };
      
      // Se aceitou termo, registramos a data
      if (payload.aceitou_termo && !payload.data_aceite_termo) {
        payload.data_aceite_termo = new Date().toISOString();
      }

      // Sem .select().single() para evitar erro 42501 em inserção pública anônima (F-01)
      const { error } = await supabase
        .from('colaboradores')
        .insert(payload);
      if (error) throw error;
      return payload;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COLABORADORES_KEY });
      void qc.invalidateQueries({ queryKey: COLABORADORES_ATIVOS_KEY });
      void qc.invalidateQueries({ queryKey: ['voluntarios_pendentes_triagem'] });
    },
  });
}

export function useDeleteColaborador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('colaboradores')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COLABORADORES_KEY });
      void qc.invalidateQueries({ queryKey: COLABORADORES_ATIVOS_KEY });
      void qc.invalidateQueries({ queryKey: ['colaboradores'] });
      void qc.invalidateQueries({ queryKey: ['colaboradores_ativos'] });
    },
  });
}
