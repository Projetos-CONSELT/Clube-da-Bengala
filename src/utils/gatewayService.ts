/**
 * Clube da Bengala — Serviço de Faturamento Manual (Ressarcimento)
 * Fluxo oficial: emissão e baixa manual pela gestão (F-16: sem chamadas diretas a gateways ou chaves no client).
 * Desenvolvido por: CONSELT (https://github.com/Projetos-CONSELT)
 * Licença: Licença Proprietária CONSELT
 */

export interface CobrancaRequest {
  solicitacaoId: string;
  nomeCliente: string;
  cpfCliente: string;
  emailCliente: string;
  valor: number;
  prazoVencimento: Date;
  provedor?: 'manual';
}

export interface CobrancaResponse {
  linkBoleto: string;
  valorBoleto: number;
  prazoVencimento: Date;
  provedorUsed: 'manual';
  apiSuccess: boolean;
}

export const ENTIDADE_EMISSORA = {
  nome: 'ASSUME - Clube da Bengala',
  razaoSocial: 'ASSUME - Associação de Apoio à Mobilidade e Equipamentos Especiais',
  instrucoes: 'Recebimento autorizado exclusivamente para ASSUME - Clube da Bengala.',
};

/**
 * Gera os dados de fatura para o fluxo oficial de ressarcimento manual (sem gateway externo no client).
 */
export async function gerarCobrancaGateway(req: CobrancaRequest): Promise<CobrancaResponse> {
  const appBaseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    linkBoleto: `${appBaseUrl}/fatura/${req.solicitacaoId}`,
    valorBoleto: req.valor,
    prazoVencimento: req.prazoVencimento,
    provedorUsed: 'manual',
    apiSuccess: true,
  };
}
