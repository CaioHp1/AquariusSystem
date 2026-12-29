import crypto from "node:crypto";
import { roundMoney } from "@/lib/validators";

export interface PrecoCalculado {
  precoOriginal: number;
  precoFinal: number;
  temDesconto: boolean;
  descontoEfetivoPercentual: number;
}

export function calcularPrecoComDesconto(
  precoOriginal: number,
  descontoPercentual: number,
  precoEspecial?: number | null
): PrecoCalculado {
  const base = roundMoney(precoOriginal);

  if (
    precoEspecial !== undefined &&
    precoEspecial !== null &&
    Number.isFinite(precoEspecial) &&
    precoEspecial > 0
  ) {
    const especial = roundMoney(precoEspecial);
    const temDesconto = especial < base;
    const pct =
      base > 0 && temDesconto
        ? Math.round(((base - especial) / base) * 100)
        : 0;
    return {
      precoOriginal: base,
      precoFinal: especial,
      temDesconto,
      descontoEfetivoPercentual: pct,
    };
  }

  if (descontoPercentual > 0) {
    const fator = Math.max(0, 1 - descontoPercentual / 100);
    const comDesconto = roundMoney(base * fator);
    return {
      precoOriginal: base,
      precoFinal: comDesconto,
      temDesconto: comDesconto < base,
      descontoEfetivoPercentual: roundMoney(descontoPercentual),
    };
  }

  return {
    precoOriginal: base,
    precoFinal: base,
    temDesconto: false,
    descontoEfetivoPercentual: 0,
  };
}

export function slugifyToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
}

export function gerarTokenExclusivo(base?: string | null): string {
  const prefix = base ? slugifyToken(base) : "cliente";
  const sufixo = crypto.randomBytes(3).toString("hex");
  return prefix ? `${prefix}-${sufixo}` : `cat-${sufixo}`;
}

export function isLinkExpirado(
  expiraEm: Date | string | null | undefined
): boolean {
  if (!expiraEm) return false;
  const date = typeof expiraEm === "string" ? new Date(expiraEm) : expiraEm;
  return date.getTime() < Date.now();
}
