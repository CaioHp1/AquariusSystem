"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Fish,
  Link2,
  Loader2,
  LogOut,
  Minus,
  Plus,
  Power,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import {
  detectarCategoriaPeixe,
  normalizarBusca,
  ORDEM_CATEGORIAS,
  type CategoriaPeixe,
} from "@/lib/categorias";
import { PeixeModal } from "@/components/modals/PeixeModal";
import { PedidosModal } from "@/components/modals/PedidosModal";
import { UsuariosModal } from "@/components/modals/UsuariosModal";
import { LinksModal } from "@/components/modals/LinksModal";
import { ImportarPeixesModal } from "@/components/modals/ImportarPeixesModal";
import { ImageLightbox } from "@/components/ImageLightbox";
import type { PedidoDTO, PeixeDTO, UsuarioResumo } from "@/types";

interface CatalogoClientProps {
  usuario: UsuarioResumo;
  initialPeixes: PeixeDTO[];
}

type FiltroDisponibilidade = "todos" | "disponiveis" | "indisponiveis";

export function CatalogoClient({
  usuario,
  initialPeixes,
}: CatalogoClientProps) {
  const router = useRouter();
  const isAdmin = usuario.perfil === "ADMIN";

  const [peixes, setPeixes] = useState<PeixeDTO[]>(initialPeixes);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroDisponibilidade>("todos");
  const [categoriaAtiva, setCategoriaAtiva] = useState<
    CategoriaPeixe | "TODAS"
  >("TODAS");
  const [fotoZoom, setFotoZoom] = useState<{ src: string; alt: string } | null>(
    null
  );

  // Seleção de pedido do cliente logado: peixeId -> quantidade
  const [quantidades, setQuantidades] = useState<Record<number, number>>({});
  const [observacao, setObservacao] = useState("");
  const [enviandoPedido, setEnviandoPedido] = useState(false);

  // Feedbacks
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [ultimoPedido, setUltimoPedido] = useState<PedidoDTO | null>(null);

  // Modais
  const [peixeModalOpen, setPeixeModalOpen] = useState(false);
  const [peixeEditando, setPeixeEditando] = useState<PeixeDTO | null>(null);
  const [pedidosModalOpen, setPedidosModalOpen] = useState(false);
  const [usuariosModalOpen, setUsuariosModalOpen] = useState(false);
  const [linksModalOpen, setLinksModalOpen] = useState(false);
  const [importarModalOpen, setImportarModalOpen] = useState(false);
  const [acaoLinhaId, setAcaoLinhaId] = useState<number | null>(null);
  const [saindo, setSaindo] = useState(false);

  const recarregarPeixes = useCallback(async () => {
    try {
      const response = await fetch("/api/peixes", { cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        router.push("/login");
        router.refresh();
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data.peixes)) {
        setPeixes(data.peixes);
      }
    } catch {
      // Silencioso em refresh secundário
    }
  }, [router]);

  const categoriasDisponiveis = useMemo(() => {
    const contagem = new Map<CategoriaPeixe, number>();
    for (const p of peixes) {
      const cat = detectarCategoriaPeixe(p.nome);
      contagem.set(cat, (contagem.get(cat) ?? 0) + 1);
    }
    return ORDEM_CATEGORIAS.filter((cat) => (contagem.get(cat) ?? 0) > 0).map(
      (cat) => ({ nome: cat, count: contagem.get(cat) ?? 0 })
    );
  }, [peixes]);

  const peixesFiltrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return peixes.filter((peixe) => {
      const matchTexto = !termo || normalizarBusca(peixe.nome).includes(termo);
      if (!matchTexto) return false;

      if (
        categoriaAtiva !== "TODAS" &&
        detectarCategoriaPeixe(peixe.nome) !== categoriaAtiva
      ) {
        return false;
      }

      if (filtro === "disponiveis") return peixe.disponivel;
      if (filtro === "indisponiveis") return !peixe.disponivel;
      return true;
    });
  }, [peixes, busca, filtro, categoriaAtiva]);

  const resumoPedido = useMemo(() => {
    const itens: Array<{ peixe: PeixeDTO; quantidade: number }> = [];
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

  function atualizarQuantidade(peixe: PeixeDTO, novaQuantidade: number) {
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

  async function handleFinalizarPedido() {
    if (resumoPedido.itens.length === 0) return;

    setEnviandoPedido(true);
    setErroGeral(null);
    setMensagemSucesso(null);

    try {
      const response = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          observacao: observacao.trim() || null,
          itens: resumoPedido.itens.map((item) => ({
            peixeId: item.peixe.id,
            quantidade: item.quantidade,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 403) {
        router.push("/login?erro=desativado");
        router.refresh();
        return;
      }

      if (!response.ok) {
        setErroGeral(data.error || "Não foi possível finalizar o pedido.");
        await recarregarPeixes();
        return;
      }

      setUltimoPedido(data.pedido);
      setQuantidades({});
      setObservacao("");
    } catch {
      setErroGeral("Erro de conexão ao enviar pedido.");
    } finally {
      setEnviandoPedido(false);
    }
  }

  async function handleAlternarDisponibilidade(peixe: PeixeDTO) {
    setAcaoLinhaId(peixe.id);
    setErroGeral(null);
    setMensagemSucesso(null);

    try {
      const response = await fetch(`/api/peixes/${peixe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disponivel: !peixe.disponivel }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErroGeral(data.error || "Não foi possível atualizar o status.");
        return;
      }

      setPeixes((prev) =>
        prev.map((p) => (p.id === peixe.id ? data.peixe : p))
      );
      setMensagemSucesso(
        data.peixe.disponivel
          ? `"${data.peixe.nome}" marcado como disponível.`
          : `"${data.peixe.nome}" marcado como indisponível.`
      );
    } catch {
      setErroGeral("Erro de conexão ao alterar disponibilidade.");
    } finally {
      setAcaoLinhaId(null);
    }
  }

  async function handleRemoverPeixe(peixe: PeixeDTO) {
    const confirmado = window.confirm(
      `Deseja remover "${peixe.nome}" do catálogo?\n\nSe este peixe já fizer parte de pedidos anteriores, ele será apenas desativado para preservar o histórico.`
    );
    if (!confirmado) return;

    setAcaoLinhaId(peixe.id);
    setErroGeral(null);
    setMensagemSucesso(null);

    try {
      const response = await fetch(`/api/peixes/${peixe.id}`, {
        method: "DELETE",
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErroGeral(data.error || "Não foi possível remover o peixe.");
        return;
      }

      if (data.action === "deactivated" && data.peixe) {
        setPeixes((prev) =>
          prev.map((p) => (p.id === peixe.id ? data.peixe : p))
        );
      } else {
        setPeixes((prev) => prev.filter((p) => p.id !== peixe.id));
      }
      setMensagemSucesso(data.message || "Catálogo atualizado.");
    } catch {
      setErroGeral("Erro de conexão ao remover peixe.");
    } finally {
      setAcaoLinhaId(null);
    }
  }

  async function handleLogout() {
    setSaindo(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const totalDisponiveis = useMemo(
    () => peixes.filter((p) => p.disponivel).length,
    [peixes]
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-32">
      {/* Cabeçalho responsivo */}
      <header className="sticky top-0 z-30 border-b border-aqua-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-slate-950 shadow-sm ring-2 ring-aqua-200 sm:h-11 sm:w-11">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-aquarius.jpg"
                alt="Aquarius Piscicultura"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold leading-tight text-slate-900 sm:text-lg">
                Aquarius Piscicultura
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Catálogo e Pedidos de Peixes Ornamentais
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 text-right">
              <div className="hidden sm:block">
                <p className="text-sm font-semibold leading-tight text-slate-800">
                  {usuario.nome}
                </p>
                <p className="text-xs text-slate-400">{usuario.email}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isAdmin
                    ? "bg-aqua-100 text-aqua-800"
                    : "bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200"
                }`}
              >
                {isAdmin ? "Admin" : "Cliente"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={saindo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 sm:px-3"
            >
              {saindo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 pt-4 sm:px-6 sm:pt-6">
        {/* Confirmação visual do pedido enviado */}
        {ultimoPedido && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-emerald-900 shadow-sm sm:mb-5 sm:px-5 sm:py-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">
                  Pedido enviado com sucesso!
                </p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  Total de {formatCurrency(ultimoPedido.valorTotal)} (
                  {ultimoPedido.itens.reduce((acc, i) => acc + i.quantidade, 0)}{" "}
                  peixes).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPedidosModalOpen(true)}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Ver meus pedidos
              </button>
              <button
                type="button"
                onClick={() => setUltimoPedido(null)}
                aria-label="Fechar aviso"
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Alertas gerais */}
        {erroGeral && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:mb-5"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{erroGeral}</span>
            </div>
            <button
              type="button"
              onClick={() => setErroGeral(null)}
              className="rounded-lg p-1 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {mensagemSucesso && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-aqua-200 bg-aqua-50 px-4 py-3 text-sm text-aqua-900 sm:mb-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-aqua-600" />
              <span>{mensagemSucesso}</span>
            </div>
            <button
              type="button"
              onClick={() => setMensagemSucesso(null)}
              className="rounded-lg p-1 hover:bg-aqua-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Barra de título e ações (grade 2 colunas no celular para Admin) */}
        <div className="mb-4 flex flex-col justify-between gap-3 sm:mb-5 sm:gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              Catálogo de Peixes Ornamentais
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {totalDisponiveis} de {peixes.length} espécies disponíveis
            </p>
          </div>

          {isAdmin ? (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => setLinksModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-aqua-200 bg-aqua-50/70 px-3 py-2.5 text-xs font-semibold text-aqua-800 shadow-sm transition hover:bg-aqua-100/80 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <Link2 className="h-4 w-4 text-aqua-600" />
                Links
              </button>
              <button
                type="button"
                onClick={() => setPedidosModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <ClipboardList className="h-4 w-4 text-aqua-600" />
                Pedidos
              </button>
              <button
                type="button"
                onClick={() => setImportarModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-100/80 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <Upload className="h-4 w-4 text-emerald-600" />
                Importar
              </button>
              <button
                type="button"
                onClick={() => setUsuariosModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <Users className="h-4 w-4 text-aqua-600" />
                Usuários
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeixeEditando(null);
                  setPeixeModalOpen(true);
                }}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-aqua-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-aqua-700 sm:col-auto sm:py-2"
              >
                <Plus className="h-4 w-4" />
                Novo Peixe
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPedidosModalOpen(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 sm:w-auto sm:py-2"
            >
              <ClipboardList className="h-4 w-4 text-aqua-600" />
              Meus Pedidos
            </button>
          )}
        </div>

        {/* Busca, Filtro e Categorias */}
        <div className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:mb-5 sm:p-3.5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-3 rounded-xl bg-slate-100 p-1 sm:inline-flex"
              role="group"
              aria-label="Filtrar por disponibilidade"
            >
              {(
                [
                  { value: "todos", label: "Todos" },
                  { value: "disponiveis", label: "Disponíveis" },
                  { value: "indisponiveis", label: "Indisponíveis" },
                ] as const
              ).map((opcao) => (
                <button
                  key={opcao.value}
                  type="button"
                  onClick={() => setFiltro(opcao.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                    filtro === opcao.value
                      ? "bg-white text-aqua-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opcao.label}
                </button>
              ))}
            </div>
          </div>

          {categoriasDisponiveis.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 pb-0.5 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                onClick={() => setCategoriaAtiva("TODAS")}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  categoriaAtiva === "TODAS"
                    ? "border-aqua-600 bg-aqua-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                Todos os tipos ({peixes.length})
              </button>
              {categoriasDisponiveis.map((cat) => (
                <button
                  key={cat.nome}
                  type="button"
                  onClick={() =>
                    setCategoriaAtiva((curr) =>
                      curr === cat.nome ? "TODAS" : cat.nome
                    )
                  }
                  className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    categoriaAtiva === cat.nome
                      ? "border-aqua-600 bg-aqua-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {cat.nome} ({cat.count})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cards Mobile-First (< md) */}
        <div className="space-y-2.5 md:hidden">
          {peixesFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              Nenhum peixe encontrado com os filtros informados.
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
                      ? "border-aqua-300 bg-aqua-50/55"
                      : peixe.disponivel
                      ? "border-slate-200 bg-white"
                      : "border-slate-200 bg-slate-50/60"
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
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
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
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold leading-snug text-slate-900">
                          {peixe.nome}
                        </p>
                        {isAdmin && (
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              peixe.disponivel
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                                : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"
                            }`}
                          >
                            {peixe.disponivel ? "Disponível" : "Indisponível"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-base font-bold text-aqua-700">
                        {formatCurrency(peixe.preco)}
                      </p>
                    </div>
                  </div>

                  {isAdmin ? (
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPeixeEditando(peixe);
                          setPeixeModalOpen(true);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 active:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-aqua-600" />
                        Editar / Foto
                      </button>

                      <button
                        type="button"
                        disabled={acaoLinhaId === peixe.id}
                        onClick={() =>
                          void handleAlternarDisponibilidade(peixe)
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold disabled:opacity-50 ${
                          peixe.disponivel
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {peixe.disponivel ? "Desativar" : "Ativar"}
                      </button>

                      <button
                        type="button"
                        disabled={acaoLinhaId === peixe.id}
                        onClick={() => void handleRemoverPeixe(peixe)}
                        aria-label={`Remover ${peixe.nome}`}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-700 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                      {peixe.disponivel ? (
                        <>
                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
                            <button
                              type="button"
                              disabled={qty <= 0}
                              onClick={() =>
                                atualizarQuantidade(peixe, qty - 1)
                              }
                              aria-label={`Diminuir ${peixe.nome}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 disabled:opacity-35"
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
                                atualizarQuantidade(
                                  peixe,
                                  Number(e.target.value)
                                )
                              }
                              className="w-16 border-0 bg-transparent text-center text-base font-bold text-slate-900 outline-none placeholder:text-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                atualizarQuantidade(peixe, qty + 1)
                              }
                              aria-label={`Aumentar ${peixe.nome}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-aqua-700"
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
                          Indisponível
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tabela Desktop (md+): Nome (com foto) e Valor (R$) */}
        <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Nome</th>
                  <th className="px-5 py-3.5">Valor (R$)</th>
                  {isAdmin ? (
                    <>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Ações</th>
                    </>
                  ) : (
                    <>
                      <th className="px-5 py-3.5 text-center">Quantidade</th>
                      <th className="px-5 py-3.5 text-right">Pedido (R$)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {peixesFiltrados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-12 text-center text-sm text-slate-500"
                    >
                      Nenhum peixe encontrado com os filtros informados.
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
                            ? "bg-aqua-50/50"
                            : peixe.disponivel
                            ? "hover:bg-slate-50/80"
                            : "bg-slate-50/40 text-slate-500"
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

                        {isAdmin ? (
                          <>
                            <td className="whitespace-nowrap px-5 py-3">
                              {peixe.disponivel ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  Disponível
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                  Indisponível
                                </span>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPeixeEditando(peixe);
                                    setPeixeModalOpen(true);
                                  }}
                                  title="Editar peixe e foto"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-aqua-600" />
                                  Editar
                                </button>

                                <button
                                  type="button"
                                  disabled={acaoLinhaId === peixe.id}
                                  onClick={() =>
                                    void handleAlternarDisponibilidade(peixe)
                                  }
                                  title={
                                    peixe.disponivel
                                      ? "Marcar como indisponível"
                                      : "Marcar como disponível"
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                                    peixe.disponivel
                                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  }`}
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {peixe.disponivel ? "Desativar" : "Ativar"}
                                </button>

                                <button
                                  type="button"
                                  disabled={acaoLinhaId === peixe.id}
                                  onClick={() => void handleRemoverPeixe(peixe)}
                                  title="Remover peixe"
                                  className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="whitespace-nowrap px-5 py-3 text-center">
                              {peixe.disponivel ? (
                                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
                                  <button
                                    type="button"
                                    disabled={qty <= 0}
                                    onClick={() =>
                                      atualizarQuantidade(peixe, qty - 1)
                                    }
                                    aria-label={`Diminuir quantidade de ${peixe.nome}`}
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
                                    aria-label={`Aumentar quantidade de ${peixe.nome}`}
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
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Painel resumido fixo para finalização de pedido (CLIENTE logado) */}
      {!isAdmin && resumoPedido.itens.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-aqua-200 bg-white/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl shadow-aqua-950/15 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex items-center gap-3">
                <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-aqua-100 text-aqua-700 sm:flex">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {resumoPedido.itens.length}{" "}
                    {resumoPedido.itens.length === 1 ? "espécie" : "espécies"} •{" "}
                    {resumoPedido.totalUnidades}{" "}
                    {resumoPedido.totalUnidades === 1 ? "peixe" : "peixes"}
                  </p>
                  <p className="max-w-xs truncate text-xs text-slate-500">
                    {resumoPedido.itens
                      .map((i) => `${i.quantidade}× ${i.peixe.nome}`)
                      .join(", ")}
                  </p>
                </div>
              </div>

              <input
                type="text"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                maxLength={500}
                placeholder="Observação opcional"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-aqua-500 focus:bg-white focus:ring-2 focus:ring-aqua-500/20 sm:max-w-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-2.5 lg:border-0 lg:pt-0">
              <div className="text-left lg:text-right">
                <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Valor total
                </span>
                <span className="text-lg font-bold text-aqua-700">
                  {formatCurrency(resumoPedido.valorTotal)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={enviandoPedido}
                  onClick={() => {
                    setQuantidades({});
                    setObservacao("");
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  disabled={enviandoPedido}
                  onClick={() => void handleFinalizarPedido()}
                  className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-aqua-700 disabled:opacity-60"
                >
                  {enviandoPedido ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    "Finalizar Pedido"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modais */}
      {isAdmin && (
        <PeixeModal
          open={peixeModalOpen}
          onClose={() => setPeixeModalOpen(false)}
          peixe={peixeEditando}
          onSaved={(peixeSalvo, isEdit) => {
            setPeixes((prev) =>
              isEdit
                ? prev.map((p) => (p.id === peixeSalvo.id ? peixeSalvo : p))
                : [peixeSalvo, ...prev]
            );
            setMensagemSucesso(
              isEdit
                ? `Peixe "${peixeSalvo.nome}" atualizado com sucesso.`
                : `Peixe "${peixeSalvo.nome}" cadastrado com sucesso.`
            );
          }}
        />
      )}

      <PedidosModal
        open={pedidosModalOpen}
        onClose={() => setPedidosModalOpen(false)}
        isAdmin={isAdmin}
      />

      {isAdmin && (
        <UsuariosModal
          open={usuariosModalOpen}
          onClose={() => setUsuariosModalOpen(false)}
          currentUserId={usuario.id}
        />
      )}

      {isAdmin && (
        <LinksModal
          open={linksModalOpen}
          onClose={() => setLinksModalOpen(false)}
          peixes={peixes}
        />
      )}

      {isAdmin && (
        <ImportarPeixesModal
          open={importarModalOpen}
          onClose={() => setImportarModalOpen(false)}
          peixesExistentes={peixes}
          onImported={({ criados, atualizados, peixes: atualizada }) => {
            setPeixes(atualizada);
            const partes: string[] = [];
            if (criados > 0) {
              partes.push(
                `${criados} ${
                  criados === 1 ? "peixe cadastrado" : "peixes cadastrados"
                }`
              );
            }
            if (atualizados > 0) {
              partes.push(
                `${atualizados} ${
                  atualizados === 1 ? "atualizado" : "atualizados"
                }`
              );
            }
            setMensagemSucesso(
              `Importação concluída: ${partes.join(" e ")} com sucesso!`
            );
          }}
        />
      )}

      <ImageLightbox
        src={fotoZoom?.src ?? null}
        alt={fotoZoom?.alt ?? ""}
        onClose={() => setFotoZoom(null)}
      />
    </div>
  );
}
