import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Fish,
  MessageCircle,
  Phone,
  User as UserIcon,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { decodePedidoRef } from "@/lib/orderRef";
import { BotaoPdfPedido } from "@/components/BotaoPdfPedido";
import type { StatusPedido } from "@/lib/validators";

export const dynamic = "force-dynamic";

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

export default async function PedidoPublicoConfirmacaoPage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id: rawRef } = await params;
  const pedidoId = decodePedidoRef(rawRef);
  const cleanToken = token.trim().toLowerCase();

  if (!pedidoId) {
    notFound();
  }

  const pedido = await prisma.pedido.findUnique({
    where: { id: pedidoId },
    include: {
      linkCatalogo: {
        select: {
          token: true,
          titulo: true,
        },
      },
      itens: {
        include: {
          peixe: {
            select: {
              nome: true,
            },
          },
        },
      },
    },
  });

  if (!pedido || pedido.linkCatalogo?.token !== cleanToken) {
    notFound();
  }

  const status = pedido.status as StatusPedido;
  const whatsappVendedor = (process.env.WHATSAPP_PHONE ?? "").replace(/\D/g, "");
  const whatsappHref = whatsappVendedor
    ? `https://wa.me/${whatsappVendedor}?text=${encodeURIComponent(
        [
          "Olá! Acabei de fazer um pedido na *Aquarius Piscicultura*:",
          "",
          `*Cliente:* ${pedido.nomeCliente}`,
          pedido.contatoCliente ? `*Contato:* ${pedido.contatoCliente}` : "",
          "",
          "*Itens:*",
          ...pedido.itens.map(
            (item) =>
              `• ${item.quantidade}x ${item.peixe.nome} — ${formatCurrency(item.quantidade * item.precoUnitario)}`
          ),
          pedido.observacao ? `\n*Observação:* ${pedido.observacao}` : "",
          `\n*Valor Total:* ${formatCurrency(pedido.valorTotal)}`,
        ]
          .filter(Boolean)
          .join("\n")
      )}`
    : null;

  return (
    <main className="min-h-screen bg-gradient-to-br from-aqua-50 via-slate-50 to-cyan-100/40 px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-xl">
        <div className="overflow-hidden rounded-2xl border border-aqua-100 bg-white shadow-xl shadow-aqua-950/5">
          {/* Topo de confirmação */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-6 text-center text-white sm:px-6 sm:py-7">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur sm:h-14 sm:w-14">
              <CheckCircle2 className="h-7 w-7 text-white sm:h-8 sm:w-8" />
            </div>
            <h1 className="text-xl font-bold sm:text-2xl">
              Pedido registrado!
            </h1>
            <p className="mt-1 text-xs text-emerald-50 sm:text-sm">
              Obrigado, <strong>{pedido.nomeCliente}</strong>! Seu pedido foi
              recebido e já está registrado.
            </p>
          </div>

          <div className="p-4 sm:p-6">
            {/* Dados do pedido */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-400">
                  {pedido.linkCatalogo.titulo ||
                    "Catálogo de Peixes Ornamentais"}
                </p>
                <p className="text-xs font-medium text-slate-600">
                  Realizado em {formatDateTime(pedido.criadoEm)}
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                  STATUS_STYLES[status]
                }`}
              >
                Status: {STATUS_LABELS[status]}
              </span>
            </div>

            {/* Identificação registrada */}
            <div className="mt-4 flex flex-wrap gap-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <UserIcon className="h-4 w-4 text-aqua-600" />
                <span>
                  <span className="text-xs text-slate-400">Cliente:</span>{" "}
                  <strong className="font-semibold text-slate-900">
                    {pedido.nomeCliente}
                  </strong>
                </span>
              </div>
              {pedido.contatoCliente && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-aqua-600" />
                  <span>{pedido.contatoCliente}</span>
                </div>
              )}
            </div>

            {/* Itens */}
            <div className="mt-5">
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Itens do pedido
              </h2>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {pedido.itens.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {item.quantidade}× {item.peixe.nome}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatCurrency(item.precoUnitario)} un.
                      </p>
                    </div>
                    <span className="font-semibold text-slate-800">
                      {formatCurrency(item.quantidade * item.precoUnitario)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {pedido.observacao && (
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">
                  Observação:
                </span>{" "}
                {pedido.observacao}
              </div>
            )}

            {/* Total final discreto */}
            <div className="mt-5 flex items-baseline justify-between border-t border-slate-100 pt-4">
              <span className="font-semibold text-slate-800">Valor total</span>
              <span className="text-xl font-bold text-aqua-700">
                {formatCurrency(pedido.valorTotal)}
              </span>
            </div>

            {/* Ações */}
            <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar no WhatsApp
                  </a>
                )}
                <BotaoPdfPedido
                  pedido={{
                    id: pedido.id,
                    nomeCliente: pedido.nomeCliente,
                    contatoCliente: pedido.contatoCliente,
                    status,
                    criadoEm: pedido.criadoEm.toISOString(),
                    observacao: pedido.observacao,
                    valorTotal: pedido.valorTotal,
                    itens: pedido.itens.map((item) => ({
                      quantidade: item.quantidade,
                      precoUnitario: item.precoUnitario,
                      peixe: { nome: item.peixe.nome },
                    })),
                  }}
                  mostrarDescontoFinal={false}
                  variant="primary"
                  label="Baixar PDF do Pedido"
                />
                <Link
                  href={`/c/${cleanToken}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar ao catálogo
                </Link>
              </div>

              <div className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-aqua-700 sm:justify-end">
                <Fish className="h-4 w-4" />
                Aquarius Piscicultura
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
