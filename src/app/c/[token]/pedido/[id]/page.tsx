import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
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
  PENDENTE: "Recebido",
  CONFIRMADO: "Confirmado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

const STATUS_STYLES: Record<StatusPedido, string> = {
  PENDENTE: "border-amber-300 bg-amber-50 text-amber-900",
  CONFIRMADO: "border-sky-300 bg-sky-50 text-sky-900",
  ENTREGUE: "border-emerald-300 bg-emerald-50 text-emerald-900",
  CANCELADO: "border-rose-300 bg-rose-50 text-rose-800",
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
          pedido.valorFrete > 0
            ? `*Frete para envio:* ${formatCurrency(pedido.valorFrete)}`
            : "",
          `\n*Valor Total:* ${formatCurrency(pedido.valorTotal)}`,
        ]
          .filter(Boolean)
          .join("\n")
      )}`
    : null;

  return (
    <main className="min-h-screen bg-slate-100/80 px-3 py-6 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-xl">
        <div className="overflow-hidden rounded-2xl border-2 border-emerald-200 bg-white shadow-xl shadow-slate-900/5">
          {/* Topo acolhedor de sucesso */}
          <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-7 text-center text-white sm:px-6 sm:py-8">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-white/20 backdrop-blur">
              <CheckCircle2 className="h-10 w-10 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold sm:text-3xl">
              Pedido enviado com sucesso!
            </h1>
            <p className="mt-2 text-sm text-emerald-50 sm:text-base">
              Obrigado, <strong>{pedido.nomeCliente}</strong>! Já recebemos seu
              pedido aqui na <strong>Aquarius Piscicultura</strong>.
            </p>
          </div>

          <div className="p-5 sm:p-6">
            {/* Ações principais logo no topo no celular para fácil acesso */}
            {whatsappHref && (
              <div className="mb-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 text-center">
                <p className="mb-2.5 text-sm font-semibold text-emerald-950">
                  Quer enviar este pedido direto no nosso WhatsApp?
                </p>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-5 w-5" />
                  Enviar pedido no WhatsApp
                </a>
              </div>
            )}

            {/* Dados do pedido */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Data do pedido
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {formatDateTime(pedido.criadoEm)}
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border-2 px-3.5 py-1 text-sm font-bold ${
                  STATUS_STYLES[status]
                }`}
              >
                {STATUS_LABELS[status]}
              </span>
            </div>

            {/* Identificação registrada */}
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base text-slate-800">
              <div className="flex items-center gap-2.5">
                <UserIcon className="h-5 w-5 shrink-0 text-aqua-700" />
                <span>
                  <span className="text-sm text-slate-500">Cliente:</span>{" "}
                  <strong className="font-bold text-slate-950">
                    {pedido.nomeCliente}
                  </strong>
                </span>
              </div>
              {pedido.contatoCliente && (
                <div className="flex items-center gap-2.5 text-sm">
                  <Phone className="h-4 w-4 shrink-0 text-aqua-700" />
                  <span className="font-semibold">{pedido.contatoCliente}</span>
                </div>
              )}
            </div>

            {/* Itens */}
            <div className="mt-5">
              <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Peixes do seu pedido
              </h2>
              <div className="divide-y divide-slate-200 rounded-xl border-2 border-slate-200">
                {pedido.itens.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 text-base"
                  >
                    <div>
                      <p className="font-bold text-slate-950">
                        {item.quantidade} un. — {item.peixe.nome}
                      </p>
                      <p className="text-sm text-slate-500">
                        {formatCurrency(item.precoUnitario)} cada
                      </p>
                    </div>
                    <span className="shrink-0 font-extrabold text-slate-950">
                      {formatCurrency(item.quantidade * item.precoUnitario)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {pedido.observacao && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <span className="font-bold text-slate-900">Observação:</span>{" "}
                {pedido.observacao}
              </div>
            )}

            {/* Frete (quando adicionado pelo vendedor) */}
            {pedido.valorFrete > 0 && (
              <div className="mt-4 flex items-center justify-between rounded-xl border-2 border-aqua-200 bg-aqua-50/70 px-4 py-3 text-base">
                <span className="font-bold text-aqua-900">
                  Frete para envio
                </span>
                <span className="font-extrabold text-aqua-900">
                  {formatCurrency(pedido.valorFrete)}
                </span>
              </div>
            )}

            {/* Total final bem destacado */}
            <div className="mt-5 flex items-baseline justify-between rounded-2xl bg-aqua-950 px-5 py-4 text-white">
              <span className="text-base font-bold uppercase tracking-wide text-cyan-100">
                Valor Total
              </span>
              <span className="text-2xl font-extrabold">
                {formatCurrency(pedido.valorTotal)}
              </span>
            </div>

            {/* Botões de ação */}
            <div className="mt-6 flex flex-col gap-3 border-t-2 border-slate-100 pt-5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <BotaoPdfPedido
                  pedido={{
                    id: pedido.id,
                    nomeCliente: pedido.nomeCliente,
                    contatoCliente: pedido.contatoCliente,
                    status,
                    criadoEm: pedido.criadoEm.toISOString(),
                    observacao: pedido.observacao,
                    valorFrete: pedido.valorFrete,
                    valorTotal: pedido.valorTotal,
                    itens: pedido.itens.map((item) => ({
                      quantidade: item.quantidade,
                      precoUnitario: item.precoUnitario,
                      peixe: { nome: item.peixe.nome },
                    })),
                  }}
                  mostrarDescontoFinal={false}
                  variant="primary"
                  label="Baixar comprovante PDF"
                />

                <Link
                  href={`/c/${cleanToken}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Fazer outro pedido
                </Link>
              </div>

              <div className="mt-1 inline-flex items-center justify-center gap-2 text-xs font-semibold text-aqua-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-aquarius.jpg"
                  alt="Aquarius Piscicultura"
                  className="h-7 w-7 rounded-full object-cover ring-1 ring-aqua-200"
                />
                Aquarius Piscicultura
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
