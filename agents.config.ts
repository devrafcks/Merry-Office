// Tripulação do Merry Office.
// Edite à vontade: o id precisa ser o mesmo que o bot manda no campo "agent"
// do POST /status do Worker bando-status.

export type Lugar =
  | 'figura_proa' // em cima da figura de proa do carneiro
  | 'pomar' // pomar de tangerinas no convés de trás
  | 'cabine' // cabine do capitão, com mesa de mapas
  | 'cozinha' // cozinha com fogão e mesa de jantar
  | 'leitura' // cantinho de leitura com estante e rede
  | 'bancada' // bancada de ferramentas no convés
  | 'porao' // porão com barris
  | 'enfermaria' // enfermaria improvisada
  | 'gavea' // cesto da gávea no mastro
  | 'vigia' // proa, de vigia com luneta
  | 'reuniao' // mesa de reunião com cadeiras
  | 'conves'; // convés aberto, entre o mastro e a proa (bots novos ficam aqui)

export type Acessorio =
  | 'chapeu_palha'
  | 'tres_espadas'
  | 'pirulito'
  | 'oculos_cientista'
  | 'tangerina'
  | 'megafone'
  | 'livro'
  | 'jornal'
  | 'oculos_escuros'
  | 'boina'
  | 'colar_contas'
  | 'gorro_pelucia'
  | 'luneta'
  | 'prancheta'
  | 'bandana';

export interface AgentConfig {
  id: string;
  nome: string;
  funcao: string;
  lugar: Lugar;
  acessorio: Acessorio;
  /** Cor da roupa */
  cor: string;
  /** Cor do cabelo */
  cabelo: string;
  /** Cabelo comprido até os ombros */
  cabeloLongo?: boolean;
}

export const AGENTS: AgentConfig[] = [
  { id: 'luffy', nome: 'Luffy', funcao: 'Capitão e líder do time de tecnologia', lugar: 'figura_proa', acessorio: 'chapeu_palha', cor: '#d93a2b', cabelo: '#1d1d24' },
  { id: 'nami', nome: 'Nami', funcao: 'Prospecção freelance', lugar: 'pomar', acessorio: 'tangerina', cor: '#3f8fd9', cabelo: '#f28a2e', cabeloLongo: true },
  { id: 'vegapunk', nome: 'Vegapunk', funcao: 'SaaS e produto', lugar: 'cabine', acessorio: 'oculos_cientista', cor: '#f2f2f2', cabelo: '#7a4b9e' },
  { id: 'rodrigo', nome: 'Rodrigo', funcao: 'CMO', lugar: 'cabine', acessorio: 'megafone', cor: '#2f6e4a', cabelo: '#4a2f1d' },
  { id: 'sanji', nome: 'Sanji', funcao: 'Vagas e currículos', lugar: 'cozinha', acessorio: 'pirulito', cor: '#26324a', cabelo: '#f2d24a' },
  { id: 'robin', nome: 'Robin', funcao: 'Slack da T2', lugar: 'leitura', acessorio: 'livro', cor: '#6b3fa0', cabelo: '#1d1d2e', cabeloLongo: true },
  { id: 'morgans', nome: 'Morgans', funcao: 'Radar de notícias', lugar: 'leitura', acessorio: 'jornal', cor: '#c9a227', cabelo: '#f5f0e1' },
  { id: 'franky', nome: 'Franky', funcao: 'IA e dados', lugar: 'bancada', acessorio: 'oculos_escuros', cor: '#e8573a', cabelo: '#2ab0e8' },
  { id: 'luca', nome: 'Luca', funcao: 'Front-end e web design', lugar: 'bancada', acessorio: 'boina', cor: '#e84a8a', cabelo: '#5a3a22' },
  { id: 'jinbe', nome: 'Jinbe', funcao: 'Backend e banco', lugar: 'porao', acessorio: 'colar_contas', cor: '#2a7f8f', cabelo: '#1d1d24' },
  { id: 'law', nome: 'Law', funcao: 'QA e testes', lugar: 'enfermaria', acessorio: 'gorro_pelucia', cor: '#f2c230', cabelo: '#1d1d24' },
  { id: 'zoro', nome: 'Zoro', funcao: 'LinkedIn', lugar: 'gavea', acessorio: 'tres_espadas', cor: '#3a7a3a', cabelo: '#5fc25f' },
  { id: 'smoker', nome: 'Smoker', funcao: 'Segurança e LGPD', lugar: 'vigia', acessorio: 'luneta', cor: '#7a8a99', cabelo: '#e8e8e8' },
  { id: 'belinda', nome: 'Assistente da Belinda', funcao: 'Assistente executiva', lugar: 'reuniao', acessorio: 'prancheta', cor: '#b5651d', cabelo: '#8a4b2a', cabeloLongo: true },
];

export const AGENT_BY_ID: Record<string, AgentConfig> = Object.fromEntries(AGENTS.map((a) => [a.id, a]));

const CORES_EXTRAS = ['#e8573a', '#3f8fd9', '#2fa86b', '#c94fb0', '#e8a92a', '#2ab0c9', '#7a5ad9'];

/**
 * Bot que mandou status para o Worker mas ainda não está na lista acima:
 * ele aparece no convés com bandana, até você cadastrar aqui.
 */
export function configDoBot(id: string): AgentConfig {
  if (AGENT_BY_ID[id]) return AGENT_BY_ID[id];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const nome = id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return { id, nome, funcao: 'Bot do bando (ainda sem cadastro)', lugar: 'conves', acessorio: 'bandana', cor: CORES_EXTRAS[h % CORES_EXTRAS.length], cabelo: '#3a2a1a' };
}
