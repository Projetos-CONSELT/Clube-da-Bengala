export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string;
          papel: Database['public']['Enums']['user_role'];
          nome_completo: string;
          cpf: string | null;
          whatsapp: string | null;
          email: string | null;
          rua: string | null;
          numero: string | null;
          complemento: string | null;
          bairro: string | null;
          cidade: string | null;
          estado: string | null;
          cep: string | null;
          is_inadimplente: boolean;
          is_negativado: boolean | null;
          aprovado: boolean;
          created_at: string | null;
          solicitacao_papel: string | null;
          nucleo_id: string | null;
          pode_criar_nucleos: boolean | null;
          documento_identidade_url: string | null;
          comprovante_residencia_url: string | null;
          documentos_aprovados: boolean | null;
          motivo_rejeicao_documentos: string | null;
          data_nascimento: string | null;
        };
        Insert: {
          id: string;
          papel?: Database['public']['Enums']['user_role'];
          nome_completo: string;
          cpf?: string | null;
          whatsapp?: string | null;
          email?: string | null;
          rua?: string | null;
          numero?: string | null;
          complemento?: string | null;
          bairro?: string | null;
          cidade?: string | null;
          estado?: string | null;
          cep?: string | null;
          is_inadimplente?: boolean;
          is_negativado?: boolean | null;
          aprovado?: boolean;
          created_at?: string | null;
          solicitacao_papel?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
          documento_identidade_url?: string | null;
          comprovante_residencia_url?: string | null;
          documentos_aprovados?: boolean | null;
          motivo_rejeicao_documentos?: string | null;
          data_nascimento?: string | null;
        };
        Update: {
          id?: string;
          papel?: Database['public']['Enums']['user_role'];
          nome_completo?: string;
          cpf?: string | null;
          whatsapp?: string | null;
          email?: string | null;
          rua?: string | null;
          numero?: string | null;
          complemento?: string | null;
          bairro?: string | null;
          cidade?: string | null;
          estado?: string | null;
          cep?: string | null;
          is_inadimplente?: boolean;
          is_negativado?: boolean | null;
          aprovado?: boolean;
          created_at?: string | null;
          solicitacao_papel?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
          documento_identidade_url?: string | null;
          comprovante_residencia_url?: string | null;
          documentos_aprovados?: boolean | null;
          motivo_rejeicao_documentos?: string | null;
          data_nascimento?: string | null;
        };
        Relationships: [];
      };
      configuracoes_sistema: {
        Row: {
          id: string;
          chave: string;
          valor: Json;
          descricao: string | null;
          updated_at: string | null;
          nucleo_id: string | null;
        };
        Insert: {
          id?: string;
          chave: string;
          valor?: Json;
          descricao?: string | null;
          updated_at?: string | null;
          nucleo_id?: string | null;
        };
        Update: {
          id?: string;
          chave?: string;
          valor?: Json;
          descricao?: string | null;
          updated_at?: string | null;
          nucleo_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'configuracoes_sistema_nucleo_id_fkey';
            columns: ['nucleo_id'];
            isOneToOne: false;
            referencedRelation: 'nucleos';
            referencedColumns: ['id'];
          }
        ];
      };
      nucleos: {
        Row: {
          id: string;
          nome: string;
          cep: string | null;
          estado: string | null;
          cidade: string | null;
          bairro: string | null;
          rua: string | null;
          numero: string | null;
          complemento: string | null;
          endereco: string | null;
          latitude: number | null;
          longitude: number | null;
          gerente_id: string | null;
          is_ativo: boolean | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          cep?: string | null;
          estado?: string | null;
          cidade?: string | null;
          bairro?: string | null;
          rua?: string | null;
          numero?: string | null;
          complemento?: string | null;
          endereco?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          gerente_id?: string | null;
          is_ativo?: boolean | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          nome?: string;
          cep?: string | null;
          estado?: string | null;
          cidade?: string | null;
          bairro?: string | null;
          rua?: string | null;
          numero?: string | null;
          complemento?: string | null;
          endereco?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          gerente_id?: string | null;
          is_ativo?: boolean | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'nucleos_gerente_id_fkey';
            columns: ['gerente_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      doacoes_pendentes: {
        Row: {
          id: string;
          nome_doador: string;
          cpf: string;
          contato_doador: string | null;
          data_nascimento: string;
          item_doado: string;
          imagem_url: string;
          status: string;
          nucleo_id: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          nome_doador: string;
          cpf: string;
          contato_doador?: string | null;
          data_nascimento: string;
          item_doado: string;
          imagem_url: string;
          status?: string;
          nucleo_id?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          nome_doador?: string;
          cpf?: string;
          contato_doador?: string | null;
          data_nascimento?: string;
          item_doado?: string;
          imagem_url?: string;
          status?: string;
          nucleo_id?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'doacoes_pendentes_nucleo_id_fkey';
            columns: ['nucleo_id'];
            isOneToOne: false;
            referencedRelation: 'nucleos';
            referencedColumns: ['id'];
          }
        ];
      };
      beneficiarios: {
        Row: {
          id: string;
          solicitante_id: string;
          nome_completo: string;
          cpf: string;
          altura_cm: number | null;
          peso_kg: number | null;
          tamanho_calcado: number | null;
          data_nascimento: string | null;
          created_at: string | null;
          nucleo_id: string | null;
        };
        Insert: {
          id?: string;
          solicitante_id: string;
          nome_completo: string;
          cpf: string;
          altura_cm?: number | null;
          peso_kg?: number | null;
          tamanho_calcado?: number | null;
          data_nascimento?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
        };
        Update: {
          id?: string;
          solicitante_id?: string;
          nome_completo?: string;
          cpf?: string;
          altura_cm?: number | null;
          peso_kg?: number | null;
          tamanho_calcado?: number | null;
          data_nascimento?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'beneficiarios_solicitante_id_fkey';
            columns: ['solicitante_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      tipos_equipamento: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          schema_especificacoes: Json;
          limite_renovacoes: number | null;
          imagem_ilustrativa_url: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          schema_especificacoes?: Json;
          limite_renovacoes?: number | null;
          imagem_ilustrativa_url?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          nome?: string;
          descricao?: string | null;
          schema_especificacoes?: Json;
          limite_renovacoes?: number | null;
          imagem_ilustrativa_url?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      caracteristicas_equipamento: {
        Row: {
          id: string;
          tipo_equipamento_id: string;
          nome: string;
          criado_em: string | null;
        };
        Insert: {
          id?: string;
          tipo_equipamento_id: string;
          nome: string;
          criado_em?: string | null;
        };
        Update: {
          id?: string;
          tipo_equipamento_id?: string;
          nome?: string;
          criado_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'caracteristicas_equipamento_tipo_equipamento_id_fkey';
            columns: ['tipo_equipamento_id'];
            isOneToOne: false;
            referencedRelation: 'tipos_equipamento';
            referencedColumns: ['id'];
          }
        ];
      };
      valores_caracteristica: {
        Row: {
          id: string;
          caracteristica_id: string;
          valor: string;
          ordem: number | null;
        };
        Insert: {
          id?: string;
          caracteristica_id: string;
          valor: string;
          ordem?: number | null;
        };
        Update: {
          id?: string;
          caracteristica_id?: string;
          valor?: string;
          ordem?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'valores_caracteristica_caracteristica_id_fkey';
            columns: ['caracteristica_id'];
            isOneToOne: false;
            referencedRelation: 'caracteristicas_equipamento';
            referencedColumns: ['id'];
          }
        ];
      };
      equipamentos: {
        Row: {
          id: string;
          codigo_patrimonio: string;
          tipo_id: string;
          status: Database['public']['Enums']['status_equipamento'];
          estado_conservacao: string | null;
          atributos_especificos: Json;
          doador_id: string | null;
          created_at: string | null;
          nucleo_id: string | null;
          pode_criar_nucleos: boolean | null;
        };
        Insert: {
          id?: string;
          codigo_patrimonio: string;
          tipo_id: string;
          status?: Database['public']['Enums']['status_equipamento'];
          estado_conservacao?: string | null;
          atributos_especificos?: Json;
          doador_id?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
        };
        Update: {
          id?: string;
          codigo_patrimonio?: string;
          tipo_id?: string;
          status?: Database['public']['Enums']['status_equipamento'];
          estado_conservacao?: string | null;
          atributos_especificos?: Json;
          doador_id?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: 'equipamentos_tipo_id_fkey';
            columns: ['tipo_id'];
            isOneToOne: false;
            referencedRelation: 'tipos_equipamento';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'equipamentos_doador_id_fkey';
            columns: ['doador_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      solicitacoes: {
        Row: {
          id: string;
          protocolo: string;
          solicitante_id: string;
          beneficiario_id: string | null;
          tipo_equipamento_id: string;
          equipamento_reservado_id: string | null;
          status: Database['public']['Enums']['status_solicitacao'];
          tempo_estimado_meses: number | null;
          motivo_solicitacao: string | null;
          como_conheceu: string | null;
          motivo_recusa: string | null;
          updated_at: string | null;
          terceiro_retirada_nome: string | null;
          terceiro_retirada_cpf: string | null;
          observacoes_solicitante?: string | null;
          prazo_limite_retirada: string | null;
          prazo_retirada: string | null;
          data_retirada_realizada: string | null;
          link_boleto_ressarcimento: string | null;
          valor_boleto_ressarcimento: number | null;
          prazo_vencimento_boleto: string | null;
          texto_notificacao_boleto: string | null;
          pagamento_ressarcimento_realizado: boolean | null;
          data_pagamento_ressarcimento: string | null;
          created_at: string | null;
          nucleo_id: string | null;
          pode_criar_nucleos: boolean | null;
          caracteristicas_solicitadas: Json | null;
        };
        Insert: {
          id?: string;
          protocolo: string;
          solicitante_id: string;
          beneficiario_id?: string | null;
          tipo_equipamento_id: string;
          equipamento_reservado_id?: string | null;
          status?: Database['public']['Enums']['status_solicitacao'];
          tempo_estimado_meses?: number | null;
          motivo_solicitacao?: string | null;
          como_conheceu?: string | null;
          motivo_recusa?: string | null;
          updated_at?: string | null;
          terceiro_retirada_nome?: string | null;
          terceiro_retirada_cpf?: string | null;
          observacoes_solicitante?: string | null;
          prazo_limite_retirada?: string | null;
          prazo_retirada?: string | null;
          data_retirada_realizada?: string | null;
          link_boleto_ressarcimento?: string | null;
          valor_boleto_ressarcimento?: number | null;
          prazo_vencimento_boleto?: string | null;
          texto_notificacao_boleto?: string | null;
          pagamento_ressarcimento_realizado?: boolean | null;
          data_pagamento_ressarcimento?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
          caracteristicas_solicitadas?: Json | null;
        };
        Update: {
          id?: string;
          protocolo?: string;
          solicitante_id?: string;
          beneficiario_id?: string | null;
          tipo_equipamento_id?: string;
          equipamento_reservado_id?: string | null;
          status?: Database['public']['Enums']['status_solicitacao'];
          tempo_estimado_meses?: number | null;
          motivo_solicitacao?: string | null;
          como_conheceu?: string | null;
          motivo_recusa?: string | null;
          updated_at?: string | null;
          terceiro_retirada_nome?: string | null;
          terceiro_retirada_cpf?: string | null;
          observacoes_solicitante?: string | null;
          prazo_limite_retirada?: string | null;
          prazo_retirada?: string | null;
          data_retirada_realizada?: string | null;
          link_boleto_ressarcimento?: string | null;
          valor_boleto_ressarcimento?: number | null;
          prazo_vencimento_boleto?: string | null;
          texto_notificacao_boleto?: string | null;
          pagamento_ressarcimento_realizado?: boolean | null;
          data_pagamento_ressarcimento?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
          caracteristicas_solicitadas?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'solicitacoes_solicitante_id_fkey';
            columns: ['solicitante_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'solicitacoes_beneficiario_id_fkey';
            columns: ['beneficiario_id'];
            isOneToOne: false;
            referencedRelation: 'beneficiarios';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'solicitacoes_tipo_equipamento_id_fkey';
            columns: ['tipo_equipamento_id'];
            isOneToOne: false;
            referencedRelation: 'tipos_equipamento';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'solicitacoes_equipamento_reservado_id_fkey';
            columns: ['equipamento_reservado_id'];
            isOneToOne: false;
            referencedRelation: 'equipamentos';
            referencedColumns: ['id'];
          },
        ];
      };
      documentos_solicitacao: {
        Row: {
          id: string;
          solicitacao_id: string;
          tipo_documento: Database['public']['Enums']['tipo_documento'];
          url_arquivo: string;
          status: Database['public']['Enums']['status_documento'];
          motivo_rejeicao: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          tipo_documento: Database['public']['Enums']['tipo_documento'];
          url_arquivo: string;
          status?: Database['public']['Enums']['status_documento'];
          motivo_rejeicao?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          tipo_documento?: Database['public']['Enums']['tipo_documento'];
          url_arquivo?: string;
          status?: Database['public']['Enums']['status_documento'];
          motivo_rejeicao?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'documentos_solicitacao_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
        ];
      };
      emprestimos: {
        Row: {
          id: string;
          solicitacao_id: string;
          equipamento_id: string;
          data_retirada: string;
          data_prevista_devolucao: string | null;
          data_devolucao_realizada: string | null;
          renovacoes_realizadas: number;
          recibo_texto_customizado: string | null;
          created_at: string | null;
          nucleo_id: string | null;
          pode_criar_nucleos: boolean | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          equipamento_id: string;
          data_retirada: string;
          data_prevista_devolucao?: string | null;
          data_devolucao_realizada?: string | null;
          renovacoes_realizadas?: number;
          recibo_texto_customizado?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          equipamento_id?: string;
          data_retirada?: string;
          data_prevista_devolucao?: string | null;
          data_devolucao_realizada?: string | null;
          renovacoes_realizadas?: number;
          recibo_texto_customizado?: string | null;
          created_at?: string | null;
          nucleo_id?: string | null;
          pode_criar_nucleos?: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: 'emprestimos_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'emprestimos_equipamento_id_fkey';
            columns: ['equipamento_id'];
            isOneToOne: false;
            referencedRelation: 'equipamentos';
            referencedColumns: ['id'];
          },
        ];
      };
      recibos_pagamento: {
        Row: {
          id: string;
          solicitacao_id: string;
          solicitante_id: string;
          nome_completo: string;
          cpf: string;
          descricao_equipamento: string;
          valor_pago: number;
          texto_customizado: string | null;
          data_emissao: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          solicitante_id: string;
          nome_completo: string;
          cpf: string;
          descricao_equipamento: string;
          valor_pago: number;
          texto_customizado?: string | null;
          data_emissao?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          solicitante_id?: string;
          nome_completo?: string;
          cpf?: string;
          descricao_equipamento?: string;
          valor_pago?: number;
          texto_customizado?: string | null;
          data_emissao?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recibos_pagamento_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recibos_pagamento_solicitante_id_fkey';
            columns: ['solicitante_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      imagens_retirada: {
        Row: {
          id: string;
          solicitacao_id: string;
          url_imagem: string;
          descricao: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          url_imagem: string;
          descricao?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          url_imagem?: string;
          descricao?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'imagens_retirada_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
        ];
      };
      imagens_devolucao: {
        Row: {
          id: string;
          solicitacao_id: string;
          url_imagem: string;
          descricao: string | null;
          estado_conservacao: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          url_imagem: string;
          descricao?: string | null;
          estado_conservacao?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          url_imagem?: string;
          descricao?: string | null;
          estado_conservacao?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'imagens_devolucao_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
        ];
      };
      notificacoes: {
        Row: {
          id: string;
          solicitacao_id: string;
          usuario_id: string;
          tipo: 'boleto' | 'pagamento' | 'inadimplencia' | 'retirada' | 'devolucao';
          titulo: string;
          descricao: string | null;
          lido: boolean;
          link_acao: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          solicitacao_id: string;
          usuario_id: string;
          tipo: 'boleto' | 'pagamento' | 'inadimplencia' | 'retirada' | 'devolucao';
          titulo: string;
          descricao?: string | null;
          lido?: boolean;
          link_acao?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          solicitacao_id?: string;
          usuario_id?: string;
          tipo?: 'boleto' | 'pagamento' | 'inadimplencia' | 'retirada' | 'devolucao';
          titulo?: string;
          descricao?: string | null;
          lido?: boolean;
          link_acao?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notificacoes_solicitacao_id_fkey';
            columns: ['solicitacao_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notificacoes_usuario_id_fkey';
            columns: ['usuario_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          request_id: string;
          user_id: string;
          action_type:
            | 'CREATED'
            | 'STATUS_CHANGED'
            | 'MESSAGE_SENT'
            | 'FILE_UPLOADED'
            | 'FILE_REMOVED'
            | 'PAYMENT_APPROVED'
            | 'UPDATED'
            | 'DELETED'
            | 'TRANSFER'
            | 'RENOVACAO_SOLICITADA';
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          user_id: string;
          action_type:
            | 'CREATED'
            | 'STATUS_CHANGED'
            | 'MESSAGE_SENT'
            | 'FILE_UPLOADED'
            | 'FILE_REMOVED'
            | 'PAYMENT_APPROVED'
            | 'UPDATED'
            | 'DELETED'
            | 'TRANSFER'
            | 'RENOVACAO_SOLICITADA';
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          user_id?: string;
          action_type?:
            | 'CREATED'
            | 'STATUS_CHANGED'
            | 'MESSAGE_SENT'
            | 'FILE_UPLOADED'
            | 'FILE_REMOVED'
            | 'PAYMENT_APPROVED'
            | 'UPDATED'
            | 'DELETED'
            | 'TRANSFER'
            | 'RENOVACAO_SOLICITADA';
          details?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'solicitacoes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      configuracoes: {
        Row: {
          id: number;
          nucleo_id?: string | null;
          dias_maximos: number;
          limites_por_tipo: Json;
          bloquear_inadimplentes: boolean;
          termos_uso: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: number;
          nucleo_id?: string | null;
          dias_maximos?: number;
          limites_por_tipo?: Json;
          bloquear_inadimplentes?: boolean;
          termos_uso?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: number;
          nucleo_id?: string | null;
          dias_maximos?: number;
          limites_por_tipo?: Json;
          bloquear_inadimplentes?: boolean;
          termos_uso?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      configuracoes_financeiras: {
        Row: {
          id: string;
          nucleo_id: string | null;
          gateway_provider: string | null;
          gateway_api_key: string | null;
          gateway_environment: string | null;
          gateway_default_value: number | null;
          texto_padrao_recibo: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          nucleo_id?: string | null;
          gateway_provider?: string | null;
          gateway_api_key?: string | null;
          gateway_environment?: string | null;
          gateway_default_value?: number | null;
          texto_padrao_recibo?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          nucleo_id?: string | null;
          gateway_provider?: string | null;
          gateway_api_key?: string | null;
          gateway_environment?: string | null;
          gateway_default_value?: number | null;
          texto_padrao_recibo?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      colaboradores: {
        Row: {
          id: string;
          nome_completo: string;
          cpf: string | null;
          email: string | null;
          whatsapp: string | null;
          cep: string | null;
          endereco_completo: string | null;
          nucleo_id: string | null;
          modalidades: string[] | null;
          aceitou_termo: boolean;
          data_aceite_termo: string | null;
          latitude: number | null;
          longitude: number | null;
          is_ativo: boolean;
          motivo_desativacao?: string | null;
          criado_em?: string | null;
          created_at?: string | null;
        };
        Insert: {
          id?: string;
          nome_completo: string;
          cpf?: string | null;
          email?: string | null;
          whatsapp?: string | null;
          cep?: string | null;
          endereco_completo?: string | null;
          nucleo_id?: string | null;
          modalidades?: string[] | null;
          aceitou_termo?: boolean;
          data_aceite_termo?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_ativo?: boolean;
          motivo_desativacao?: string | null;
          criado_em?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          nome_completo?: string;
          cpf?: string | null;
          email?: string | null;
          whatsapp?: string | null;
          cep?: string | null;
          endereco_completo?: string | null;
          nucleo_id?: string | null;
          modalidades?: string[] | null;
          aceitou_termo?: boolean;
          data_aceite_termo?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_ativo?: boolean;
          motivo_desativacao?: string | null;
          criado_em?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      registrar_auditoria: {
        Args: {
          p_request_id: string;
          p_user_id: string;
          p_action_type: string;
          p_details?: Json;
        };
        Returns: Database['public']['Tables']['audit_logs']['Row'];
      };
      renovar_emprestimo: {
        Args: {
          p_emprestimo_id: string;
          p_dias_adicionais: number;
        };
        Returns: Json;
      };
      obter_detalhes_cobranca: {
        Args: {
          p_solicitacao_id: string;
          p_cpf: string;
        };
        Returns: Json[];
      };
      get_email_by_cpf: {
        Args: { p_cpf: string };
        Returns: string | null;
      };
      transferir_solicitacao: {
        Args: { p_solicitacao_id: string; p_novo_nucleo_id: string; p_motivo?: string };
        Returns: boolean;
      };
      buscar_nucleos_proximos: {
        Args: { user_lat: number; user_lon: number; raio_km?: number };
        Returns: Json[];
      };
      confirmar_pagamento_fatura: {
        Args: {
          p_solicitacao_id: string;
          p_cpf: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      user_role: 'ceo' | 'gerente' | 'atendente' | 'solicitante';
      status_equipamento:
        | 'disponivel'
        | 'reservado'
        | 'emprestado'
        | 'manutencao'
        | 'vendido'
        | 'extraviado';
      status_solicitacao:
        | 'triagem'
        | 'aguardando_documentacao'
        | 'aguardando_retirada'
        | 'equipamento_emprestado'
        | 'em_devolucao'
        | 'inadimplente'
        | 'em_cobranca'
        | 'encerrada';
      status_documento: 'pendente' | 'aprovado' | 'reprovado';
      tipo_documento: 'RG_FRENTE' | 'COMPROVANTE_RESIDENCIA';
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Usuario = Database['public']['Tables']['usuarios']['Row'];
export type UsuarioInsert = Database['public']['Tables']['usuarios']['Insert'];
export type UsuarioUpdate = Database['public']['Tables']['usuarios']['Update'];
export type UserRole = Database['public']['Enums']['user_role'];
export type StatusEquipamento = Database['public']['Enums']['status_equipamento'];
export type StatusSolicitacao = Database['public']['Enums']['status_solicitacao'];
export type StatusDocumento = Database['public']['Enums']['status_documento'];
export type TipoDocumento = Database['public']['Enums']['tipo_documento'];

export type Beneficiario = Database['public']['Tables']['beneficiarios']['Row'];
export type BeneficiarioInsert = Database['public']['Tables']['beneficiarios']['Insert'];
export type BeneficiarioUpdate = Database['public']['Tables']['beneficiarios']['Update'];
export type TipoEquipamento = Database['public']['Tables']['tipos_equipamento']['Row'];
export type TipoEquipamentoInsert = Database['public']['Tables']['tipos_equipamento']['Insert'];
export type TipoEquipamentoUpdate = Database['public']['Tables']['tipos_equipamento']['Update'];
export type Equipamento = Database['public']['Tables']['equipamentos']['Row'];
export type EquipamentoInsert = Database['public']['Tables']['equipamentos']['Insert'];
export type EquipamentoUpdate = Database['public']['Tables']['equipamentos']['Update'];
export type Solicitacao = Database['public']['Tables']['solicitacoes']['Row'];
export type SolicitacaoInsert = Database['public']['Tables']['solicitacoes']['Insert'];
export type SolicitacaoUpdate = Database['public']['Tables']['solicitacoes']['Update'];
export type DocumentoSolicitacao = Database['public']['Tables']['documentos_solicitacao']['Row'];
export type Emprestimo = Database['public']['Tables']['emprestimos']['Row'];
export type EmprestimoInsert = Database['public']['Tables']['emprestimos']['Insert'];
export type EmprestimoUpdate = Database['public']['Tables']['emprestimos']['Update'];

export type ReciboPagamento = Database['public']['Tables']['recibos_pagamento']['Row'];
export type ReciboPagamentoInsert = Database['public']['Tables']['recibos_pagamento']['Insert'];
export type ReciboPagamentoUpdate = Database['public']['Tables']['recibos_pagamento']['Update'];

export type ImagemRetirada = Database['public']['Tables']['imagens_retirada']['Row'];
export type ImagemRetiradaInsert = Database['public']['Tables']['imagens_retirada']['Insert'];
export type ImagemRetiradaUpdate = Database['public']['Tables']['imagens_retirada']['Update'];

export type ImagemDevolucao = Database['public']['Tables']['imagens_devolucao']['Row'];
export type ImagemDevolucaoInsert = Database['public']['Tables']['imagens_devolucao']['Insert'];
export type ImagemDevolucaoUpdate = Database['public']['Tables']['imagens_devolucao']['Update'];

export type Nucleo = Database['public']['Tables']['nucleos']['Row'];
export type NucleoInsert = Database['public']['Tables']['nucleos']['Insert'];
export type NucleoUpdate = Database['public']['Tables']['nucleos']['Update'];

export type Notificacao = Database['public']['Tables']['notificacoes']['Row'];
export type NotificacaoInsert = Database['public']['Tables']['notificacoes']['Insert'];
export type NotificacaoUpdate = Database['public']['Tables']['notificacoes']['Update'];

export type AuditLog = Database['public']['Tables']['audit_logs']['Row'];
export type AuditLogInsert = Database['public']['Tables']['audit_logs']['Insert'];
export type AuditLogUpdate = Database['public']['Tables']['audit_logs']['Update'];
export type AuditLogActionType = AuditLog['action_type'];

export type Configuracao = Database['public']['Tables']['configuracoes']['Row'];
export type ConfiguracaoInsert = Database['public']['Tables']['configuracoes']['Insert'];
export type ConfiguracaoUpdate = Database['public']['Tables']['configuracoes']['Update'];

export type Colaborador = Database['public']['Tables']['colaboradores']['Row'];
export type ColaboradorInsert = Database['public']['Tables']['colaboradores']['Insert'];
export type ColaboradorUpdate = Database['public']['Tables']['colaboradores']['Update'];



export type CaracteristicaEquipamentoRow = Database['public']['Tables']['caracteristicas_equipamento']['Row'];
export type CaracteristicaEquipamentoInsert = Database['public']['Tables']['caracteristicas_equipamento']['Insert'];
export type CaracteristicaEquipamentoUpdate = Database['public']['Tables']['caracteristicas_equipamento']['Update'];

export type ValorCaracteristicaRow = Database['public']['Tables']['valores_caracteristica']['Row'];
export type ValorCaracteristicaInsert = Database['public']['Tables']['valores_caracteristica']['Insert'];
export type ValorCaracteristicaUpdate = Database['public']['Tables']['valores_caracteristica']['Update'];
