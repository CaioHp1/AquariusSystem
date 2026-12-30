"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowRight,
  Check,
  CheckCircle2,
  Fish,
  Loader2,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Type,
  User,
  X,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { ImageLightbox } from "@/components/ImageLightbox";
import { formatCurrency } from "@/lib/format";
import {
  detectarCategoriaPeixe,
  letraInicialPeixe,
  normalizarBusca,
  ORDEM_CATEGORIAS,
  type CategoriaPeixe,
} from "@/lib/categorias";
import type { LinkCatalogoPublicoDTO, PeixeCatalogoPublicoDTO } from "@/types";

interface PublicCatalogoClientProps {
  link: LinkCatalogoPublicoDTO;
  initialPeixes: PeixeCatalogoPublicoDTO[];
}

type Filtro = "disponiveis" | "selecionados" | "todos";
type Ordenacao = "az" | "menor_preco" | "maior_preco";

export function PublicCatalogoClient({
  link,
  initialPeixes,
}: PublicCatalogoClientProps) {
  const router = useRouter();
  const [peixes, setPeixes] = useState<PeixeCatalogoPublicoDTO[]>(initialPeixes);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("disponiveis");
  const [categoriaAtiva, setCategoriaAtiva] = useState<CategoriaPeixe | "TODAS">(
    "TODAS"
  );
  const [letraAtiva, setLetraAtiva] = useState<string>("TODAS");
  const [ordenacao, setOrdenacao] = useState<Ordenacao>("az");
  const [letraGrande, setLetraGrande] = useState(false);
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

  const peixesComMeta = useMemo(() => {
    return peixes.map((peixe) => ({
      ...peixe,
      _norm: normalizarBusca(peixe.nome),
      _categoria: detectarCategoriaPeixe(peixe.nome),
      _letra: letraInicialPeixe(peixe.nome),
    }));
  }, [peixes]);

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

  // Base filtrada pelo modo principal (Disponíveis / Meu pedido / Todos)
  const peixesBaseModo = useMemo(() => {
    return peixesComMeta.filter((peixe) => {
      if (filtro === "selecionados") return (quantidades[peixe.id] ?? 0) > 0;
      if (filtro === "disponiveis") return peixe.disponivel;
      return true;
    });
  }, [peixesComMeta, filtro, quantidades]);

  // Categorias existentes com contagem
  const categoriasDisponiveis = useMemo(() => {
    const contagem = new Map<CategoriaPeixe, number>();
    for (const p of peixesBaseModo) {
      contagem.set(p._categoria, (contagem.get(p._categoria) ?? 0) + 1);
    }
    return ORDEM_CATEGORIAS.filter((cat) => (contagem.get(cat) ?? 0) > 0).map(
      (cat) => ({
        nome: cat,
        count: contagem.get(cat) ?? 0,
      })
    );
  }, [peixesBaseModo]);

  // Letras iniciais existentes dentro da categoria atual
  const letrasDisponiveis = useMemo(() => {
    const setLetras = new Set<string>();
    for (const p of peixesBaseModo) {
      if (categoriaAtiva !== "TODAS" && p._categoria !== categoriaAtiva) {
        continue;
      }
      setLetras.add(p._letra);
    }
    return Array.from(setLetras).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [peixesBaseModo, categoriaAtiva]);

  const peixesFiltrados = useMemo(() => {
    const termo = normalizarBusca(busca);

    const filtrados = peixesBaseModo.filter((peixe) => {
      if (termo && !peixe._norm.includes(termo)) return false;
      if (categoriaAtiva !== "TODAS" && peixe._categoria !== categoriaAtiva) {
        return false;
      }
      if (letraAtiva !== "TODAS" && peixe._letra !== letraAtiva) {
        return false;
      }
      return true;
    });

    return [...filtrados].sort((a, b) => {
      if (ordenacao === "menor_preco") {
        if (a.preco !== b.preco) return a.preco - b.preco;
      } else if (ordenacao === "maior_preco") {
        if (a.preco !== b.preco) return b.preco - a.preco;
      }
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [peixesBaseModo, busca, categoriaAtiva, letraAtiva, ordenacao]);

  const temFiltroAtivo =
    busca.trim().length > 0 ||
    categoriaAtiva !== "TODAS" ||
    letraAtiva !== "TODAS" ||
    filtro === "selecionados";

  function limparTodosFiltros() {
    setBusca("");
    setCategoriaAtiva("TODAS");
    setLetraAtiva("TODAS");
    if (filtro === "selecionados") setFiltro("disponiveis");
  }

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
      setErro("Escolha pelo menos um peixe antes de finalizar.");
      return;
    }

    if (nomeCliente.trim().length < 2) {
      setErro("Por favor, digite seu nome para identificarmos seu pedido.");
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
      setErro("Erro de conexão. Verifique sua internet e tente novamente.");
      setEnviando(false);
    }
  }

  const totalDisponiveis = useMemo(
    () => peixes.filter((p) => p.disponivel).length,
    [peixes]
  );

  const clsNome = letraGrande
    ? "text-lg sm:text-xl font-bold leading-snug text-slate-950"
    : "text-base sm:text-lg font-bold leading-snug text-slate-950";
  const clsPreco = letraGrande
    ? "text-xl sm:text-2xl font-extrabold text-aqua-800"
    : "text-lg sm:text-xl font-extrabold text-aqua-800";

  return (
    <div className="min-h-screen bg-slate-100/80 pb-40 sm:pb-36">
      {/* Cabeçalho de alto contraste com botão Letra Maior */}
      <header className="border-b-4 border-aqua-400 bg-gradient-to-r from-aqua-950 via-aqua-900 to-cyan-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-slate-950 shadow-md ring-2 ring-cyan-300/70 sm:h-16 sm:w-16">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-aquarius.jpg"
                  alt="Aquarius Piscicultura"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wider text-cyan-200">
                  Aquarius Piscicultura
                </span>
                <h1 className="text-xl font-extrabold leading-tight sm:text-2xl">
                  {link.titulo || "Catálogo de Peixes Ornamentais"}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLetraGrande((v) => !v)}
              aria-pressed={letraGrande}
              className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                letraGrande
                  ? "border-amber-300 bg-amber-300 text-slate-950"
                  : "border-white/35 bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Type className="h-4 w-4" />
              {letraGrande ? "Letra Normal" : "Letra Maior (A+)"}
            </button>
          </div>

          {link.mensagemBoasVindas && (
            <p
              className={`mt-3 max-w-2xl text-cyan-50 ${
                letraGrande ? "text-base" : "text-sm sm:text-base"
              }`}
            >
              {link.mensagemBoasVindas}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 pt-4 sm:px-6 sm:pt-6">
        {/* Guia simples de 3 passos */}
        <section
          aria-label="Como fazer seu pedido"
          className="mb-4 rounded-2xl border-2 border-aqua-200 bg-white p-3.5 shadow-sm sm:mb-5 sm:p-4"
        >
          <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-aqua-800 sm:text-sm">
            Como fazer seu pedido em 3 passos simples:
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
            <div className="flex items-center gap-2.5 rounded-xl bg-aqua-50/70 px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-aqua-700 text-sm font-extrabold text-white">
                1
              </span>
              <span
                className={`font-semibold text-slate-800 ${
                  letraGrande ? "text-base" : "text-sm"
                }`}
              >
                Toque em <strong>+ Adicionar</strong> nos peixes
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-aqua-50/70 px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-aqua-700 text-sm font-extrabold text-white">
                2
              </span>
              <span
                className={`font-semibold text-slate-800 ${
                  letraGrande ? "text-base" : "text-sm"
                }`}
              >
                Escolha a quantidade desejada
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-extrabold text-white">
                3
              </span>
              <span
                className={`font-semibold text-slate-800 ${
                  letraGrande ? "text-base" : "text-sm"
                }`}
              >
                Toque em <strong>Finalizar Pedido</strong> abaixo
              </span>
            </div>
          </div>
        </section>

        {/* Painel de Busca + Categorias + Letras A-Z + Ordenação */}
        <section
          aria-label="Filtros do catálogo"
          className="mb-4 space-y-3.5 rounded-2xl border-2 border-slate-200 bg-white p-3.5 shadow-sm sm:mb-5 sm:p-4"
        >
          {/* Busca sem acento + Ordenação */}
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Digite o nome do peixe (ex: Tetra, Betta, Acará...)"
                className={`w-full rounded-xl border-2 border-slate-300 bg-slate-50 py-3 pl-12 pr-24 text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-aqua-600 focus:bg-white focus:ring-2 focus:ring-aqua-500/20 ${
                  letraGrande ? "text-lg" : "text-base"
                }`}
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  className="absolute right-2.5 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                  Limpar
                </button>
              )}
            </div>

            <div className="relative flex items-center sm:w-56">
              <ArrowDownUp className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-500" />
              <select
                aria-label="Ordenar peixes"
                value={ordenacao}
                onChange={(e) => setOrdenacao(e.target.value as Ordenacao)}
                className="w-full rounded-xl border-2 border-slate-300 bg-slate-50 py-3 pl-10 pr-3 text-sm font-bold text-slate-800 outline-none focus:border-aqua-600 focus:bg-white"
              >
                <option value="az">Ordem: A até Z</option>
                <option value="menor_preco">Menor preço primeiro</option>
                <option value="maior_preco">Maior preço primeiro</option>
              </select>
            </div>
          </div>

          {/* Abas principais: Disponíveis / Meu pedido */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFiltro("disponiveis");
              }}
              className={`flex-1 rounded-xl border-2 px-3 py-2.5 text-center text-sm font-bold transition sm:flex-none sm:px-4 ${
                filtro === "disponiveis"
                  ? "border-aqua-700 bg-aqua-700 text-white shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              Disponíveis ({totalDisponiveis})
            </button>

            <button
              type="button"
              onClick={() => {
                setFiltro("selecionados");
                setCategoriaAtiva("TODAS");
                setLetraAtiva("TODAS");
              }}
              className={`flex-1 rounded-xl border-2 px-3 py-2.5 text-center text-sm font-bold transition sm:flex-none sm:px-4 ${
                filtro === "selecionados"
                  ? "border-emerald-700 bg-emerald-600 text-white shadow-sm"
                  : resumo.itens.length > 0
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Meu pedido ({resumo.itens.length})
            </button>

            <button
              type="button"
              onClick={() => setFiltro("todos")}
              className={`rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition sm:px-4 ${
                filtro === "todos"
                  ? "border-aqua-700 bg-aqua-700 text-white shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Todos
            </button>
          </div>

          {/* Filtro por Tipo / Categoria de Peixe */}
          {categoriasDisponiveis.length > 1 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">
                Filtrar por tipo de peixe:
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                <button
                  type="button"
                  onClick={() => {
                    setCategoriaAtiva("TODAS");
                    setLetraAtiva("TODAS");
                  }}
                  className={`shrink-0 rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                    categoriaAtiva === "TODAS"
                      ? "border-aqua-700 bg-aqua-700 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-800 hover:border-aqua-300 hover:bg-aqua-50/50"
                  }`}
                >
                  Todos os tipos ({peixesBaseModo.length})
                </button>

                {categoriasDisponiveis.map((cat) => (
                  <button
                    key={cat.nome}
                    type="button"
                    onClick={() => {
                      setCategoriaAtiva((curr) =>
                        curr === cat.nome ? "TODAS" : cat.nome
                      );
                      setLetraAtiva("TODAS");
                    }}
                    className={`shrink-0 rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                      categoriaAtiva === cat.nome
                        ? "border-aqua-700 bg-aqua-700 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-800 hover:border-aqua-300 hover:bg-aqua-50/50"
                    }`}
                  >
                    {cat.nome}{" "}
                    <span
                      className={
                        categoriaAtiva === cat.nome
                          ? "text-cyan-100"
                          : "text-slate-500"
                      }
                    >
                      ({cat.count})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Atalho rápido por Letra Inicial (A–Z) */}
          {letrasDisponiveis.length > 3 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-600">
                Ou escolha a primeira letra do nome:
              </p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                <button
                  type="button"
                  onClick={() => setLetraAtiva("TODAS")}
                  className={`shrink-0 rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                    letraAtiva === "TODAS"
                      ? "border-slate-800 bg-slate-800 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Todas
                </button>
                {letrasDisponiveis.map((letra) => (
                  <button
                    key={letra}
                    type="button"
                    onClick={() =>
                      setLetraAtiva((curr) => (curr === letra ? "TODAS" : letra))
                    }
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-extrabold transition ${
                      letraAtiva === letra
                        ? "border-aqua-700 bg-aqua-700 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-800 hover:border-aqua-400 hover:bg-aqua-50"
                    }`}
                  >
                    {letra}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Faixa indicando filtro ativo + botão fácil para mostrar tudo de volta */}
        {temFiltroAtivo && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-aqua-200 bg-aqua-50 px-4 py-2.5 text-sm text-aqua-950">
            <span className="font-semibold">
              Mostrando <strong>{peixesFiltrados.length}</strong>{" "}
              {peixesFiltrados.length === 1 ? "peixe" : "peixes"}
              {categoriaAtiva !== "TODAS" ? ` em ${categoriaAtiva}` : ""}
              {letraAtiva !== "TODAS" ? ` com a letra "${letraAtiva}"` : ""}
              {busca.trim() ? ` contendo "${busca.trim()}"` : ""}
            </span>
            <button
              type="button"
              onClick={limparTodosFiltros}
              className="inline-flex items-center gap-1.5 rounded-lg bg-aqua-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-aqua-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Mostrar todos os peixes
            </button>
          </div>
        )}

        {/* Lista de Peixes em Cards grandes, legíveis e sem rolagem horizontal */}
        <div className="space-y-3">
          {peixesFiltrados.length === 0 ? (
            <div className="rounded-2xl border-2 border-slate-200 bg-white px-5 py-12 text-center">
              <p className="text-base font-bold text-slate-800">
                {filtro === "selecionados"
                  ? "Você ainda não adicionou nenhum peixe ao seu pedido."
                  : "Nenhum peixe encontrado com esse filtro."}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Toque no botão abaixo para ver todos os peixes disponíveis.
              </p>
              <button
                type="button"
                onClick={limparTodosFiltros}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-aqua-700 px-5 py-3 text-sm font-bold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                Ver todos os peixes disponíveis
              </button>
            </div>
          ) : (
            peixesFiltrados.map((peixe) => {
              const qty = quantidades[peixe.id] ?? 0;
              const subtotal = Math.round(qty * peixe.preco * 100) / 100;
              const selecionado = qty > 0;

              return (
                <article
                  key={peixe.id}
                  className={`rounded-2xl border-2 p-4 shadow-sm transition sm:p-5 ${
                    selecionado
                      ? "border-emerald-500 bg-emerald-50/45 shadow-md"
                      : peixe.disponivel
                      ? "border-slate-200 bg-white hover:border-aqua-300"
                      : "border-slate-200 bg-slate-100/80 opacity-75"
                  }`}
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    {/* Foto + Nome + Preço */}
                    <div className="flex items-start gap-3.5 sm:items-center sm:gap-4">
                      {peixe.imagemUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFotoZoom({
                              src: peixe.imagemUrl!,
                              alt: peixe.nome,
                            })
                          }
                          aria-label={`Ver foto ampliada de ${peixe.nome}`}
                          className="group relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100 shadow-sm transition active:scale-95 sm:h-20 sm:w-20"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={peixe.imagemUrl}
                            alt={peixe.nome}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 py-0.5 text-center text-[10px] font-bold text-white">
                            Ver foto
                          </span>
                        </button>
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-aqua-100 bg-aqua-50 text-aqua-500 sm:h-[72px] sm:w-[72px]">
                          <Fish className="h-8 w-8" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                            {peixe._categoria}
                          </span>
                          {selecionado && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                              <Check className="h-3.5 w-3.5" />
                              No seu pedido
                            </span>
                          )}
                        </div>
                        <h2 className={clsNome}>{peixe.nome}</h2>
                        <p className="mt-1 flex items-baseline gap-1.5">
                          <span className={clsPreco}>
                            {formatCurrency(peixe.preco)}
                          </span>
                          <span className="text-sm font-medium text-slate-600">
                            cada peixe
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Controles de quantidade grandes e simples */}
                    <div className="border-t-2 border-slate-100 pt-3.5 md:border-t-0 md:pt-0">
                      {!peixe.disponivel ? (
                        <div className="rounded-xl bg-slate-200 px-4 py-3 text-center text-sm font-bold text-slate-600">
                          Indisponível no momento
                        </div>
                      ) : !selecionado ? (
                        <button
                          type="button"
                          onClick={() => atualizarQuantidade(peixe, 1)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-aqua-700 px-6 py-3.5 text-base font-bold text-white shadow-sm transition active:scale-[0.98] hover:bg-aqua-800 md:w-auto"
                        >
                          <Plus className="h-5 w-5" />
                          Adicionar ao pedido
                        </button>
                      ) : (
                        <div className="flex flex-col gap-2.5 md:items-end">
                          <div className="flex items-center justify-between gap-3">
                            <div className="inline-flex items-center rounded-xl border-2 border-emerald-500 bg-white p-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty - 1)
                                }
                                aria-label={`Diminuir quantidade de ${peixe.nome}`}
                                className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-900 transition active:bg-slate-300 hover:bg-slate-200"
                              >
                                <Minus className="h-5 w-5" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                min={0}
                                value={qty}
                                aria-label={`Quantidade de ${peixe.nome}`}
                                onChange={(e) =>
                                  atualizarQuantidade(
                                    peixe,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-20 border-0 bg-transparent text-center text-xl font-extrabold text-slate-950 outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty + 1)
                                }
                                aria-label={`Aumentar quantidade de ${peixe.nome}`}
                                className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-600 text-white transition active:bg-emerald-800 hover:bg-emerald-700"
                              >
                                <Plus className="h-5 w-5" />
                              </button>
                            </div>

                            <div className="text-right">
                              <span className="block text-xs font-semibold text-slate-600">
                                Total deste peixe
                              </span>
                              <span className="text-lg font-extrabold text-emerald-800 sm:text-xl">
                                {formatCurrency(subtotal)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty + 5)
                                }
                                className="rounded-lg border-2 border-aqua-200 bg-white px-3 py-1.5 text-sm font-bold text-aqua-900 transition active:bg-aqua-100 hover:bg-aqua-50"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  atualizarQuantidade(peixe, qty + 10)
                                }
                                className="rounded-lg border-2 border-aqua-200 bg-white px-3 py-1.5 text-sm font-bold text-aqua-900 transition active:bg-aqua-100 hover:bg-aqua-50"
                              >
                                +10
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => atualizarQuantidade(peixe, 0)}
                              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100"
                            >
                              <Trash2 className="h-4 w-4" />
                              Tirar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </main>

      {/* Barra inferior fixa de alto destaque para finalizar o pedido */}
      {resumo.itens.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-emerald-600 bg-white pb-[max(0.9rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(15,23,42,0.16)]">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center justify-between gap-3 sm:justify-start">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-700">
                    {resumo.itens.length}{" "}
                    {resumo.itens.length === 1 ? "tipo" : "tipos"} •{" "}
                    {resumo.totalUnidades}{" "}
                    {resumo.totalUnidades === 1 ? "peixe" : "peixes"}
                  </p>
                  <p className="text-xs text-slate-500">
                    Toque no botão verde para concluir
                  </p>
                </div>
              </div>

              <div className="text-right sm:hidden">
                <span className="block text-xs font-bold uppercase text-slate-500">
                  Total
                </span>
                <span className="text-xl font-extrabold text-emerald-700">
                  {formatCurrency(resumo.valorTotal)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden text-right sm:block">
                <span className="block text-xs font-bold uppercase text-slate-500">
                  Total do pedido
                </span>
                <span className="text-2xl font-extrabold text-emerald-700">
                  {formatCurrency(resumo.valorTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setErro(null);
                  setCheckoutOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-extrabold text-white shadow-md transition active:scale-[0.98] hover:bg-emerald-700 sm:w-auto sm:py-3.5 sm:text-lg"
              >
                <span>Finalizar Pedido</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal final: revisão clara + nome do cliente */}
      <Modal
        open={checkoutOpen}
        onClose={() => !enviando && setCheckoutOpen(false)}
        title="Confirmar seu Pedido"
        subtitle="Confira os peixes escolhidos e digite seu nome abaixo."
        maxWidthClass="max-w-lg"
      >
        {erro && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        <div className="mb-5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4">
          <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-600">
            Peixes escolhidos ({resumo.itens.length})
          </p>
          <div className="max-h-44 space-y-2 overflow-y-auto">
            {resumo.itens.map(({ peixe, quantidade }) => (
              <div
                key={peixe.id}
                className="flex items-center justify-between gap-3 border-b border-slate-200/70 pb-1.5 text-sm text-slate-800 last:border-0 last:pb-0"
              >
                <span className="min-w-0 font-medium">
                  <strong className="text-aqua-900">{quantidade} un.</strong> —{" "}
                  {peixe.nome}
                </span>
                <span className="shrink-0 font-bold text-slate-950">
                  {formatCurrency(quantidade * peixe.preco)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-baseline justify-between border-t-2 border-slate-200 pt-3">
            <span className="text-base font-bold text-slate-900">
              Valor Total
            </span>
            <span className="text-xl font-extrabold text-emerald-700">
              {formatCurrency(resumo.valorTotal)}
            </span>
          </div>
        </div>

        <form onSubmit={handleConfirmarPedido} className="space-y-4">
          <div>
            <label
              htmlFor="cliente-nome"
              className="mb-1.5 block text-base font-bold text-slate-900"
            >
              Qual é o seu nome? *
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
              <input
                id="cliente-nome"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoFocus
                value={nomeCliente}
                onChange={(e) => setNomeCliente(e.target.value)}
                placeholder="Digite seu nome completo"
                className="w-full rounded-xl border-2 border-slate-300 py-3 pl-11 pr-4 text-base text-slate-950 outline-none focus:border-aqua-600 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cliente-contato"
              className="mb-1.5 block text-base font-bold text-slate-900"
            >
              Seu WhatsApp ou Telefone{" "}
              <span className="text-sm font-normal text-slate-500">
                (opcional)
              </span>
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
              <input
                id="cliente-contato"
                type="tel"
                inputMode="tel"
                maxLength={60}
                value={contatoCliente}
                onChange={(e) => setContatoCliente(e.target.value)}
                placeholder="(81) 99999-9999"
                className="w-full rounded-xl border-2 border-slate-300 py-3 pl-11 pr-4 text-base text-slate-950 outline-none focus:border-aqua-600 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cliente-obs"
              className="mb-1.5 block text-base font-bold text-slate-900"
            >
              Alguma observação?{" "}
              <span className="text-sm font-normal text-slate-500">
                (opcional)
              </span>
            </label>
            <textarea
              id="cliente-obs"
              rows={2}
              maxLength={500}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: Melhor dia ou horário para entrega"
              className="w-full rounded-xl border-2 border-slate-300 px-4 py-2.5 text-base text-slate-950 outline-none focus:border-aqua-600 focus:ring-2 focus:ring-aqua-500/20"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={enviando}
              onClick={() => setCheckoutOpen(false)}
              className="rounded-xl border-2 border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Voltar e alterar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Enviando pedido...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  Confirmar e Enviar Pedido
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
