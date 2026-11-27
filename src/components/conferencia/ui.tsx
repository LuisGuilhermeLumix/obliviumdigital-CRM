/**
 * Peças visuais compartilhadas entre a prévia da conferência e o detalhe do histórico:
 * avisos, tabela base, badges, abas, cards de resumo e a tabela "Front x Recuperação".
 */
import { ReactNode } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Database,
  ListChecks,
  ListTodo,
  Scale,
  Store,
} from "lucide-react";
import { MetricCard } from "@/components/MetricCard";
import { getProductColor } from "@/lib/colors";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { DePara, ResumoConferencia } from "@/lib/conferencia";

/* ─────────────── Avisos ─────────────── */

export function Aviso({
  tipo,
  children,
}: {
  tipo: "erro" | "alerta" | "sucesso";
  children: ReactNode;
}) {
  const estilo = {
    erro: { cor: "#ef4444", Icone: AlertCircle },
    alerta: { cor: "#f59e0b", Icone: AlertTriangle },
    sucesso: { cor: "#22c55e", Icone: CheckCircle2 },
  }[tipo];
  const { cor, Icone } = estilo;
  return (
    <div
      role={tipo === "erro" ? "alert" : "status"}
      className="flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm"
      style={{ backgroundColor: cor + "14", border: `1px solid ${cor}44`, color: cor }}
    >
      <Icone size={16} className="mt-0.5 flex-shrink-0" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

/* ─────────────── Tabela base ─────────────── */

export function Tabela({
  colunas,
  minWidth,
  children,
}: {
  colunas: { titulo: string; direita?: boolean }[];
  minWidth: number;
  children: ReactNode;
}) {
  return (
    // Rolagem horizontal no celular: as células não quebram nem cortam o texto.
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead>
          <tr className="bg-[#0a0a0a]">
            {colunas.map((c) => (
              <th
                key={c.titulo}
                className={[
                  "whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#555]",
                  c.direita ? "text-right" : "text-left",
                ].join(" ")}
              >
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const TR = "border-b border-[#0f0f0f] hover:bg-white/[0.015] transition-colors";
export const TD = "px-4 py-3.5 whitespace-nowrap";
export const TD_DATA = `${TD} text-xs text-[#888] tabular-nums`;
export const TD_NUM = `${TD} text-right tabular-nums`;

export function ProdutoBadge({ produto }: { produto: string | null }) {
  if (!produto) return <span className="text-xs text-[#555]">—</span>;
  const cor = getProductColor(produto);
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium"
      style={{ backgroundColor: cor.bg, color: cor.text }}
    >
      {produto}
    </span>
  );
}

export function UpsellBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#e65ff5]/30 bg-[#e65ff5]/15 px-2 py-0.5 text-[11px] font-medium text-[#e65ff5]">
      Upsell
    </span>
  );
}

export function SourceTxt({ source }: { source: string | null }) {
  return <span className="font-mono text-xs text-[#aaa]">{source || "—"}</span>;
}

/** Uma linha da coluna "Alterações": `Rótulo: de → para`. */
export function Alteracao<T>({
  rotulo,
  campo,
  fmt,
}: {
  rotulo: string;
  campo: DePara<T>;
  fmt: (v: T) => string;
}) {
  const txt = (v: T | null) => (v === null || v === undefined ? "—" : fmt(v));
  return (
    <div className="text-xs">
      <span className="text-[#666]">{rotulo}: </span>
      <span className="text-[#888]">{txt(campo.de)}</span>
      <span className="text-[#80d7f8]">{" → "}</span>
      <span className="font-medium text-white">{txt(campo.para)}</span>
    </div>
  );
}

/* ─────────────── Abas ─────────────── */

export interface AbaItem<T extends string> {
  id: T;
  titulo: string;
  /** Total de itens mostrado no título (número, ou texto tipo "3 de 90" durante a busca). */
  total: number | string;
}

/** Ids do painel e de cada aba, para ligar `role="tab"` ao `role="tabpanel"`. */
function idsDasAbas(prefixo: string, aba: string) {
  return { aba: `${prefixo}-aba-${aba}`, painel: `${prefixo}-painel` };
}

/** Conteúdo da aba ativa. Use o mesmo `prefixo` do `<Abas>`. */
export function PainelAba({
  prefixo,
  aba,
  children,
}: {
  prefixo: string;
  aba: string;
  children: ReactNode;
}) {
  const ids = idsDasAbas(prefixo, aba);
  return (
    <div role="tabpanel" id={ids.painel} aria-labelledby={ids.aba}>
      {children}
    </div>
  );
}

export function Abas<T extends string>({
  prefixo,
  rotulo,
  abas,
  ativa,
  onChange,
}: {
  /** Prefixo dos ids: a prévia e o detalhe podem estar na tela ao mesmo tempo. */
  prefixo: string;
  rotulo: string;
  abas: AbaItem<T>[];
  ativa: T;
  onChange: (aba: T) => void;
}) {
  return (
    <div role="tablist" aria-label={rotulo} className="flex flex-wrap gap-2">
      {abas.map((a) => {
        const selecionada = a.id === ativa;
        const ids = idsDasAbas(prefixo, a.id);
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={ids.aba}
            aria-selected={selecionada}
            aria-controls={ids.painel}
            onClick={() => onChange(a.id)}
            className={[
              "flex h-9 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors duration-150",
              selecionada
                ? "border-[#80d7f8] bg-[rgba(128,215,248,0.12)] text-[#80d7f8]"
                : "border-[#222] bg-[#111] text-[#777] hover:border-[#2a2a2a] hover:text-[#ccc]",
            ].join(" ")}
          >
            {a.titulo}
            <span
              className={[
                "rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                selecionada ? "bg-[rgba(128,215,248,0.18)]" : "bg-white/[0.06] text-[#999]",
              ].join(" ")}
            >
              {typeof a.total === "number" ? formatNumber(a.total) : a.total}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────── Cards de resumo ─────────────── */

export function Resumo({
  r,
  qtd,
  aplicado,
}: {
  r: ResumoConferencia;
  qtd: { inserir: number; corrigir: number; soCrm: number };
  /** true = conferência já aplicada: os números do CRM são de antes de aplicar. */
  aplicado: boolean;
}) {
  const valorPayt = r.payt?.valor ?? 0;
  const valorCrm = r.crm?.valor ?? 0;
  const vendasPayt = r.payt?.vendas ?? 0;
  const vendasCrm = r.crm?.vendas ?? 0;
  const diferenca = Math.round((valorCrm - valorPayt) * 100) / 100;
  const difVendas = vendasCrm - vendasPayt;
  const corDiferenca = diferenca === 0 ? "text-[#22c55e]" : "text-[#f59e0b]";

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard
        label="Período do relatório"
        icon={CalendarRange}
        value={
          <span className="block text-base font-semibold leading-snug tracking-normal md:text-lg">
            {r.periodo?.inicio ?? "—"}
            <span className="block text-xs font-normal text-[#555]">até</span>
            {r.periodo?.fim ?? "—"}
          </span>
        }
      />
      <MetricCard
        label="Payt"
        icon={Store}
        variant="brand"
        value={formatCurrency(valorPayt)}
        subInfo={<Sub>{vendasTxt(vendasPayt)}</Sub>}
      />
      <MetricCard
        label="CRM no período"
        icon={Database}
        value={formatCurrency(valorCrm)}
        subInfo={
          <Sub>
            {vendasTxt(vendasCrm)}
            {aplicado && " · antes de aplicar"}
          </Sub>
        }
      />
      <MetricCard
        label="Diferença (CRM − Payt)"
        icon={Scale}
        value={
          <span className={corDiferenca}>
            {diferenca > 0 ? "+" : ""}
            {formatCurrency(diferenca)}
          </span>
        }
        subInfo={
          <Sub>
            {difVendas > 0 ? "+" : ""}
            {vendasTxt(difVendas)}
            {aplicado && " · antes de aplicar"}
          </Sub>
        }
      />
      <MetricCard
        label="Vendas conferidas"
        icon={ListChecks}
        variant="success"
        value={formatNumber(r.conferidas ?? 0)}
        subInfo={<Sub>encontradas na Payt e no CRM</Sub>}
      />
      <MetricCard
        label={aplicado ? "Resultado" : "Pendências"}
        icon={ListTodo}
        value={
          <div className="grid grid-cols-3 gap-2">
            <Pendencia n={qtd.inserir} rotulo={aplicado ? "Inseridas" : "A inserir"} />
            <Pendencia n={qtd.corrigir} rotulo={aplicado ? "Corrigidas" : "A corrigir"} />
            <Pendencia n={qtd.soCrm} rotulo="Só no CRM" neutro />
          </div>
        }
      />
    </div>
  );
}

function vendasTxt(n: number): string {
  return `${formatNumber(n)} ${Math.abs(n) === 1 ? "venda" : "vendas"}`;
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="text-[13px] text-[#999]">{children}</span>;
}

function Pendencia({ n, rotulo, neutro }: { n: number; rotulo: string; neutro?: boolean }) {
  const cor = n === 0 ? "text-[#555]" : neutro ? "text-white" : "text-[#80d7f8]";
  return (
    <div className="min-w-0">
      <div className={cor}>{formatNumber(n)}</div>
      <div className="mt-1 text-[11px] font-medium leading-tight tracking-normal text-[#777]">
        {rotulo}
      </div>
    </div>
  );
}

/* ─────────────── Front x Recuperação ─────────────── */

export function FrontRecuperacao({ r }: { r: ResumoConferencia }) {
  const soWpp = r.relatorio_so_wpp === true;
  const pct = (v: number | null | undefined) =>
    soWpp || v === null || v === undefined ? "—" : formatPercent(v, 2);

  return (
    <section className="surface-panel p-4 md:p-6">
      <h2 className="mb-4 text-sm font-semibold text-white">Front x Recuperação</h2>

      {soWpp && (
        <div className="mb-4">
          <Aviso tipo="alerta">
            Relatório só com vendas WPP: o % sobre o front não pode ser calculado
          </Aviso>
        </div>
      )}

      <Tabela
        minWidth={480}
        colunas={[
          { titulo: "Source" },
          { titulo: "Vendas", direita: true },
          { titulo: "Valor", direita: true },
          { titulo: "% sobre o front", direita: true },
        ]}
      >
        {(r.grupos ?? []).map((g) => (
          <tr key={g.grupo} className={TR}>
            <td className={`${TD} font-medium text-[#ddd]`}>{g.grupo}</td>
            <td className={`${TD_NUM} text-[#aaa]`}>{formatNumber(g.vendas)}</td>
            <td className={`${TD_NUM} text-white`}>{formatCurrency(g.valor ?? 0)}</td>
            <td className={`${TD_NUM} text-[#aaa]`}>{pct(g.pct_front)}</td>
          </tr>
        ))}
        <tr className="border-t border-[rgba(128,215,248,0.25)] bg-[rgba(128,215,248,0.06)]">
          <td className={`${TD} font-semibold text-[#80d7f8]`}>Recuperação total</td>
          <td className={`${TD_NUM} font-semibold text-white`}>
            {formatNumber(r.recuperacao?.vendas ?? 0)}
          </td>
          <td className={`${TD_NUM} font-semibold text-white`}>
            {formatCurrency(r.recuperacao?.valor ?? 0)}
          </td>
          <td className={`${TD_NUM} font-semibold text-[#80d7f8]`}>
            {pct(r.recuperacao?.pct_front)}
          </td>
        </tr>
      </Tabela>
    </section>
  );
}
