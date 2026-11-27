export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}

function toLocalDate(date: Date | string): Date {
  if (date instanceof Date) return date;
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
  }
  return new Date(date);
}

export function formatDateShort(date: Date | string): string {
  return toLocalDate(date).toLocaleDateString("pt-BR", { month: "short", day: "2-digit" });
}

export function formatDateLong(date: Date | string): string {
  return toLocalDate(date).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

const dataHoraUTC = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Data e hora de um `created_at` do CRM, no horário de Brasília. Ex.: "27/11/2026 15:18".
 *
 * A coluna é gravada com o relógio de Brasília mas marcada como UTC
 * (default `timezone('America/Sao_Paulo', now())`): uma venda das 08:50 de Brasília
 * fica "...T08:50:14+00:00". Por isso a leitura é sempre em UTC. Usar o fuso do
 * navegador ou "America/Sao_Paulo" deslocaria a hora (e o dia, perto da meia-noite).
 */
export function formatDataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  // Sem fuso explícito o JS leria como horário local: trata como UTC também.
  const temFuso = /[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}(:?\d{2})?)$/i.test(iso);
  const data = new Date(temFuso ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(data.getTime())) return iso;
  const p: Record<string, string> = {};
  for (const parte of dataHoraUTC.formatToParts(data)) p[parte.type] = parte.value;
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
