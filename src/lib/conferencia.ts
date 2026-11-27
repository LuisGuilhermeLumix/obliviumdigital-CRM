/**
 * Conferência Payt x CRM: leitura do relatório de vendas da Payt (.xlsx) no navegador
 * e tipos do retorno da RPC `obliviumdigital_conferencia_payt`.
 *
 * A normalização (telefone, valor, data, source) é toda feita pela função no banco:
 * aqui os valores são enviados como string, do jeito que estão na planilha.
 */

export const CONFERENCIA_RPC = "obliviumdigital_conferencia_payt";

/** Chave enviada para a função → nome exato da coluna no relatório da Payt. */
const COLUNAS = {
  codigo: "Código",
  cliente: "Cliente",
  telefone: "Telefone",
  email: "Email",
  produto: "Produto",
  tipo_venda: "Tipo Venda",
  valor_venda: "Valor da Venda",
  source: "Source / Venda Manual",
  source_callcenter: "Source (venda Callcenter)",
  data_aprovacao: "Data Aprovação do Pagamento",
} as const;

/** Sem estas colunas o arquivo não é o relatório de vendas da Payt. */
const COLUNAS_OBRIGATORIAS = [
  COLUNAS.codigo,
  COLUNAS.telefone,
  COLUNAS.produto,
  COLUNAS.valor_venda,
  COLUNAS.data_aprovacao,
];

export type LinhaPayt = Record<keyof typeof COLUNAS, string>;

/** Erro com mensagem pronta para mostrar ao usuário. */
export class RelatorioInvalidoError extends Error {}

export interface RelatorioLido {
  linhas: LinhaPayt[];
  aba: string;
}

export function isXlsx(file: File): boolean {
  return file.name.toLowerCase().endsWith(".xlsx");
}

export async function lerRelatorioPayt(file: File): Promise<RelatorioLido> {
  if (!isXlsx(file)) {
    throw new RelatorioInvalidoError("Envie o relatório no formato .xlsx.");
  }

  // Import dinâmico: o SheetJS (~1 MB) só é baixado quando alguém sobe um arquivo.
  const XLSX = await import("xlsx");

  let registros: Record<string, unknown>[];
  let cabecalho: string[];
  let aba: string;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    aba = wb.SheetNames[0];
    const ws = wb.Sheets[aba];
    // O cabeçalho é lido à parte para a validação funcionar mesmo com a planilha vazia.
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" });
    cabecalho = (matriz[0] ?? []).map((c) => String(c ?? "").trim());
    registros = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false, defval: "" });
  } catch {
    throw new RelatorioInvalidoError(
      "Não foi possível ler o arquivo. Confira se ele é um .xlsx válido e tente de novo.",
    );
  }

  const faltando = COLUNAS_OBRIGATORIAS.filter((c) => !cabecalho.includes(c));
  if (faltando.length > 0) {
    throw new RelatorioInvalidoError(
      `Este arquivo não parece ser o relatório de vendas da Payt. ${
        faltando.length === 1 ? "Coluna não encontrada" : "Colunas não encontradas"
      }: ${faltando.join(", ")}.`,
    );
  }

  const chaves = Object.keys(COLUNAS) as (keyof typeof COLUNAS)[];
  const linhas: LinhaPayt[] = [];
  for (const registro of registros) {
    // Tolera espaço sobrando no nome da coluna, mas o nome em si tem que ser o da Payt.
    const porColuna = new Map(Object.entries(registro).map(([k, v]) => [k.trim(), v]));
    const linha = {} as LinhaPayt;
    for (const chave of chaves) {
      linha[chave] = String(porColuna.get(COLUNAS[chave]) ?? "");
    }
    if (linha.codigo.trim() === "") continue; // linha sem Código não é venda
    linhas.push(linha);
  }

  if (linhas.length === 0) {
    throw new RelatorioInvalidoError(
      "O relatório não tem nenhuma venda (nenhuma linha com Código).",
    );
  }

  return { linhas, aba };
}

/* ─────────────── Retorno da RPC ─────────────── */

export interface Totais {
  vendas: number;
  valor: number | null;
}

export interface GrupoSource {
  grupo: string;
  vendas: number;
  valor: number | null;
  pct_front: number | null;
}

export interface VendaInserir {
  codigo: string;
  data: string;
  nome: string;
  telefone: string;
  produto: string;
  frascos: number;
  valor: number;
  source: string;
  upsell: boolean;
}

export interface DePara<T> {
  de: T | null;
  para: T | null;
}

export interface VendaCorrigir {
  code: string;
  crm_id: number;
  nome: string;
  /** Família do produto (ex.: "Neurovex"). */
  fam: string;
  data_payt: string;
  campos: {
    horario?: DePara<string>;
    valor?: DePara<number>;
    source?: DePara<string>;
    upsell?: DePara<boolean>;
  };
}

export interface VendaSoCrm {
  crm_id: number;
  data: string;
  nome: string | null;
  produto: string | null;
  valor: number;
  source: string | null;
  upsell: boolean | null;
}

export interface ConferenciaResultado {
  periodo: { inicio: string | null; fim: string | null };
  relatorio_so_wpp: boolean | null;
  payt: Totais;
  crm: Totais;
  conferidas: number;
  grupos: GrupoSource[];
  recuperacao: Totais & { pct_front: number | null };
  inserir: VendaInserir[];
  corrigir: VendaCorrigir[];
  so_crm: VendaSoCrm[];
  aplicado: boolean;
  /** Só vem quando a conferência foi aplicada. */
  conferencia_id?: number;
}

/* ─────────────── Histórico de conferências ─────────────── */

export const HISTORICO_RPC = "obliviumdigital_conferencia_historico";
export const DETALHE_RPC = "obliviumdigital_conferencia_detalhe";

/** Parte da prévia que também fica guardada no histórico (cards e Front x Recuperação). */
export type ResumoConferencia = Pick<
  ConferenciaResultado,
  "periodo" | "relatorio_so_wpp" | "payt" | "crm" | "conferidas" | "grupos" | "recuperacao"
>;

export interface ConferenciaHistoricoItem {
  id: number;
  /** Horário de Brasília, já formatado pela função. */
  aplicada_em: string;
  usuario: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  payt: Totais | null;
  qtd_inserir: number | null;
  qtd_corrigir: number | null;
  qtd_so_crm: number | null;
}

export interface VendaInserida {
  crm_id: number;
  codigo: string | null;
  data: string | null;
  nome: string | null;
  telefone: string | null;
  produto: string | null;
  /** Texto do CRM, ex.: "5 Frascos". */
  frascos: string | null;
  /** Texto do CRM, ex.: "R$399,93". */
  valor: string | null;
  source: string | null;
  upsell: boolean;
}

export interface VendaCorrigida {
  crm_id: number;
  codigo: string | null;
  data: string | null;
  nome: string | null;
  produto: string | null;
  campos: {
    horario?: DePara<string>;
    /** Texto do CRM, ex.: "R$178,22". */
    valor?: DePara<string>;
    source?: DePara<string>;
    upsell?: DePara<boolean>;
  };
}

export interface ConferenciaDetalhe {
  id: number;
  aplicada_em: string;
  usuario: string | null;
  resumo: ResumoConferencia & {
    qtd_inserir?: number;
    qtd_corrigir?: number;
    qtd_so_crm?: number;
  };
  inseridas: VendaInserida[];
  corrigidas: VendaCorrigida[];
}
