import { createFileRoute, useRouter } from "@tanstack/react-router";
import { DragEvent, useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { HistoricoConferencias } from "@/components/conferencia/Historico";
import {
  Abas,
  Alteracao,
  Aviso,
  FrontRecuperacao,
  PainelAba,
  ProdutoBadge,
  Resumo,
  SourceTxt,
  TD,
  TD_DATA,
  TD_NUM,
  TR,
  Tabela,
  UpsellBadge,
} from "@/components/conferencia/ui";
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
import { formatCurrency, formatNumber } from "@/lib/format";
import {
  CONFERENCIA_RPC,
  ConferenciaResultado,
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
  // Muda depois de aplicar: o histórico recarrega e a conferência nova aparece no topo.
  const [historicoVersao, setHistoricoVersao] = useState(0);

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
      // Gravou no banco: o histórico recarrega mesmo que outro arquivo já tenha sido aberto.
      setHistoricoVersao((v) => v + 1);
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
            <Resumo
              r={resultado}
              aplicado={resultado.aplicado}
              qtd={{
                inserir: resultado.inserir.length,
                corrigir: resultado.corrigir.length,
                soCrm: resultado.so_crm.length,
              }}
            />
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

        <HistoricoConferencias versao={historicoVersao} />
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

/* ─────────────── 3. Seções (abas) ─────────────── */

function Secoes({ r, aba, onAba }: { r: ConferenciaResultado; aba: Aba; onAba: (a: Aba) => void }) {
  const totais: Record<Aba, number> = {
    inserir: r.inserir.length,
    corrigir: r.corrigir.length,
    so_crm: r.so_crm.length,
  };

  return (
    <section className="surface-panel p-4 md:p-6">
      <div className="mb-4">
        <Abas
          prefixo="previa"
          rotulo="Resultado da conferência"
          ativa={aba}
          onChange={onAba}
          abas={[
            {
              id: "inserir",
              titulo: r.aplicado ? "Vendas inseridas" : "Vendas a inserir",
              total: totais.inserir,
            },
            {
              id: "corrigir",
              titulo: r.aplicado ? "Vendas corrigidas" : "Vendas a corrigir",
              total: totais.corrigir,
            },
            { id: "so_crm", titulo: "Só no CRM", total: totais.so_crm },
          ]}
        />
      </div>

      <PainelAba prefixo="previa" aba={aba}>
        {aba === "so_crm" && (
          <p className="mb-4 text-sm leading-relaxed text-[#888]">
            Vendas que estão no CRM mas não aparecem no relatório (reembolso, cancelamento ou
            duplicada). Elas não são alteradas pela conferência.
          </p>
        )}

        {totais[aba] === 0 ? (
          <div className="py-10 text-center text-sm text-[#555]">Nada a fazer aqui</div>
        ) : aba === "inserir" ? (
          <TabelaInserir itens={r.inserir} />
        ) : aba === "corrigir" ? (
          <TabelaCorrigir itens={r.corrigir} />
        ) : (
          <TabelaSoCrm itens={r.so_crm} />
        )}
      </PainelAba>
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
