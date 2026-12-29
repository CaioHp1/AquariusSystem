"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { gerarPdfPedido, type PedidoPdfInput } from "@/lib/pdfPedido";

interface BotaoPdfPedidoProps {
  pedido: PedidoPdfInput;
  mostrarDescontoFinal?: boolean;
  variant?: "compact" | "primary";
  label?: string;
}

export function BotaoPdfPedido({
  pedido,
  mostrarDescontoFinal = false,
  variant = "compact",
  label = "Baixar PDF",
}: BotaoPdfPedidoProps) {
  const [gerando, setGerando] = useState(false);

  async function handleClick() {
    setGerando(true);
    try {
      await gerarPdfPedido(pedido, { mostrarDescontoFinal });
    } catch (error) {
      console.error("Erro ao gerar PDF do pedido:", error);
      window.alert("Não foi possível gerar o PDF neste momento.");
    } finally {
      setGerando(false);
    }
  }

  if (variant === "primary") {
    return (
      <button
        type="button"
        disabled={gerando}
        onClick={() => void handleClick()}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-aqua-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-aqua-700 disabled:opacity-60"
      >
        {gerando ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FileDown className="h-4 w-4" />
        )}
        {gerando ? "Gerando PDF..." : label}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={gerando}
      onClick={() => void handleClick()}
      title="Baixar PDF do pedido"
      className="inline-flex items-center gap-1.5 rounded-lg border border-aqua-200 bg-aqua-50/70 px-2.5 py-1 text-xs font-semibold text-aqua-800 transition hover:bg-aqua-100 disabled:opacity-60"
    >
      {gerando ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <FileDown className="h-3.5 w-3.5" />
      )}
      {gerando ? "Gerando..." : label}
    </button>
  );
}
