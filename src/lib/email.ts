import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { StatusPedido } from "@/lib/validators";

export interface PedidoEmailPayload {
  id: number;
  nomeCliente: string;
  contatoCliente?: string | null;
  status: string;
  criadoEm: Date | string;
  observacao?: string | null;
  valorFrete?: number;
  valorTotal: number;
  descontoAdminAplicado?: number;
  linkCatalogo?: {
    titulo: string;
    nomeReferencia: string | null;
  } | null;
  itens: Array<{
    quantidade: number;
    precoUnitario: number;
    peixe: {
      nome: string;
    };
  }>;
}

const STATUS_LABELS: Record<StatusPedido, string> = {
  PENDENTE: "Pendente",
  CONFIRMADO: "Confirmado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getProvedorEmail(): "smtp" | "resend" | null {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    return "smtp";
  }
  if (process.env.RESEND_API_KEY) {
    return "resend";
  }
  return null;
}

export async function resolverDestinatariosAdmin(): Promise<string[]> {
  const lista = new Set<string>();

  const envNotify = process.env.NOTIFY_EMAIL?.trim();
  if (envNotify) {
    for (const part of envNotify.split(/[;,]/)) {
      const email = part.trim().toLowerCase();
      if (email && email.includes("@")) {
        lista.add(email);
      }
    }
  }

  // Se NOTIFY_EMAIL não foi definido, usa automaticamente e-mails reais dos Admins ativos no banco
  if (lista.size === 0) {
    try {
      const admins = await prisma.usuario.findMany({
        where: { perfil: "ADMIN", ativo: true },
        select: { email: true },
      });

      const reais = admins
        .map((a) => a.email.trim().toLowerCase())
        .filter((email) => email && !email.endsWith("@aquarius.com"));

      for (const email of reais) {
        lista.add(email);
      }
    } catch (err) {
      console.warn("Não foi possível consultar e-mails de admins:", err);
    }
  }

  // Se ninguém foi definido mas SMTP_USER é um e-mail, usa o próprio SMTP_USER como fallback
  if (lista.size === 0 && process.env.SMTP_USER?.includes("@")) {
    lista.add(process.env.SMTP_USER.trim().toLowerCase());
  }

  return Array.from(lista);
}

async function enviarEmailBruto(params: {
  to: string[];
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; provider: "smtp" | "resend" | null; error?: string }> {
  const provider = getProvedorEmail();

  if (!provider) {
    return {
      ok: false,
      provider: null,
      error:
        "Envio de e-mail não configurado. Defina SMTP_USER + SMTP_PASS (Gmail) ou RESEND_API_KEY nas variáveis de ambiente.",
    };
  }

  if (params.to.length === 0) {
    return {
      ok: false,
      provider,
      error:
        "Nenhum e-mail de destino encontrado. Cadastre um usuário Admin com e-mail real ou configure NOTIFY_EMAIL.",
    };
  }

  if (provider === "smtp") {
    const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
    const port = Number(process.env.SMTP_PORT || "465");
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    const from =
      process.env.SMTP_FROM?.trim() ||
      `Aquarius Piscicultura <${process.env.SMTP_USER!.trim()}>`;

    await transporter.sendMail({
      from,
      to: params.to.join(", "),
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    return { ok: true, provider: "smtp" };
  }

  // Provedor Resend API
  const from =
    process.env.RESEND_FROM?.trim() ||
    "Aquarius Piscicultura <onboarding@resend.dev>";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Resend HTTP ${response.status}: ${errBody}`);
    }

    return { ok: true, provider: "resend" };
  } finally {
    clearTimeout(timeout);
  }
}

function montarHtmlPedido(params: {
  tituloBanner: string;
  subtituloBanner: string;
  destaqueAtualizacao?: string;
  pedido: PedidoEmailPayload;
}): { html: string; text: string } {
  const { tituloBanner, subtituloBanner, destaqueAtualizacao, pedido } = params;
  const statusLabel =
    STATUS_LABELS[pedido.status as StatusPedido] ?? pedido.status;
  const dataFormatada = formatDateTime(pedido.criadoEm);

  const linhasHtml = pedido.itens
    .map((item, idx) => {
      const bg = idx % 2 === 1 ? "#f7fbfc" : "#ffffff";
      const sub = formatCurrency(item.quantidade * item.precoUnitario);
      return `
        <tr style="background:${bg};">
          <td style="padding:10px 12px;border-bottom:1px solid #e2ecef;font-weight:600;color:#0f172a;">${escapeHtml(item.peixe.nome)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2ecef;text-align:center;color:#334155;">${item.quantidade}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2ecef;text-align:right;color:#334155;">${formatCurrency(item.precoUnitario)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2ecef;text-align:right;font-weight:700;color:#0f172a;">${sub}</td>
        </tr>`;
    })
    .join("");

  const html = `
  <div style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dbe8ec;">
      <div style="background:#1f5466;padding:22px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#b7e1e8;font-weight:700;">Aquarius Piscicultura</div>
        <h1 style="margin:6px 0 4px 0;font-size:20px;line-height:1.3;">${escapeHtml(tituloBanner)}</h1>
        <p style="margin:0;font-size:13px;color:#d9f0f3;">${escapeHtml(subtituloBanner)}</p>
      </div>

      <div style="padding:22px 24px;">
        ${
          destaqueAtualizacao
            ? `<div style="margin-bottom:16px;padding:12px 14px;background:#f0f9fa;border:1px solid #b7e1e8;border-radius:10px;font-size:13px;color:#1f5466;">
                 <strong>Atualização:</strong> ${escapeHtml(destaqueAtualizacao)}
               </div>`
            : ""
        }

        <div style="margin-bottom:18px;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:13px;line-height:1.6;">
          <div><strong>Cliente:</strong> ${escapeHtml(pedido.nomeCliente)}</div>
          ${
            pedido.contatoCliente
              ? `<div><strong>Contato:</strong> ${escapeHtml(pedido.contatoCliente)}</div>`
              : ""
          }
          <div><strong>Data:</strong> ${escapeHtml(dataFormatada)}</div>
          <div><strong>Status:</strong> ${escapeHtml(statusLabel)}</div>
          ${
            pedido.linkCatalogo?.nomeReferencia
              ? `<div><strong>Origem:</strong> ${escapeHtml(pedido.linkCatalogo.nomeReferencia)}</div>`
              : ""
          }
        </div>

        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;border:1px solid #e2ecef;border-radius:8px;overflow:hidden;">
          <thead>
            <tr style="background:#1f5466;color:#ffffff;">
              <th style="padding:10px 12px;text-align:left;">Peixe</th>
              <th style="padding:10px 12px;text-align:center;">Qtd</th>
              <th style="padding:10px 12px;text-align:right;">Unit.</th>
              <th style="padding:10px 12px;text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${linhasHtml}
          </tbody>
        </table>

        ${
          pedido.observacao
            ? `<div style="margin-top:14px;padding:10px 14px;background:#f8fafc;border-radius:8px;font-size:12px;color:#475569;">
                 <strong>Observação:</strong> ${escapeHtml(pedido.observacao)}
               </div>`
            : ""
        }

        ${
          (pedido.valorFrete ?? 0) > 0
            ? `<div style="margin-top:14px;padding:10px 14px;background:#f0f9fa;border:1px solid #b7e1e8;border-radius:8px;font-size:13px;color:#1f5466;">
                 <strong>Frete para envio:</strong> ${formatCurrency(pedido.valorFrete ?? 0)}
               </div>`
            : ""
        }

        <div style="margin-top:18px;padding:14px 16px;background:#1f5466;color:#ffffff;border-radius:10px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Valor Final: </span>
          <span style="font-size:20px;font-weight:700;margin-left:8px;">${formatCurrency(pedido.valorTotal)}</span>
        </div>
      </div>

      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
        Notificação automática • Aquarius Piscicultura
      </div>
    </div>
  </div>`;

  const linhasTexto = pedido.itens
    .map(
      (i) =>
        `- ${i.quantidade}x ${i.peixe.nome} (${formatCurrency(i.precoUnitario)} un.) = ${formatCurrency(i.quantidade * i.precoUnitario)}`
    )
    .join("\n");

  const text = [
    `Aquarius Piscicultura — ${tituloBanner}`,
    destaqueAtualizacao ? `Atualização: ${destaqueAtualizacao}` : "",
    `Cliente: ${pedido.nomeCliente}`,
    pedido.contatoCliente ? `Contato: ${pedido.contatoCliente}` : "",
    `Data: ${dataFormatada}`,
    `Status: ${statusLabel}`,
    "",
    "Itens:",
    linhasTexto,
    pedido.observacao ? `\nObservação: ${pedido.observacao}` : "",
    (pedido.valorFrete ?? 0) > 0
      ? `Frete para envio: ${formatCurrency(pedido.valorFrete ?? 0)}`
      : "",
    `\nValor Final: ${formatCurrency(pedido.valorTotal)}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { html, text };
}

export async function notificarNovoPedido(
  pedido: PedidoEmailPayload
): Promise<void> {
  try {
    if (!getProvedorEmail()) return;
    const destinatarios = await resolverDestinatariosAdmin();
    if (destinatarios.length === 0) return;

    const { html, text } = montarHtmlPedido({
      tituloBanner: `Novo pedido de ${pedido.nomeCliente}`,
      subtituloBanner: `Valor total: ${formatCurrency(pedido.valorTotal)}`,
      pedido,
    });

    const result = await enviarEmailBruto({
      to: destinatarios,
      subject: `Novo pedido — ${pedido.nomeCliente} (${formatCurrency(pedido.valorTotal)})`,
      html,
      text,
    });

    if (!result.ok) {
      console.warn("Aviso ao enviar e-mail de novo pedido:", result.error);
    }
  } catch (error) {
    console.error("Erro ao notificar novo pedido por e-mail:", error);
  }
}

export async function notificarAtualizacaoPedido(
  pedido: PedidoEmailPayload,
  resumoMudancas: string[]
): Promise<void> {
  try {
    if (!getProvedorEmail()) return;
    const destinatarios = await resolverDestinatariosAdmin();
    if (destinatarios.length === 0) return;

    const statusLabel =
      STATUS_LABELS[pedido.status as StatusPedido] ?? pedido.status;
    const destaque =
      resumoMudancas.length > 0
        ? resumoMudancas.join(" • ")
        : `Status atual: ${statusLabel}`;

    const { html, text } = montarHtmlPedido({
      tituloBanner: `Pedido atualizado — ${pedido.nomeCliente}`,
      subtituloBanner: `Status: ${statusLabel} • Total: ${formatCurrency(pedido.valorTotal)}`,
      destaqueAtualizacao: destaque,
      pedido,
    });

    const result = await enviarEmailBruto({
      to: destinatarios,
      subject: `Atualização de pedido — ${pedido.nomeCliente} (${statusLabel})`,
      html,
      text,
    });

    if (!result.ok) {
      console.warn(
        "Aviso ao enviar e-mail de atualização de pedido:",
        result.error
      );
    }
  } catch (error) {
    console.error("Erro ao notificar atualização de pedido por e-mail:", error);
  }
}

export async function enviarEmailTeste(
  destinatarioOpcional?: string
): Promise<{
  ok: boolean;
  provider: "smtp" | "resend" | null;
  destinatarios: string[];
  error?: string;
}> {
  const destinatarios = destinatarioOpcional
    ? [destinatarioOpcional.trim().toLowerCase()]
    : await resolverDestinatariosAdmin();

  try {
    const res = await enviarEmailBruto({
      to: destinatarios,
      subject: "Teste de notificações — Aquarius Piscicultura",
      text: "Parabéns! As notificações automáticas de pedidos por e-mail da Aquarius Piscicultura estão funcionando perfeitamente.",
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #dbe8ec;border-radius:12px;">
          <h2 style="margin:0 0 8px 0;color:#1f5466;">Aquarius Piscicultura</h2>
          <p style="margin:0 0 12px 0;color:#334155;font-size:14px;">
            Parabéns! As notificações automáticas de novos pedidos e atualizações por e-mail estão configuradas e funcionando corretamente.
          </p>
          <p style="margin:0;color:#64748b;font-size:12px;">
            Enviado em ${escapeHtml(formatDateTime(new Date()))}
          </p>
        </div>`,
    });

    return {
      ok: res.ok,
      provider: res.provider,
      destinatarios,
      error: res.error,
    };
  } catch (error) {
    return {
      ok: false,
      provider: getProvedorEmail(),
      destinatarios,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao enviar e-mail de teste.",
    };
  }
}
