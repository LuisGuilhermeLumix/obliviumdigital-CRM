/**
 * Histórico de conferências aplicadas (seção da página Conferência) e o detalhe
 * de cada uma. Só leitura: não existe desfazer nem excluir.
 */
import { KeyboardEvent, useEffect, useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronRight, Loader2, RefreshCw, Search, X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";
import { formatCurrency, formatNumber } from "@/lib/format";
import {
  ConferenciaDetalhe,
  ConferenciaHistoricoItem,
  DETALHE_RPC,
  HISTORICO_RPC,
  VendaCorrigida,
  VendaInserida,
} from "@/lib/conferencia";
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
} from "./ui";

/* ─────────────── Lista ─────────────── */

export function HistoricoConferencias({
  versao,
}: {
  /** Mude o número para recarregar a lista (ex.: depois de aplicar uma conferência). */
  versao: number;
}) {
  const [itens, setItens] = useState<ConferenciaHistoricoItem[] | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [aberta, setAberta] = useState<ConferenciaHistoricoItem | null>(null);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    setErro(null);
    supabase.rpc(HISTORICO_RPC).then(({ data, error }) => {
      if (cancelado) return;
      if (error) setErro(error.message);
      else setItens(Array.isArray(data) ? (data as ConferenciaHistoricoItem[]) : []);
      setCarregando(false);
    });
    return () => {
      cancelado = true;
    };
  }, [versao, tentativa]);

  return (
    <section className="surface-panel p-4 md:p-6" aria-busy={carregando}>
      <div className="mb-4 flex items-center gap-2.5">
        <h2 className="text-sm font-semibold text-white">Histórico de conferências</h2>
        {carregando && itens !== null && (
          <Loader2 size={14} className="animate-spin text-[#80d7f8]" aria-label="Atualizando" />
        )}
      </div>

      {erro ? (
        <div className="space-y-3">
          <Aviso tipo="erro">Não foi possível carregar o histórico: {erro}</Aviso>
          <BotaoTentarDeNovo onClick={() => setTentativa((t) => t + 1)} />
        </div>
      ) : itens === null ? (
        <div className="space-y-2" role="status" aria-label="Carregando histórico">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-11 animate-pulse rounded-lg bg-white/[0.03]" />
          ))}
        </div>
      ) : itens.length === 0 ? (
        <div className="py-10 text-center text-sm text-[#555]">
          Nenhuma conferência aplicada ainda
        </div>
      ) : (
        <>
          <Tabela
            minWidth={1080}
            colunas={[
              { titulo: "Nº" },
              { titulo: "Aplicada em" },
              { titulo: "Por" },
              { titulo: "Período do relatório" },
              { titulo: "Vendas Payt", direita: true },
              { titulo: "Inseridas", direita: true },
              { titulo: "Corrigidas", direita: true },
              { titulo: "Só no CRM", direita: true },
              { titulo: "" },
            ]}
          >
            {itens.map((c) => (
              <LinhaHistorico key={c.id} c={c} onAbrir={() => setAberta(c)} />
            ))}
          </Tabela>
          <p className="mt-3 text-xs text-[#555]">Clique numa linha para ver o detalhe.</p>
        </>
      )}

      <DetalheConferencia conferencia={aberta} onFechar={() => setAberta(null)} />
    </section>
  );
}

function LinhaHistorico({ c, onAbrir }: { c: ConferenciaHistoricoItem; onAbrir: () => void }) {
  function onKeyDown(e: KeyboardEvent<HTMLTableRowElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onAbrir();
    }
  }
  return (
    <tr
      role="button"
      tabIndex={0}
      aria-label={`Abrir conferência nº ${c.id}`}
      onClick={onAbrir}
      onKeyDown={onKeyDown}
      className={`${TR} group cursor-pointer hover:bg-[rgba(128,215,248,0.04)] focus-visible:bg-[rgba(128,215,248,0.06)] focus-visible:outline-none`}
    >
      <td className={`${TD} font-semibold text-[#80d7f8] tabular-nums`}>{c.id}</td>
      <td className={TD_DATA}>{c.aplicada_em}</td>
      <td className={`${TD} text-[#ddd]`}>{c.usuario || "—"}</td>
      <td className={TD_DATA}>
        {c.periodo_inicio ?? "—"} – {c.periodo_fim ?? "—"}
      </td>
      <td className={TD_NUM}>
        <span className="font-medium text-white">{formatNumber(c.payt?.vendas ?? 0)}</span>
        <span className="text-[#888]"> · {formatCurrency(c.payt?.valor ?? 0)}</span>
      </td>
      <td className={`${TD_NUM} text-[#ddd]`}>{formatNumber(c.qtd_inserir ?? 0)}</td>
      <td className={`${TD_NUM} text-[#ddd]`}>{formatNumber(c.qtd_corrigir ?? 0)}</td>
      <td className={`${TD_NUM} text-[#aaa]`}>{formatNumber(c.qtd_so_crm ?? 0)}</td>
      <td className="py-3.5 pl-1 pr-3 text-right">
        <ChevronRight
          size={15}
          className="inline text-[#444] transition-colors group-hover:text-[#80d7f8]"
        />
      </td>
    </tr>
  );
}

function BotaoTentarDeNovo({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-9 items-center gap-2 rounded-md border border-[#222] bg-[#111] px-3 text-xs font-medium text-[#ccc] transition-colors hover:border-[#80d7f8] hover:text-[#80d7f8]"
    >
      <RefreshCw size={13} />
      Tentar de novo
    </button>
  );
}

/* ─────────────── Detalhe (modal grande) ─────────────── */

function DetalheConferencia({
  conferencia,
  onFechar,
}: {
  conferencia: ConferenciaHistoricoItem | null;
  onFechar: () => void;
}) {
  return (
    <Dialog open={conferencia !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      {conferencia && (
        <DialogPortal>
          <DialogOverlay />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 flex h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-[#1e1e1e] bg-black shadow-2xl focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 md:h-[calc(100dvh-4rem)] md:w-[calc(100%-4rem)]"
          >
            <div className="flex flex-shrink-0 items-start justify-between gap-3 border-b border-[#141414] bg-[#0a0a0a] px-4 py-3.5 md:px-6">
              <DialogPrimitive.Title className="min-w-0 break-words text-sm font-semibold leading-snug text-white md:text-[15px]">
                Conferência nº {conferencia.id}
                <span className="font-normal text-[#888]">
                  {" — "}aplicada em {conferencia.aplicada_em} por {conferencia.usuario || "—"}
                </span>
              </DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label="Fechar"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md border border-[#222] bg-[#111] text-[#888] transition-colors hover:border-[#80d7f8] hover:text-[#80d7f8]"
              >
                <X size={15} />
              </DialogPrimitive.Close>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              <ConteudoDetalhe id={conferencia.id} />
            </div>
          </DialogPrimitive.Content>
        </DialogPortal>
      )}
    </Dialog>
  );
}

type AbaDetalhe = "inseridas" | "corrigidas";

function ConteudoDetalhe({ id }: { id: number }) {
  const [detalhe, setDetalhe] = useState<ConferenciaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [aba, setAba] = useState<AbaDetalhe>("inseridas");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    let cancelado = false;
    setDetalhe(null);
    setErro(null);
    supabase.rpc(DETALHE_RPC, { p_id: id }).then(({ data, error }) => {
      if (cancelado) return;
      if (error) return setErro(error.message);
      // A função devolve null quando o número não existe.
      if (!data) return setErro(`a conferência nº ${id} não foi encontrada.`);
      const d = data as ConferenciaDetalhe;
      const pronto: ConferenciaDetalhe = {
        ...d,
        inseridas: d.inseridas ?? [],
        corrigidas: d.corrigidas ?? [],
      };
      setDetalhe(pronto);
      setAba(
        pronto.inseridas.length === 0 && pronto.corrigidas.length > 0 ? "corrigidas" : "inseridas",
      );
    });
    return () => {
      cancelado = true;
    };
  }, [id, tentativa]);

  const inseridas = useMemo(
    () => (detalhe?.inseridas ?? []).filter((v) => combinaComBusca(busca, v.nome, v.telefone)),
    [detalhe, busca],
  );
  const corrigidas = useMemo(
    // As corrigidas não trazem telefone: a busca nelas é só pelo nome.
    () => (detalhe?.corrigidas ?? []).filter((v) => combinaComBusca(busca, v.nome, null)),
    [detalhe, busca],
  );

  if (erro) {
    return (
      <div className="space-y-3">
        <Aviso tipo="erro">Não foi possível carregar o detalhe: {erro}</Aviso>
        <BotaoTentarDeNovo onClick={() => setTentativa((t) => t + 1)} />
      </div>
    );
  }

  if (!detalhe) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <div className="flex items-center gap-2.5 text-sm text-[#888]">
          <Loader2 size={16} className="animate-spin text-[#80d7f8]" />
          Carregando a conferência…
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

  const r = detalhe.resumo;
  const buscando = busca.trim() !== "";
  const total = (filtradas: number, todas: number) =>
    buscando ? `${formatNumber(filtradas)} de ${formatNumber(todas)}` : todas;
  const listaAtual = aba === "inseridas" ? inseridas : corrigidas;
  const totalDaAba = aba === "inseridas" ? detalhe.inseridas.length : detalhe.corrigidas.length;

  return (
    <div className="space-y-6">
      <Resumo
        r={r}
        aplicado
        qtd={{
          inserir: r.qtd_inserir ?? detalhe.inseridas.length,
          corrigir: r.qtd_corrigir ?? detalhe.corrigidas.length,
          soCrm: r.qtd_so_crm ?? 0,
        }}
      />
      <FrontRecuperacao r={r} />

      <section className="surface-panel p-4 md:p-6">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Abas
            prefixo="detalhe"
            rotulo="Vendas desta conferência"
            ativa={aba}
            onChange={setAba}
            abas={[
              {
                id: "inseridas",
                titulo: "Vendas inseridas",
                total: total(inseridas.length, detalhe.inseridas.length),
              },
              {
                id: "corrigidas",
                titulo: "Vendas corrigidas",
                total: total(corrigidas.length, detalhe.corrigidas.length),
              },
            ]}
          />
          <div className="relative w-full lg:w-80">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#444]"
            />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou telefone…"
              aria-label="Buscar por nome ou telefone"
              className="h-9 w-full rounded-lg border border-[#1e1e1e] bg-[#0a0a0a] pl-9 pr-3 text-sm text-white placeholder-[#444] transition-colors focus:border-[#80d7f8]"
            />
          </div>
        </div>

        <PainelAba prefixo="detalhe" aba={aba}>
          {listaAtual.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#555]">
              {totalDaAba === 0
                ? aba === "inseridas"
                  ? "Nenhuma venda inserida nesta conferência"
                  : "Nenhuma venda corrigida nesta conferência"
                : aba === "corrigidas" && pareceTelefone(busca)
                  ? "Nas vendas corrigidas a busca é só pelo nome"
                  : `Nenhuma venda encontrada para “${busca.trim()}”`}
            </div>
          ) : aba === "inseridas" ? (
            <TabelaInseridas itens={inseridas} />
          ) : (
            <TabelaCorrigidas itens={corrigidas} />
          )}
        </PainelAba>
      </section>
    </div>
  );
}

/* ─────────────── Tabelas do detalhe ─────────────── */

function TabelaInseridas({ itens }: { itens: VendaInserida[] }) {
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
        <tr key={`${v.crm_id}-${v.codigo}`} className={TR}>
          <td className={TD_DATA}>{v.data ?? "—"}</td>
          <td className={`${TD} text-[#ddd]`}>{v.nome || "—"}</td>
          <td className={`${TD} font-mono text-xs text-[#aaa]`}>{v.telefone || "—"}</td>
          <td className={TD}>
            <ProdutoBadge produto={v.produto} />
          </td>
          <td className={`${TD_NUM} text-[#aaa]`}>{frascosTxt(v.frascos)}</td>
          <td className={`${TD_NUM} font-medium text-white`}>{valorCrmTxt(v.valor)}</td>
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

function TabelaCorrigidas({ itens }: { itens: VendaCorrigida[] }) {
  return (
    <Tabela
      minWidth={760}
      colunas={[
        { titulo: "Data" },
        { titulo: "Nome" },
        { titulo: "Produto" },
        { titulo: "Alterações" },
      ]}
    >
      {itens.map((v) => (
        <tr key={`${v.crm_id}-${v.codigo}`} className={TR}>
          <td className={`${TD_DATA} align-top`}>{v.data ?? "—"}</td>
          <td className={`${TD} align-top text-[#ddd]`}>{v.nome || "—"}</td>
          <td className={`${TD} align-top`}>
            <ProdutoBadge produto={v.produto} />
          </td>
          <td className={`${TD} align-top`}>
            <div className="space-y-1">
              {v.campos?.horario && (
                <Alteracao rotulo="Horário" campo={v.campos.horario} fmt={(x) => x} />
              )}
              {v.campos?.valor && (
                <Alteracao rotulo="Valor" campo={v.campos.valor} fmt={valorCrmTxt} />
              )}
              {v.campos?.source && (
                <Alteracao rotulo="Source" campo={v.campos.source} fmt={(x) => x || "—"} />
              )}
              {v.campos?.upsell && (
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

/* ─────────────── Apoio ─────────────── */

/** "R$399,93" (texto do CRM) → "R$ 399,93", o mesmo formato de moeda do resto da tela. */
function valorCrmTxt(valor: string | null): string {
  if (!valor) return "—";
  const limpo = valor
    .replace(/R\$\s*/g, "")
    .replace(/\./g, "")
    .replace(",", ".")
    .trim();
  const n = Number(limpo);
  // Se não der para ler como número, mostra o texto do CRM como veio.
  return limpo !== "" && Number.isFinite(n) ? formatCurrency(n) : valor;
}

/** "5 Frascos" → "5" (a coluna já se chama Frascos). */
function frascosTxt(frascos: string | null): string {
  if (!frascos) return "—";
  const m = /^\s*(\d+)\s*frascos?\s*$/i.exec(frascos);
  return m ? formatNumber(Number(m[1])) : frascos;
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function pareceTelefone(busca: string): boolean {
  return /\d/.test(busca) && /^[\d\s()+.-]+$/.test(busca.trim());
}

/** Busca por nome (sem diferenciar maiúsculas e acentos) ou por telefone (só os dígitos). */
function combinaComBusca(busca: string, nome: string | null, telefone: string | null): boolean {
  const termo = semAcento(busca).trim().replace(/\s+/g, " ");
  if (termo === "") return true;
  if (
    semAcento(nome ?? "")
      .replace(/\s+/g, " ")
      .includes(termo)
  )
    return true;
  if (!telefone || !pareceTelefone(busca)) return false;
  return telefone.replace(/\D/g, "").includes(busca.replace(/\D/g, ""));
}
