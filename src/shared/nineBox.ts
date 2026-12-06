import type { NineBoxClassification } from './catalogTypes.js';

const NINE_BOX_MATRIX: Record<string, NineBoxClassification> = {
  '3-3': {
    key: 'star',
    label: 'Estrela / Alto Impacto e Potencial',
    description: 'Pronto para desafios maiores, sucessão e projetos estratégicos.',
    tone: 'emerald',
  },
  '2-3': {
    key: 'high_potential',
    label: 'Alto Potencial em Desenvolvimento',
    description: 'Forte capacidade de crescimento; acelerar entrega consistente no cargo.',
    tone: 'indigo',
  },
  '3-2': {
    key: 'high_impact',
    label: 'Forte Desempenho / Referência',
    description: 'Entrega excepcional no cargo atual; ampliar escopo e mentoria.',
    tone: 'indigo',
  },
  '1-3': {
    key: 'enigma',
    label: 'Enigma / Novo na Função',
    description: 'Alto potencial ainda não convertido em entrega; investigar alinhamento.',
    tone: 'sky',
  },
  '2-2': {
    key: 'core_player',
    label: 'Profissional Chave',
    description: 'Desempenho sólido e potencial contínuo; manter trilha equilibrada.',
    tone: 'sky',
  },
  '3-1': {
    key: 'trusted_professional',
    label: 'Especialista Confiável',
    description: 'Alta entrega técnica com foco na função atual; valorizar atuação.',
    tone: 'sky',
  },
  '2-1': {
    key: 'trusted_professional',
    label: 'Contribuidor Consistente',
    description: 'Entrega regular; consolidar práticas e autonomia.',
    tone: 'amber',
  },
  '1-2': {
    key: 'inconsistent',
    label: 'Desempenho Inconsistente',
    description: 'Potencial presente, mas exige plano estruturado de recuperação.',
    tone: 'amber',
  },
  '1-1': {
    key: 'risk',
    label: 'Atenção Crítica / Risco',
    description: 'Necessita acompanhamento próximo e plano de ação de curto prazo.',
    tone: 'rose',
  },
};

export function classifyNineBox(
  performance: 1 | 2 | 3,
  potential: 1 | 2 | 3,
): NineBoxClassification {
  return (
    NINE_BOX_MATRIX[`${performance}-${potential}`] ?? {
      key: 'core_player',
      label: 'Profissional Chave',
      description: '',
      tone: 'slate',
    }
  );
}
