/**
 * Datas e períodos do CRM.
 *
 * A coluna `created_at` guarda o relógio de Brasília marcado como UTC (default
 * `timezone('America/Sao_Paulo', now())`): uma venda das 01:30 de Brasília fica
 * "...T01:30:00+00:00". Por isso, aqui:
 *   - "hoje" é sempre a data de Brasília, nunca a do fuso do navegador;
 *   - o dia D do CRM é o intervalo [D T00:00:00Z, D+1 T00:00:00Z);
 *   - o dia de um `created_at` é lido em UTC.
 */

const FUSO_DO_CRM = "America/Sao_Paulo";

const dataEmBrasilia = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO_DO_CRM,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Data de hoje em Brasília, "YYYY-MM-DD", em qualquer fuso de navegador. */
export function todayStr(agora: Date = new Date()): string {
  const p: Record<string, string> = {};
  for (const parte of dataEmBrasilia.formatToParts(agora)) p[parte.type] = parte.value;
  return `${p.year}-${p.month}-${p.day}`;
}

/** Soma (ou subtrai) dias de uma data "YYYY-MM-DD". Conta de calendário, sem fuso. */
export function addDays(dateStr: string, days: number): string {
  if (!YMD.test(dateStr)) return dateStr;
  const [ano, mes, dia] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + days)).toISOString().slice(0, 10);
}

export function daysAgoStr(days: number): string {
  return addDays(todayStr(), -days);
}

export function firstOfMonthStr(): string {
  return `${todayStr().slice(0, 7)}-01`;
}

export interface LimitesDoPeriodo {
  /** Incluído: `created_at >= inicio`. */
  inicio: string;
  /** Excluído: `created_at < fim` (00:00 do dia seguinte ao último dia). */
  fim: string;
}

/**
 * Limites de um período (Hoje, Ontem, 7 dias, Este mês, Customizado) para filtrar
 * `created_at`. Use sempre `.gte("created_at", inicio).lt("created_at", fim)`.
 * As datas entram como "YYYY-MM-DD" (dia de Brasília) e não passam pelo fuso do navegador.
 */
export function limitesDoPeriodo(dateFrom: string, dateTo: string): LimitesDoPeriodo {
  return {
    inicio: `${dateFrom}T00:00:00Z`,
    fim: `${addDays(dateTo, 1)}T00:00:00Z`,
  };
}

/** Lê um `created_at` do CRM. Sem fuso explícito, trata como UTC (nunca como horário local). */
export function lerCreatedAt(iso: string): Date {
  const temFuso = /[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}(:?\d{2})?)$/i.test(iso);
  return new Date(temFuso ? iso : `${iso.replace(" ", "T")}Z`);
}

/** O `created_at` cai dentro do período? Mesma regra das consultas: início incluído, fim excluído. */
export function dentroDoPeriodo(createdAt: string, limites: LimitesDoPeriodo): boolean {
  const t = lerCreatedAt(createdAt).getTime();
  return t >= Date.parse(limites.inicio) && t < Date.parse(limites.fim);
}

/** Dia (de Brasília) de um `created_at`, "YYYY-MM-DD": é o dia em UTC do valor gravado. */
export function diaDoCreatedAt(createdAt: string): string {
  const data = lerCreatedAt(createdAt);
  return Number.isNaN(data.getTime()) ? createdAt.slice(0, 10) : data.toISOString().slice(0, 10);
}

/** Todos os dias de `fromStr` a `toStr`, inclusive, como "YYYY-MM-DD". */
export function getDaysInRange(fromStr: string, toStr: string): string[] {
  if (!YMD.test(fromStr) || !YMD.test(toStr)) return [];
  const days: string[] = [];
  // Datas "YYYY-MM-DD" comparam certo como texto. O teto evita laço longo com período absurdo.
  for (let dia = fromStr; dia <= toStr && days.length < 3660; dia = addDays(dia, 1)) {
    days.push(dia);
  }
  return days;
}
