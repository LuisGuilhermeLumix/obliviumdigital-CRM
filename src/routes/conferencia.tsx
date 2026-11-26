import { createFileRoute, useRouter } from "@tanstack/react-router";
import { DragEvent, ReactNode, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  ListChecks,
  ListTodo,
  Loader2,
  Scale,
  Store,
  UploadCloud,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { MetricCard } from "@/components/MetricCard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/lib/supabase";
import { getProductColor } from "@/lib/colors";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import {
  CONFERENCIA_RPC,
  ConferenciaResultado,
  DePara,
  LinhaPayt,
  RelatorioInvalidoError,
  VendaCorrigir,
  VendaInserir,
  VendaSoCrm,
  isXlsx,
  lerRelatorioPayt,
} from "@/lib/conferencia";

export const Route = createFileRoute("/conferencia")({
  head: () => ({
    meta: [
      { title: "Conferência — Lumix - Oblivium Digital" },
      { name: "description", content: "Conferência do relatório de vendas da Payt com o CRM." },
    ],
  }),
  component: ConferenciaPage,
});

type Etapa = "vazio" | "lendo" | "conferindo" | "pronto";
type Aba = "inserir" | "corrigir" | "so_crm";

interface ArquivoLido {
  nome: string;
  vendas: number;
}

function ConferenciaPage() {
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>("vazio");
  const [arquivo, setArquivo] = useState<ArquivoLido | null>(null);
  const [linhas, setLinhas] = useState<LinhaPayt[]>([]);
  const [resultado, setResultado] = useState<ConferenciaResultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("inserir");
  const [confirmando, setConfirmando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [erroAplicar, setErroAplicar] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  // Cada upload ganha um número: resposta de um arquivo antigo é descartada.
  const pedidoAtual = useRef(0);

  async function handleArquivo(file: File) {
    const pedido = ++pedidoAtual.current;

    // Arquivo novo: limpa tudo da conferência anterior.
    setResultado(null);
    setLinhas([]);
    setArquivo(null);
    setErro(null);
    setErroAplicar(null);
    setSucesso(null);
    setConfirmando(false);
    setEtapa("lendo");

    try {
      const { linhas: lidas } = await lerRelatorioPayt(file);
      if (pedido !== pedidoAtual.current) return;

      setArquivo({ nome: file.name, vendas: lidas.length });
      setLinhas(lidas);
      setEtapa("conferindo");

      const { data, error } = await supabase.rpc(CONFERENCIA_RPC, {
        p_rows: lidas,
        p_aplicar: false,
      });
      if (pedido !== pedidoAtual.current) return;
      if (error) throw new Error(error.message);

      const previa = data as ConferenciaResultado;
      setResultado(previa);
      setAba(primeiraAbaComItens(previa));
      setEtapa("pronto");
    } catch (e) {
      if (pedido !== pedidoAtual.current) return;
      if (e instanceof RelatorioInvalidoError) {
        setArquivo(null);
        setErro(e.message);
      } else {
        const msg = e instanceof Error ? e.message : String(e);
        setErro(`Não foi possível conferir o relatório: ${msg}`);
      }
      setEtapa("vazio");
    }
  }

  async function aplicar() {
    if (!resultado || aplicando || linhas.length === 0) return;
    const pedido = pedidoAtual.current;
    setAplicando(true);
    setErroAplicar(null);
    try {
      const { data, error } = await supabase.rpc(CONFERENCIA_RPC, {
        p_rows: linhas,
        p_aplicar: true,
      });
      if (error) throw new Error(error.message);
      if (pedido !== pedidoAtual.current) return;

      const aplicado = data as ConferenciaResultado;
      setResultado(aplicado);
      setSucesso(
        `Conferência aplicada (nº ${aplicado.conferencia_id ?? "—"}): ` +
          `${formatNumber(aplicado.inserir.length)} inseridas, ` +
          `${formatNumber(aplicado.corrigir.length)} corrigidas`,
      );
      // Dashboard, leads e pipeline buscam do banco ao montar (não há cache próprio);
      // isto invalida o que o router tiver guardado para recarregar com os dados novos.
      router.invalidate();
    } catch (e) {
      if (pedido !== pedidoAtual.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      setErroAplicar(`Não foi possível aplicar a conferência: ${msg}`);
    } finally {
      setAplicando(false);
    }
  }

  const ocupado = etapa === "lendo" || etapa === "conferindo";

  return (
    <AppLayout title="Conferência" showFilters={false}>
      <div className="space-y-6">
        <UploadArea
          arquivo={arquivo}
          lendo={etapa === "lendo"}
          disabled={aplicando}
          onArquivo={handleArquivo}
          onArquivoInvalido={(msg) => {
            pedidoAtual.current++;
            setResultado(null);
            setLinhas([]);
            setArquivo(null);
            setSucesso(null);
            setErroAplicar(null);
            setEtapa("vazio");
            setErro(msg);
          }}
        />

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        {ocupado && (
          <Carregando texto={etapa === "lendo" ? "Lendo a planilha…" : "Conferindo com o CRM…"} />
        )}

        {etapa === "pronto" && resultado && (
          <>
            <Resumo r={resultado} />
            <FrontRecuperacao r={resultado} />
            <Secoes r={resultado} aba={aba} onAba={setAba} />
            <Aplicar
              r={resultado}
              aplicando={aplicando}
              erro={erroAplicar}
              sucesso={sucesso}
              onClick={() => setConfirmando(true)}
            />
          </>
        )}
      </div>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-xl border-[#1e1e1e] bg-[#0f0f0f]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Aplicar no CRM</AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-[#aaa]">
              Vão ser inseridas {formatNumber(resultado?.inserir.length ?? 0)} vendas e corrigidas{" "}
              {formatNumber(resultado?.corrigir.length ?? 0)} vendas. As vendas que estão só no CRM
              não serão alteradas. Confirmar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#222] bg-[#111] text-[#ccc] hover:bg-[#161616] hover:text-white">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={aplicar}
              className="bg-[#80d7f8] font-bold text-black hover:bg-[#a8e8ff]"
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

function primeiraAbaComItens(r: ConferenciaResultado): Aba {
  if (r.inserir.length > 0) return "inserir";
  if (r.corrigir.length > 0) return "corrigir";
  if (r.so_crm.length > 0) return "so_crm";
  return "inserir";
}

/* ─────────────── Upload ─────────────── */

function UploadArea({
  arquivo,
  lendo,
  disabled,
  onArquivo,
  onArquivoInvalido,
}: {
  arquivo: ArquivoLido | null;
  lendo: boolean;
  disabled: boolean;
  onArquivo: (file: File) => void;
  onArquivoInvalido: (msg: string) => void;
}) {
  const [arrastando, setArrastando] = useState(false);

  function receber(file: File | undefined) {
    if (!file || disabled) return;
    if (!isXlsx(file)) {
      onArquivoInvalido(
        `"${file.name}" não é um arquivo .xlsx. Envie o relatório de vendas exportado da Payt.`,
      );
      return;
    }
    onArquivo(file);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setArrastando(false);
    receber(e.dataTransfer.files?.[0]);
  }

  return (
    <div className="surface-panel p-4 md:p-6">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={onDrop}
        className={[
          "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors duration-150",
          "focus-within:border-[#80d7f8] focus-within:bg-[rgba(128,215,248,0.04)]",
          disabled
            ? "cursor-not-allowed border-[#1e1e1e] opacity-50"
            : arrastando
              ? "cursor-pointer border-[#80d7f8] bg-[rgba(128,215,248,0.06)]"
              : "cursor-pointer border-[#2a2a2a] hover:border-[rgba(128,215,248,0.5)] hover:bg-white/[0.02]",
        ].join(" ")}
      >
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            receber(e.target.files?.[0]);
            e.target.value = ""; // permite subir o mesmo arquivo de novo
          }}
        />
        <UploadCloud size={28} className={arrastando ? "text-[#80d7f8]" : "text-[#555]"} />
        <div className="text-sm font-medium text-[#ddd]">
          Arraste o relatório de vendas da Payt aqui ou{" "}
          <span className="text-[#80d7f8]">clique para escolher</span>
        </div>
        <div className="text-xs text-[#555]">
          Somente arquivo .xlsx. Nada é gravado no CRM até você clicar em “Aplicar no CRM”.
        </div>
      </label>

      {(arquivo || lendo) && (
        <div className="mt-4 flex items-center gap-3 rounded-lg border border-[#1e1e1e] bg-[#101010] px-3.5 py-3">
          <FileSpreadsheet size={18} className="flex-shrink-0 text-[#80d7f8]" />
          {arquivo ? (
            <div className="min-w-0">
              <div className="break-all text-sm font-medium text-white">{arquivo.nome}</div>
              <div className="text-xs text-[#888]">
                {formatNumber(arquivo.vendas)}{" "}
                {arquivo.vendas === 1 ? "venda lida" : "vendas lidas"}
              </div>
            </div>
          ) : (
            <div className="text-sm text-[#888]">Lendo a planilha…</div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─────────────── Estados ─────────────── */

function Aviso({ tipo, children }: { tipo: "erro" | "alerta" | "sucesso"; children: ReactNode }) {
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

function Carregando({ texto }: { texto: string }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="flex items-center gap-2.5 text-sm text-[#888]">
        <Loader2 size={16} className="animate-spin text-[#80d7f8]" />
        {texto}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[116px] animate-pulse rounded-xl bg-white/[0.03]" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-xl bg-white/[0.03]" />
    </div>
  );
}

/* ─────────────── 1. Cards de resumo ─────────────── */

function Resumo({ r }: { r: ConferenciaResultado }) {
  const valorPayt = r.payt.valor ?? 0;
  const valorCrm = r.crm.valor ?? 0;
  const diferenca = Math.round((valorCrm - valorPayt) * 100) / 100;
  const difVendas = r.crm.vendas - r.payt.vendas;
  const corDiferenca = diferenca === 0 ? "text-[#22c55e]" : "text-[#f59e0b]";
  const aplicado = r.aplicado;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard
        label="Período do relatório"
        icon={CalendarRange}
        value={
          <span className="block text-base font-semibold leading-snug tracking-normal md:text-lg">
            {r.periodo.inicio ?? "—"}
            <span className="block text-xs font-normal text-[#555]">até</span>
            {r.periodo.fim ?? "—"}
          </span>
        }
      />
      <MetricCard
        label="Payt"
        icon={Store}
        variant="brand"
        value={formatCurrency(valorPayt)}
        subInfo={<Sub>{vendasTxt(r.payt.vendas)}</Sub>}
      />
      <MetricCard
        label="CRM no período"
        icon={Database}
        value={formatCurrency(valorCrm)}
        subInfo={
          <Sub>
            {vendasTxt(r.crm.vendas)}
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
        value={formatNumber(r.conferidas)}
        subInfo={<Sub>encontradas na Payt e no CRM</Sub>}
      />
      <MetricCard
        label="Pendências"
        icon={ListTodo}
        value={
          <div className="grid grid-cols-3 gap-2">
            <Pendencia n={r.inserir.length} rotulo={aplicado ? "Inseridas" : "A inserir"} />
            <Pendencia n={r.corrigir.length} rotulo={aplicado ? "Corrigidas" : "A corrigir"} />
            <Pendencia n={r.so_crm.length} rotulo="Só no CRM" neutro />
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

/* ─────────────── Tabelas (base) ─────────────── */

function Tabela({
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

const TR = "border-b border-[#0f0f0f] hover:bg-white/[0.015] transition-colors";
const TD = "px-4 py-3.5 whitespace-nowrap";
const TD_DATA = `${TD} text-xs text-[#888] tabular-nums`;
const TD_NUM = `${TD} text-right tabular-nums`;

function ProdutoBadge({ produto }: { produto: string | null }) {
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

function UpsellBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#e65ff5]/30 bg-[#e65ff5]/15 px-2 py-0.5 text-[11px] font-medium text-[#e65ff5]">
      Upsell
    </span>
  );
}

function SourceTxt({ source }: { source: string | null }) {
  return <span className="font-mono text-xs text-[#aaa]">{source || "—"}</span>;
}

/* ─────────────── 2. Front x Recuperação ─────────────── */

function FrontRecuperacao({ r }: { r: ConferenciaResultado }) {
  const soWpp = r.relatorio_so_wpp === true;
  const pct = (v: number | null) => (soWpp || v === null ? "—" : formatPercent(v, 2));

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
        {r.grupos.map((g) => (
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
            {formatNumber(r.recuperacao.vendas)}
          </td>
          <td className={`${TD_NUM} font-semibold text-white`}>
            {formatCurrency(r.recuperacao.valor ?? 0)}
          </td>
          <td className={`${TD_NUM} font-semibold text-[#80d7f8]`}>
            {pct(r.recuperacao.pct_front)}
          </td>
        </tr>
      </Tabela>
    </section>
  );
}

/* ─────────────── 3. Seções (abas) ─────────────── */

function Secoes({ r, aba, onAba }: { r: ConferenciaResultado; aba: Aba; onAba: (a: Aba) => void }) {
  const abas: { id: Aba; titulo: string; total: number }[] = [
    {
      id: "inserir",
      titulo: r.aplicado ? "Vendas inseridas" : "Vendas a inserir",
      total: r.inserir.length,
    },
    {
      id: "corrigir",
      titulo: r.aplicado ? "Vendas corrigidas" : "Vendas a corrigir",
      total: r.corrigir.length,
    },
    { id: "so_crm", titulo: "Só no CRM", total: r.so_crm.length },
  ];
  const vazia = abas.find((a) => a.id === aba)?.total === 0;

  return (
    <section className="surface-panel p-4 md:p-6">
      <div
        role="tablist"
        aria-label="Resultado da conferência"
        className="mb-4 flex flex-wrap gap-2"
      >
        {abas.map((a) => {
          const ativa = a.id === aba;
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              id={`aba-${a.id}`}
              aria-selected={ativa}
              aria-controls="painel-conferencia"
              onClick={() => onAba(a.id)}
              className={[
                "flex h-9 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors duration-150",
                ativa
                  ? "border-[#80d7f8] bg-[rgba(128,215,248,0.12)] text-[#80d7f8]"
                  : "border-[#222] bg-[#111] text-[#777] hover:border-[#2a2a2a] hover:text-[#ccc]",
              ].join(" ")}
            >
              {a.titulo}
              <span
                className={[
                  "rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  ativa ? "bg-[rgba(128,215,248,0.18)]" : "bg-white/[0.06] text-[#999]",
                ].join(" ")}
              >
                {formatNumber(a.total)}
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="painel-conferencia" aria-labelledby={`aba-${aba}`}>
        {aba === "so_crm" && (
          <p className="mb-4 text-sm leading-relaxed text-[#888]">
            Vendas que estão no CRM mas não aparecem no relatório (reembolso, cancelamento ou
            duplicada). Elas não são alteradas pela conferência.
          </p>
        )}

        {vazia ? (
          <div className="py-10 text-center text-sm text-[#555]">Nada a fazer aqui</div>
        ) : aba === "inserir" ? (
          <TabelaInserir itens={r.inserir} />
        ) : aba === "corrigir" ? (
          <TabelaCorrigir itens={r.corrigir} />
        ) : (
          <TabelaSoCrm itens={r.so_crm} />
        )}
      </div>
    </section>
  );
}

function TabelaInserir({ itens }: { itens: VendaInserir[] }) {
  return (
    <Tabela
      minWidth={860}
      colunas={[
        { titulo: "Data" },
        { titulo: "Nome" },
        { titulo: "Telefone" },
        { titulo: "Produto" },
        { titulo: "Frascos", direita: true },
        { titulo: "Valor", direita: true },
        { titulo: "Source" },
      ]}
    >
      {itens.map((v) => (
        <tr key={v.codigo} className={TR}>
          <td className={TD_DATA}>{v.data}</td>
          <td className={`${TD} text-[#ddd]`}>{v.nome || "—"}</td>
          <td className={`${TD} font-mono text-xs text-[#aaa]`}>{v.telefone || "—"}</td>
          <td className={TD}>
            <ProdutoBadge produto={v.produto} />
          </td>
          <td className={`${TD_NUM} text-[#aaa]`}>{formatNumber(v.frascos)}</td>
          <td className={`${TD_NUM} font-medium text-white`}>{formatCurrency(v.valor)}</td>
          <td className={TD}>
            <span className="inline-flex items-center gap-2">
              <SourceTxt source={v.source} />
              {v.upsell === true && <UpsellBadge />}
            </span>
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

function TabelaCorrigir({ itens }: { itens: VendaCorrigir[] }) {
  return (
    <Tabela
      minWidth={760}
      colunas={[
        { titulo: "Data (Payt)" },
        { titulo: "Nome" },
        { titulo: "Produto" },
        { titulo: "Alterações" },
      ]}
    >
      {itens.map((v) => (
        <tr key={v.code} className={TR}>
          <td className={`${TD_DATA} align-top`}>{v.data_payt}</td>
          <td className={`${TD} align-top text-[#ddd]`}>{v.nome || "—"}</td>
          <td className={`${TD} align-top`}>
            <ProdutoBadge produto={v.fam} />
          </td>
          <td className={`${TD} align-top`}>
            <div className="space-y-1">
              {v.campos.horario && (
                <Alteracao rotulo="Horário" campo={v.campos.horario} fmt={(x) => x} />
              )}
              {v.campos.valor && (
                <Alteracao rotulo="Valor" campo={v.campos.valor} fmt={formatCurrency} />
              )}
              {v.campos.source && (
                <Alteracao rotulo="Source" campo={v.campos.source} fmt={(x) => x || "—"} />
              )}
              {v.campos.upsell && (
                <Alteracao
                  rotulo="Upsell"
                  campo={v.campos.upsell}
                  fmt={(x) => (x ? "sim" : "não")}
                />
              )}
            </div>
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

function Alteracao<T>({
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

function TabelaSoCrm({ itens }: { itens: VendaSoCrm[] }) {
  return (
    <Tabela
      minWidth={720}
      colunas={[
        { titulo: "Data" },
        { titulo: "Nome" },
        { titulo: "Produto" },
        { titulo: "Valor", direita: true },
        { titulo: "Source" },
        { titulo: "Upsell" },
      ]}
    >
      {itens.map((v) => (
        <tr key={v.crm_id} className={TR}>
          <td className={TD_DATA}>{v.data}</td>
          <td className={`${TD} text-[#ddd]`}>{v.nome || "—"}</td>
          <td className={TD}>
            <ProdutoBadge produto={v.produto} />
          </td>
          <td className={`${TD_NUM} font-medium text-white`}>{formatCurrency(v.valor ?? 0)}</td>
          <td className={TD}>
            <SourceTxt source={v.source} />
          </td>
          <td className={TD}>
            {v.upsell === true ? <UpsellBadge /> : <span className="text-xs text-[#555]">—</span>}
          </td>
        </tr>
      ))}
    </Tabela>
  );
}

/* ─────────────── 4. Aplicar ─────────────── */

function Aplicar({
  r,
  aplicando,
  erro,
  sucesso,
  onClick,
}: {
  r: ConferenciaResultado;
  aplicando: boolean;
  erro: string | null;
  sucesso: string | null;
  onClick: () => void;
}) {
  const nadaAFazer = r.inserir.length === 0 && r.corrigir.length === 0;
  // Depois de aplicado, o retorno ainda lista o que foi inserido/corrigido:
  // o botão fica travado para não aplicar a mesma conferência duas vezes.
  const desativado = nadaAFazer || aplicando || r.aplicado;

  return (
    <section className="surface-panel space-y-4 p-4 md:p-6">
      {sucesso && <Aviso tipo="sucesso">{sucesso}</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onClick}
          disabled={desativado}
          className="flex h-10 items-center justify-center gap-2 rounded-lg bg-[#80d7f8] px-5 text-sm font-bold text-black transition-colors hover:bg-[#a8e8ff] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#80d7f8]"
        >
          {aplicando && <Loader2 size={15} className="animate-spin" />}
          {aplicando ? "Aplicando…" : "Aplicar no CRM"}
        </button>

        {!r.aplicado && nadaAFazer && (
          <span className="flex items-center gap-2 text-sm text-[#22c55e]">
            <CheckCircle2 size={15} />
            CRM já está igual ao relatório
          </span>
        )}
        {!r.aplicado && !nadaAFazer && !aplicando && (
          <span className="text-xs text-[#666]">
            {formatNumber(r.inserir.length)} a inserir · {formatNumber(r.corrigir.length)} a
            corrigir. As vendas que estão só no CRM não são alteradas.
          </span>
        )}
        {r.aplicado && (
          <span className="text-xs text-[#666]">
            Conferência já aplicada. Suba outro relatório para conferir de novo.
          </span>
        )}
      </div>
    </section>
  );
}
