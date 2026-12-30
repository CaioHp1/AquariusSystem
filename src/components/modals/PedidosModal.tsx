"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Edit3,
  Link2,
  Loader2,
  Minus,
  Package,
  Percent,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
  User as UserIcon,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { BotaoPdfPedido } from "@/components/BotaoPdfPedido";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { ItemPedidoDTO, PedidoDTO } from "@/types";
import type { StatusPedido, TipoDescontoAdmin } from "@/lib/validators";

interface PedidosModalProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  onStockChanged?: () => void;
}

interface DescontoDraft {
  tipo: TipoDescontoAdmin;
  valor: string;
}

const STATUS_LABELS: Record<StatusPedido, string> = {
  PENDENTE: "Pendente",
  CONFIRMADO: "Confirmado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

const STATUS_STYLES: Record<StatusPedido, string> = {
  PENDENTE: "border-amber-200 bg-amber-50 text-amber-800",
  CONFIRMADO: "border-sky-200 bg-sky-50 text-sky-800",
  ENTREGUE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CANCELADO: "border-rose-200 bg-rose-50 text-rose-700",
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function PedidosModal({
  open,
  onClose,
  isAdmin,
  onStockChanged,
}: PedidosModalProps) {
  const [pedidos, setPedidos] = useState<PedidoDTO[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizandoId, setAtualizandoId] = useState<number | null>(null);
  const [salvandoDescontoId, setSalvandoDescontoId] = useState<number | null>(
    null
  );
  const [descontoSalvoId, setDescontoSalvoId] = useState<number | null>(null);
  const [descontosDraft, setDescontosDraft] = useState<
    Record<number, DescontoDraft>
  >({});
  const [fretesDraft, setFretesDraft] = useState<Record<number, string>>({});
  const [salvandoFreteId, setSalvandoFreteId] = useState<number | null>(null);
  const [freteSalvoId, setFreteSalvoId] = useState<number | null>(null);

  // Edição de itens de um pedido (retirar peixes ou ajustar quantidades)
  const [editandoPedidoId, setEditandoPedidoId] = useState<number | null>(null);
  const [itensDraft, setItensDraft] = useState<ItemPedidoDTO[]>([]);
  const [salvandoItens, setSalvandoItens] = useState(false);

  const sincronizarDrafts = useCallback((lista: PedidoDTO[]) => {
    const drafts: Record<number, DescontoDraft> = {};
    const fretes: Record<number, string> = {};
    for (const p of lista) {
      drafts[p.id] = {
        tipo: p.descontoAdminTipo ?? "NENHUM",
        valor: p.descontoAdminValor > 0 ? String(p.descontoAdminValor) : "",
      };
      fretes[p.id] = p.valorFrete > 0 ? String(p.valorFrete) : "";
    }
    setDescontosDraft(drafts);
    setFretesDraft(fretes);
  }, []);

  const carregarPedidos = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const response = await fetch("/api/pedidos", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível carregar os pedidos.");
        return;
      }
      const lista: PedidoDTO[] = data.pedidos ?? [];
      setPedidos(lista);
      sincronizarDrafts(lista);
    } catch {
      setErro("Erro de conexão ao buscar pedidos.");
    } finally {
      setCarregando(false);
    }
  }, [sincronizarDrafts]);

  useEffect(() => {
    if (open) {
      setEditandoPedidoId(null);
      setItensDraft([]);
      void carregarPedidos();
    }
  }, [open, carregarPedidos]);

  function iniciarEdicaoItens(pedido: PedidoDTO) {
    setErro(null);
    setEditandoPedidoId(pedido.id);
    setItensDraft(pedido.itens.map((item) => ({ ...item })));
  }

  function cancelarEdicaoItens() {
    setEditandoPedidoId(null);
    setItensDraft([]);
    setErro(null);
  }

  function alterarQtdItemDraft(itemId: number, novaQtd: number) {
    const qtdSegura = Math.max(1, Math.min(Math.floor(novaQtd || 1), 100000));
    setItensDraft((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, quantidade: qtdSegura } : item
      )
    );
  }

  function retirarItemDraft(itemId: number) {
    setErro(null);
    setItensDraft((prev) => prev.filter((item) => item.id !== itemId));
  }

  async function handleSalvarItens(pedidoId: number) {
    if (itensDraft.length === 0) {
      setErro(
        "O pedido precisa manter pelo menos 1 peixe. Para cancelar o pedido inteiro, altere o status para Cancelado."
      );
      return;
    }

    setSalvandoItens(true);
    setErro(null);

    try {
      const response = await fetch(`/api/pedidos/${pedidoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itens: itensDraft.map((item) => ({
            id: item.id,
            quantidade: item.quantidade,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível salvar as alterações do pedido.");
        setSalvandoItens(false);
        return;
      }

      const atualizado: PedidoDTO = data.pedido;
      setPedidos((prev) =>
        prev.map((p) => (p.id === pedidoId ? atualizado : p))
      );
      setDescontosDraft((prev) => ({
        ...prev,
        [pedidoId]: {
          tipo: atualizado.descontoAdminTipo ?? "NENHUM",
          valor:
            atualizado.descontoAdminValor > 0
              ? String(atualizado.descontoAdminValor)
              : "",
        },
      }));
      setEditandoPedidoId(null);
      setItensDraft([]);
    } catch {
      setErro("Erro de conexão ao salvar alterações do pedido.");
    } finally {
      setSalvandoItens(false);
    }
  }

  async function handleChangeStatus(pedidoId: number, status: StatusPedido) {
    setAtualizandoId(pedidoId);
    setErro(null);
    try {
      const response = await fetch(`/api/pedidos/${pedidoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível atualizar o status.");
        return;
      }

      setPedidos((prev) =>
        prev.map((p) => (p.id === pedidoId ? data.pedido : p))
      );
      onStockChanged?.();
    } catch {
      setErro("Erro de conexão ao atualizar status do pedido.");
    } finally {
      setAtualizandoId(null);
    }
  }

  async function handleSalvarDesconto(
    pedidoId: number,
    tipoOverride?: TipoDescontoAdmin,
    valorOverride?: number
  ) {
    const draft = descontosDraft[pedidoId] ?? { tipo: "NENHUM", valor: "" };
    const tipo = tipoOverride ?? draft.tipo;
    const valorNum =
      valorOverride !== undefined
        ? valorOverride
        : tipo === "NENHUM"
        ? 0
        : Number(draft.valor.replace(",", ".") || "0");

    if (tipo !== "NENHUM" && (!Number.isFinite(valorNum) || valorNum < 0)) {
      setErro("Informe um valor de desconto válido.");
      return;
    }

    if (tipo === "PERCENTUAL" && valorNum > 100) {
      setErro("O desconto percentual não pode ser maior que 100%.");
      return;
    }

    setSalvandoDescontoId(pedidoId);
    setErro(null);

    try {
      const response = await fetch(`/api/pedidos/${pedidoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descontoAdminTipo: tipo,
          descontoAdminValor: tipo === "NENHUM" ? 0 : valorNum,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível aplicar o desconto.");
        return;
      }

      const atualizado: PedidoDTO = data.pedido;
      setPedidos((prev) =>
        prev.map((p) => (p.id === pedidoId ? atualizado : p))
      );
      setDescontosDraft((prev) => ({
        ...prev,
        [pedidoId]: {
          tipo: atualizado.descontoAdminTipo ?? "NENHUM",
          valor:
            atualizado.descontoAdminValor > 0
              ? String(atualizado.descontoAdminValor)
              : "",
        },
      }));
      setDescontoSalvoId(pedidoId);
      setTimeout(() => {
        setDescontoSalvoId((curr) => (curr === pedidoId ? null : curr));
      }, 2000);
    } catch {
      setErro("Erro de conexão ao salvar desconto no pedido.");
    } finally {
      setSalvandoDescontoId(null);
    }
  }

  async function handleSalvarFrete(pedidoId: number, valorOverride?: number) {
    const raw = fretesDraft[pedidoId] ?? "";
    const valorNum =
      valorOverride !== undefined
        ? valorOverride
        : Number(raw.replace(",", ".") || "0");

    if (!Number.isFinite(valorNum) || valorNum < 0) {
      setErro("Informe um valor de frete válido (igual ou maior que zero).");
      return;
    }

    setSalvandoFreteId(pedidoId);
    setErro(null);

    try {
      const response = await fetch(`/api/pedidos/${pedidoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ valorFrete: valorNum }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível salvar o frete.");
        return;
      }

      const atualizado: PedidoDTO = data.pedido;
      setPedidos((prev) =>
        prev.map((p) => (p.id === pedidoId ? atualizado : p))
      );
      setFretesDraft((prev) => ({
        ...prev,
        [pedidoId]:
          atualizado.valorFrete > 0 ? String(atualizado.valorFrete) : "",
      }));
      setFreteSalvoId(pedidoId);
      setTimeout(() => {
        setFreteSalvoId((curr) => (curr === pedidoId ? null : curr));
      }, 2000);
    } catch {
      setErro("Erro de conexão ao salvar frete.");
    } finally {
      setSalvandoFreteId(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isAdmin ? "Pedidos Recebidos" : "Meus Pedidos"}
      subtitle={
        isAdmin
          ? "Edite itens, aplique desconto final, baixe o PDF e atualize o status dos pedidos."
          : "Histórico dos pedidos enviados pela sua conta."
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">
          {pedidos.length}{" "}
          {pedidos.length === 1 ? "pedido encontrado" : "pedidos encontrados"}
        </span>
        <button
          type="button"
          onClick={() => void carregarPedidos()}
          disabled={carregando}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`}
          />
          Atualizar
        </button>
      </div>

      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {carregando && pedidos.length === 0 ? (
        <div className="flex items-center justify-center py-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-aqua-600" />
          Carregando pedidos...
        </div>
      ) : pedidos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center">
          <Package className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-600">
            Nenhum pedido registrado ainda.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {isAdmin
              ? "Os pedidos feitos pelos clientes aparecerão aqui."
              : "Selecione peixes disponíveis na tabela para montar seu primeiro pedido."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pedidos.map((pedido) => {
            const estaEditando = editandoPedidoId === pedido.id;
            const itensExibidos = estaEditando ? itensDraft : pedido.itens;

            const subtotalItens = round2(
              itensExibidos.reduce(
                (acc, item) => acc + item.quantidade * item.precoUnitario,
                0
              )
            );
            const draft = descontosDraft[pedido.id] ?? {
              tipo: pedido.descontoAdminTipo ?? "NENHUM",
              valor:
                pedido.descontoAdminValor > 0
                  ? String(pedido.descontoAdminValor)
                  : "",
            };
            const draftNum = Number(draft.valor.replace(",", ".") || "0");
            const previewDesconto =
              draft.tipo === "PERCENTUAL" &&
              Number.isFinite(draftNum) &&
              draftNum > 0
                ? round2(subtotalItens * (Math.min(100, draftNum) / 100))
                : draft.tipo === "FIXO" &&
                  Number.isFinite(draftNum) &&
                  draftNum > 0
                ? round2(Math.min(subtotalItens, draftNum))
                : 0;
            const freteDraftNum = Number(
              (fretesDraft[pedido.id] ?? "").replace(",", ".") || "0"
            );
            const fretePreview =
              Number.isFinite(freteDraftNum) && freteDraftNum > 0
                ? round2(freteDraftNum)
                : 0;
            const previewTotal = round2(
              Math.max(0, subtotalItens - previewDesconto + fretePreview)
            );

            return (
              <div
                key={pedido.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm transition ${
                  estaEditando
                    ? "border-aqua-300 ring-2 ring-aqua-500/15"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {isAdmin ? `Pedido #${pedido.id}` : "Pedido"}
                      </span>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(pedido.criadoEm)}
                      </span>
                      {pedido.linkCatalogo && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-aqua-50 px-2 py-0.5 text-[11px] font-semibold text-aqua-700 ring-1 ring-inset ring-aqua-200">
                          <Link2 className="h-3 w-3" />
                          {pedido.linkCatalogo.nomeReferencia ||
                            pedido.linkCatalogo.token}
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                          <strong className="font-semibold text-slate-800">
                            {pedido.nomeCliente}
                          </strong>
                          {pedido.usuario?.email && (
                            <span className="text-slate-400">
                              ({pedido.usuario.email})
                            </span>
                          )}
                        </span>

                        {pedido.contatoCliente && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Phone className="h-3 w-3 text-slate-400" />
                            {pedido.contatoCliente}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && !estaEditando && (
                      <button
                        type="button"
                        onClick={() => iniciarEdicaoItens(pedido)}
                        title="Retirar peixes ou ajustar quantidades"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-aqua-600" />
                        Editar
                      </button>
                    )}

                    {!estaEditando && (
                      <BotaoPdfPedido
                        pedido={pedido}
                        mostrarDescontoFinal={isAdmin}
                        label="PDF"
                      />
                    )}

                    {isAdmin ? (
                      <div className="flex items-center gap-2">
                        {atualizandoId === pedido.id && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-aqua-600" />
                        )}
                        <select
                          aria-label={`Status do pedido #${pedido.id}`}
                          value={pedido.status}
                          disabled={atualizandoId === pedido.id || estaEditando}
                          onChange={(e) =>
                            void handleChangeStatus(
                              pedido.id,
                              e.target.value as StatusPedido
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none transition disabled:opacity-50 ${
                            STATUS_STYLES[pedido.status]
                          }`}
                        >
                          <option value="PENDENTE">Pendente</option>
                          <option value="CONFIRMADO">Confirmado</option>
                          <option value="ENTREGUE">Entregue</option>
                          <option value="CANCELADO">Cancelado</option>
                        </select>
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_STYLES[pedido.status]
                        }`}
                      >
                        {STATUS_LABELS[pedido.status]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Itens do pedido (modo visualização ou modo edição) */}
                {estaEditando ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-aqua-200 bg-aqua-50/40 p-3">
                    <p className="text-xs font-semibold text-aqua-900">
                      Editando itens do pedido — ajuste a quantidade ou retire
                      os peixes indesejados:
                    </p>

                    {itensDraft.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-700">
                        Todos os peixes foram retirados. O pedido precisa manter
                        pelo menos 1 peixe (ou cancele a edição e mude o status
                        para Cancelado).
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white">
                        {itensDraft.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-slate-900">
                                {item.peixe.nome}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatCurrency(item.precoUnitario)} un. •
                                Subtotal:{" "}
                                <strong className="text-slate-700">
                                  {formatCurrency(
                                    item.quantidade * item.precoUnitario
                                  )}
                                </strong>
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                                <button
                                  type="button"
                                  disabled={item.quantidade <= 1}
                                  onClick={() =>
                                    alterarQtdItemDraft(
                                      item.id,
                                      item.quantidade - 1
                                    )
                                  }
                                  aria-label={`Diminuir ${item.peixe.nome}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={1}
                                  value={item.quantidade}
                                  onChange={(e) =>
                                    alterarQtdItemDraft(
                                      item.id,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="w-12 border-0 bg-transparent text-center text-xs font-bold text-slate-900 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    alterarQtdItemDraft(
                                      item.id,
                                      item.quantidade + 1
                                    )
                                  }
                                  aria-label={`Aumentar ${item.peixe.nome}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-md text-aqua-700 hover:bg-aqua-50"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => retirarItemDraft(item.id)}
                                title={`Retirar ${item.peixe.nome} do pedido`}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Retirar</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-slate-600">
                        Novo subtotal:{" "}
                        <strong className="text-slate-900">
                          {formatCurrency(subtotalItens)}
                        </strong>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={salvandoItens}
                          onClick={cancelarEdicaoItens}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={salvandoItens || itensDraft.length === 0}
                          onClick={() => void handleSalvarItens(pedido.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-aqua-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-50"
                        >
                          {salvandoItens && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Salvar alterações
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-1.5">
                    {pedido.itens.map((item) => {
                      const tevePrecoDiferenciado =
                        isAdmin && item.precoOriginal > item.precoUnitario;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-sm"
                        >
                          <div className="text-slate-700">
                            <span className="font-medium text-slate-900">
                              {item.quantidade}×
                            </span>{" "}
                            {item.peixe.nome}{" "}
                            <span className="text-xs text-slate-400">
                              (
                              {tevePrecoDiferenciado && (
                                <span className="mr-1 line-through">
                                  {formatCurrency(item.precoOriginal)}
                                </span>
                              )}
                              {formatCurrency(item.precoUnitario)} un.)
                            </span>
                          </div>
                          <span className="font-medium text-slate-800">
                            {formatCurrency(
                              item.quantidade * item.precoUnitario
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {pedido.observacao && (
                  <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">
                      Observação:
                    </span>{" "}
                    {pedido.observacao}
                  </div>
                )}

                {/* Controle de desconto final pelo Admin no pedido feito */}
                {isAdmin && !estaEditando && (
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Percent className="h-3.5 w-3.5 text-aqua-600" />
                        Desconto final neste pedido
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Tipo de desconto do pedido #${pedido.id}`}
                          value={draft.tipo}
                          onChange={(e) => {
                            const novoTipo = e.target
                              .value as TipoDescontoAdmin;
                            setDescontosDraft((prev) => ({
                              ...prev,
                              [pedido.id]: {
                                tipo: novoTipo,
                                valor: novoTipo === "NENHUM" ? "" : draft.valor,
                              },
                            }));
                            if (novoTipo === "NENHUM") {
                              void handleSalvarDesconto(pedido.id, "NENHUM", 0);
                            }
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 outline-none focus:border-aqua-500"
                        >
                          <option value="NENHUM">Sem desconto</option>
                          <option value="PERCENTUAL">Desconto em %</option>
                          <option value="FIXO">Desconto em R$</option>
                        </select>

                        {draft.tipo !== "NENHUM" && (
                          <>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={
                                draft.tipo === "PERCENTUAL" ? "100" : undefined
                              }
                              step="0.5"
                              value={draft.valor}
                              onChange={(e) =>
                                setDescontosDraft((prev) => ({
                                  ...prev,
                                  [pedido.id]: {
                                    ...draft,
                                    valor: e.target.value,
                                  },
                                }))
                              }
                              placeholder={
                                draft.tipo === "PERCENTUAL"
                                  ? "Ex: 10"
                                  : "Ex: 20,00"
                              }
                              className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-aqua-500"
                            />

                            <button
                              type="button"
                              disabled={salvandoDescontoId === pedido.id}
                              onClick={() =>
                                void handleSalvarDesconto(pedido.id)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-aqua-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
                            >
                              {salvandoDescontoId === pedido.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : descontoSalvoId === pedido.id ? (
                                <Check className="h-3 w-3" />
                              ) : null}
                              {descontoSalvoId === pedido.id
                                ? "Salvo!"
                                : "Aplicar"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {draft.tipo !== "NENHUM" && previewDesconto > 0 && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Subtotal: {formatCurrency(subtotalItens)} • Abatimento:{" "}
                        <strong className="text-emerald-700">
                          -{formatCurrency(previewDesconto)}
                        </strong>{" "}
                        {fretePreview > 0 && (
                          <>
                            • Frete:{" "}
                            <strong className="text-aqua-700">
                              +{formatCurrency(fretePreview)}
                            </strong>{" "}
                          </>
                        )}
                        → Novo total:{" "}
                        <strong className="text-slate-800">
                          {formatCurrency(previewTotal)}
                        </strong>
                      </p>
                    )}

                    {/* Controle de Frete para envio */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Truck className="h-3.5 w-3.5 text-aqua-600" />
                        Frete para envio (R$)
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.5"
                          aria-label={`Valor do frete do pedido #${pedido.id}`}
                          value={fretesDraft[pedido.id] ?? ""}
                          onChange={(e) =>
                            setFretesDraft((prev) => ({
                              ...prev,
                              [pedido.id]: e.target.value,
                            }))
                          }
                          placeholder="0,00"
                          className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-aqua-500"
                        />

                        <button
                          type="button"
                          disabled={salvandoFreteId === pedido.id}
                          onClick={() => void handleSalvarFrete(pedido.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-aqua-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
                        >
                          {salvandoFreteId === pedido.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : freteSalvoId === pedido.id ? (
                            <Check className="h-3 w-3" />
                          ) : null}
                          {freteSalvoId === pedido.id ? "Salvo!" : "Salvar"}
                        </button>

                        {pedido.valorFrete > 0 && (
                          <button
                            type="button"
                            disabled={salvandoFreteId === pedido.id}
                            onClick={() => void handleSalvarFrete(pedido.id, 0)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                          >
                            Zerar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Total do pedido */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Total do pedido
                    </span>
                    {pedido.valorFrete > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-aqua-50 px-2 py-0.5 text-[11px] font-semibold text-aqua-800">
                        <Truck className="h-3 w-3" />
                        Frete: +{formatCurrency(pedido.valorFrete)}
                      </span>
                    )}
                    {isAdmin && pedido.descontoAdminAplicado > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Desconto final: -
                        {formatCurrency(pedido.descontoAdminAplicado)}
                        {pedido.descontoAdminTipo === "PERCENTUAL"
                          ? ` (${pedido.descontoAdminValor}%)`
                          : ""}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2">
                    {isAdmin && pedido.descontoAdminAplicado > 0 && (
                      <span className="text-xs text-slate-400 line-through">
                        {formatCurrency(subtotalItens)}
                      </span>
                    )}
                    <span className="text-base font-bold text-aqua-700">
                      {formatCurrency(
                        estaEditando ? previewTotal : pedido.valorTotal
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
