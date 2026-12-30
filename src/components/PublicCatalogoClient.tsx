"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Fish,
  Loader2,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { ImageLightbox } from "@/components/ImageLightbox";
import { formatCurrency } from "@/lib/format";
import type { LinkCatalogoPublicoDTO, PeixeCatalogoPublicoDTO } from "@/types";

interface PublicCatalogoClientProps {
  link: LinkCatalogoPublicoDTO;
  initialPeixes: PeixeCatalogoPublicoDTO[];
}

type Filtro = "todos" | "disponiveis";

export function PublicCatalogoClient({
  link,
  initialPeixes,
}: PublicCatalogoClientProps) {
  const router = useRouter();
  const [peixes, setPeixes] = useState<PeixeCatalogoPublicoDTO[]>(initialPeixes);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("disponiveis");
  const [quantidades, setQuantidades] = useState<Record<number, number>>({});
  const [fotoZoom, setFotoZoom] = useState<{ src: string; alt: string } | null>(
    null
  );

  // Modal final de identificação do cliente e confirmação
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [nomeCliente, setNomeCliente] = useState("");
  const [contatoCliente, setContatoCliente] = useState("");
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const peixesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return peixes.filter((peixe) => {
      const matchTexto = !termo || peixe.nome.toLowerCase().includes(termo);
      if (!matchTexto) return false;
      if (filtro === "disponiveis") return peixe.disponivel;
      return true;
    });
  }, [peixes, busca, filtro]);

  const resumo = useMemo(() => {
    const itens: Array<{
      peixe: PeixeCatalogoPublicoDTO;
      quantidade: number;
    }> = [];
    let totalUnidades = 0;
    let valorTotal = 0;

    for (const peixe of peixes) {
      const qty = quantidades[peixe.id] ?? 0;
      if (qty > 0 && peixe.disponivel) {
        itens.push({ peixe, quantidade: qty });
        totalUnidades += qty;
        valorTotal += qty * peixe.preco;
      }
    }

    return {
      itens,
      totalUnidades,
      valorTotal: Math.round(valorTotal * 100) / 100,
    };
  }, [peixes, quantidades]);

  function atualizarQuantidade(
    peixe: PeixeCatalogoPublicoDTO,
    novaQuantidade: number
  ) {
    if (!peixe.disponivel) return;
    const valorSeguro = Math.max(
      0,
      Math.min(Math.floor(novaQuantidade || 0), 100000)
    );
    setQuantidades((prev) => {
      if (valorSeguro === 0) {
        const next = { ...prev };
        delete next[peixe.id];
        return next;
      }
      return { ...prev, [peixe.id]: valorSeguro };
    });
  }

  async function recarregarCatalogo() {
    try {
      const res = await fetch(`/api/catalogo/${link.token}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.peixes)) {
        setPeixes(data.peixes);
      }
    } catch {
      // ignore
    }
  }

  async function handleConfirmarPedido(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (resumo.itens.length === 0) {
      setErro("Selecione pelo menos um peixe.");
      return;
    }

    if (nomeCliente.trim().length < 2) {
      setErro("Por favor, informe seu nome para registrar o pedido.");
      return;
    }

    setEnviando(true);
    try {
      const response = await fetch(`/api/catalogo/${link.token}/pedidos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomeCliente: nomeCliente.trim(),
          contatoCliente: contatoCliente.trim() || null,
          observacao: observacao.trim() || null,
          itens: resumo.itens.map((i) => ({
            peixeId: i.peixe.id,
            quantidade: i.quantidade,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível enviar o pedido.");
        await recarregarCatalogo();
        setEnviando(false);
        return;
      }

      router.push(`/c/${link.token}/pedido/${data.pedidoRef}`);
    } catch {
      setErro("Erro de conexão ao enviar pedido. Tente novamente.");
      setEnviando(false);
    }
  }

  const totalDisponiveis = useMemo(
    () => peixes.filter((p) => p.disponivel).length,
    [peixes]
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-36 sm:pb-32">
      {/* Cabeçalho limpo do catálogo */}
      <header className="border-b border-aqua-100 bg-gradient-to-r from-aqua-900 via-aqua-800 to-cyan-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur sm:h-11 sm:w-11">
              <Fish className="h-5 w-5 text-cyan-200 sm:h-6 sm:w-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                Aquarius Piscicultura
              </span>
              <h1 className="truncate text-lg font-bold leading-tight sm:text-2xl">
                {link.titulo || "Catálogo de Peixes Ornamentais"}
              </h1>
            </div>
          </div>

          {link.mensagemBoasVindas && (
            <p className="mt-2.5 max-w-2xl text-xs text-cyan-100/90 sm:mt-3 sm:text-sm">
              {link.mensagemBoasVindas}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 pt-4 sm:px-6 sm:pt-6">
        {/* Busca e filtro */}
        <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-3.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar peixe pelo nome..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-aqua-500 focus:bg-white focus:ring-2 focus:ring-aqua-500/20 sm:py-2"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca("")}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-xs text-slate-500">
              {totalDisponiveis} disponíveis
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {(
                [
                  { value: "disponiveis", label: "Disponíveis" },
                  { value: "todos", label: "Todos" },
                ] as const
              ).map((op) => (
                <button
                  key={op.value}
                  type="button"
                  onClick={() => setFiltro(op.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:py-1 ${
                    filtro === op.value
                      ? "bg-white text-aqua-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Lista Mobile-First em Cards (< md) */}
        <div className="space-y-2.5 md:hidden">
          {peixesFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              Nenhum peixe encontrado.
            </div>
          ) : (
            peixesFiltrados.map((peixe) => {
              const qty = quantidades[peixe.id] ?? 0;
              const subtotal = Math.round(qty * peixe.preco * 100) / 100;

              return (
                <div
                  key={peixe.id}
                  className={`rounded-2xl border p-3.5 shadow-sm transition ${
                    qty > 0
                      ? "border-aqua-300 bg-aqua-50/55 ring-1 ring-aqua-200"
                      : peixe.disponivel
                      ? "border-slate-200 bg-white"
                      : "border-slate-200 bg-slate-50/70 opacity-70"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {peixe.imagemUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFotoZoom({
                            src: peixe.imagemUrl!,
                            alt: peixe.nome,
                          })
                        }
                        aria-label={`Ampliar foto de ${peixe.nome}`}
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 active:scale-95 transition"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={peixe.imagemUrl}
                          alt={peixe.nome}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-aqua-50/70 text-aqua-400">
                        <Fish className="h-6 w-6" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug text-slate-900">
                        {peixe.nome}
                      </p>
                      <p className="mt-1 text-base font-bold text-aqua-700">
                        {formatCurrency(peixe.preco)}{" "}
                        <span className="text-[11px] font-normal text-slate-400">
                          / un.
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                    {peixe.disponivel ? (
                      <>
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
                          <button
                            type="button"
                            disabled={qty <= 0}
                            onClick={() => atualizarQuantidade(peixe, qty - 1)}
                            aria-label={`Diminuir ${peixe.nome}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition active:bg-slate-200 disabled:opacity-35"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            min={0}
                            value={qty === 0 ? "" : qty}
                            placeholder="0"
                            aria-label={`Quantidade de ${peixe.nome}`}
                            onChange={(e) =>
                              atualizarQuantidade(peixe, Number(e.target.value))
                            }
                            className="w-16 border-0 bg-transparent text-center text-base font-bold text-slate-900 outline-none placeholder:text-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => atualizarQuantidade(peixe, qty + 1)}
                            aria-label={`Aumentar ${peixe.nome}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-aqua-700 transition active:bg-aqua-100"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="text-right">
                          <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            Subtotal
                          </span>
                          <span
                            className={`text-sm font-bold ${
                              qty > 0 ? "text-aqua-800" : "text-slate-300"
                            }`}
                          >
                            {formatCurrency(subtotal)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs italic text-slate-400">
                        Indisponível no momento
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tabela Desktop (md+): Nome (com foto) | Valor (R$) | Quantidade | Pedido (R$) */}
        <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Nome</th>
                  <th className="px-5 py-3.5">Valor (R$)</th>
                  <th className="px-5 py-3.5 text-center">Quantidade</th>
                  <th className="px-5 py-3.5 text-right">Pedido (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {peixesFiltrados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-12 text-center text-sm text-slate-500"
                    >
                      Nenhum peixe encontrado.
                    </td>
                  </tr>
                ) : (
                  peixesFiltrados.map((peixe) => {
                    const qty = quantidades[peixe.id] ?? 0;
                    const subtotal = Math.round(qty * peixe.preco * 100) / 100;

                    return (
                      <tr
                        key={peixe.id}
                        className={`transition ${
                          qty > 0
                            ? "bg-aqua-50/55"
                            : peixe.disponivel
                            ? "hover:bg-slate-50/80"
                            : "bg-slate-50/40 text-slate-400"
                        }`}
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            {peixe.imagemUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setFotoZoom({
                                    src: peixe.imagemUrl!,
                                    alt: peixe.nome,
                                  })
                                }
                                title="Clique para ampliar"
                                className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 transition hover:scale-105"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={peixe.imagemUrl}
                                  alt={peixe.nome}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-aqua-50/60 text-aqua-400">
                                <Fish className="h-5 w-5" />
                              </div>
                            )}
                            <span className="font-semibold text-slate-900">
                              {peixe.nome}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3 font-semibold text-slate-800">
                          {formatCurrency(peixe.preco)}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3 text-center">
                          {peixe.disponivel ? (
                            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
                              <button
                                type="button"
                                disabled={qty <= 0}
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty - 1)
                                }
                                aria-label={`Diminuir ${peixe.nome}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                value={qty === 0 ? "" : qty}
                                placeholder="0"
                                aria-label={`Quantidade de ${peixe.nome}`}
                                onChange={(e) =>
                                  atualizarQuantidade(
                                    peixe,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 border-0 bg-transparent text-center text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-300"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty + 1)
                                }
                                aria-label={`Aumentar ${peixe.nome}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-aqua-700 transition hover:bg-aqua-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs italic text-slate-400">
                              Indisponível
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3 text-right font-semibold">
                          <span
                            className={
                              qty > 0 ? "text-aqua-700" : "text-slate-300"
                            }
                          >
                            {formatCurrency(subtotal)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Barra fixa resumida do pedido (otimizada para polegar no celular) */}
      {resumo.itens.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-aqua-200 bg-white/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl shadow-aqua-950/15 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pt-3 sm:px-6 sm:pt-3.5">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aqua-100 text-aqua-700 sm:flex">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 sm:text-sm sm:font-bold sm:text-slate-900">
                  {resumo.itens.length}{" "}
                  {resumo.itens.length === 1 ? "espécie" : "espécies"} •{" "}
                  {resumo.totalUnidades}{" "}
                  {resumo.totalUnidades === 1 ? "peixe" : "peixes"}
                </p>
                <p className="text-lg font-bold leading-tight text-aqua-700 sm:hidden">
                  {formatCurrency(resumo.valorTotal)}
                </p>
                <p className="hidden max-w-xs truncate text-xs text-slate-500 sm:block">
                  {resumo.itens
                    .map((i) => `${i.quantidade}× ${i.peixe.nome}`)
                    .join(", ")}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-4">
              <div className="hidden text-right sm:block">
                <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Total
                </span>
                <span className="text-lg font-bold text-aqua-700">
                  {formatCurrency(resumo.valorTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setErro(null);
                  setCheckoutOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] hover:bg-aqua-700 sm:py-2.5"
              >
                Finalizar Pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal final: cliente informa o próprio nome e envia o pedido */}
      <Modal
        open={checkoutOpen}
        onClose={() => !enviando && setCheckoutOpen(false)}
        title="Finalizar Pedido"
        subtitle="Informe seu nome para registrarmos seu pedido."
        maxWidthClass="max-w-lg"
      >
        {erro && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Resumo do seu pedido
          </p>
          <div className="max-h-40 space-y-1.5 overflow-y-auto">
            {resumo.itens.map(({ peixe, quantidade }) => (
              <div
                key={peixe.id}
                className="flex items-center justify-between gap-2 text-xs text-slate-700"
              >
                <span className="min-w-0 truncate">
                  <strong>{quantidade}×</strong> {peixe.nome}
                </span>
                <span className="shrink-0 font-semibold text-slate-900">
                  {formatCurrency(quantidade * peixe.preco)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
            <span>Total</span>
            <span className="text-aqua-700">
              {formatCurrency(resumo.valorTotal)}
            </span>
          </div>
        </div>

        <form onSubmit={handleConfirmarPedido} className="space-y-3.5">
          <div>
            <label
              htmlFor="cliente-nome"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Seu nome completo *
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="cliente-nome"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoFocus
                value={nomeCliente}
                onChange={(e) => setNomeCliente(e.target.value)}
                placeholder="Digite seu nome para identificar o pedido"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cliente-contato"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              WhatsApp / Telefone{" "}
              <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="cliente-contato"
                type="tel"
                inputMode="tel"
                maxLength={60}
                value={contatoCliente}
                onChange={(e) => setContatoCliente(e.target.value)}
                placeholder="(81) 99999-9999"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cliente-obs"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Observação{" "}
              <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <textarea
              id="cliente-obs"
              rows={2}
              maxLength={500}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: Melhor horário para retirada ou entrega"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={enviando}
              onClick={() => setCheckoutOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Pedido
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <ImageLightbox
        src={fotoZoom?.src ?? null}
        alt={fotoZoom?.alt ?? ""}
        onClose={() => setFotoZoom(null)}
      />
    </div>
  );
}
