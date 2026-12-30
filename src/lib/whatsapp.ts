import { formatCurrency, formatDateTime } from "@/lib/format";
import type { PedidoEmailPayload } from "@/lib/email";

export type ProvedorWhatsApp = "callmebot" | "meta_cloud" | "webhook" | null;

function limparNumeroTelefone(raw: string | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

export function getProvedorWhatsApp(): ProvedorWhatsApp {
  const phone = limparNumeroTelefone(process.env.WHATSAPP_PHONE);
  if (process.env.CALLMEBOT_API_KEY?.trim() && phone) {
    return "callmebot";
  }
  if (
    process.env.WHATSAPP_CLOUD_TOKEN?.trim() &&
    process.env.WHATSAPP_CLOUD_PHONE_ID?.trim() &&
    phone
  ) {
    return "meta_cloud";
  }
  if (process.env.WHATSAPP_WEBHOOK_URL?.trim()) {
    return "webhook";
  }
  return null;
}

export function getTelefoneWhatsAppMascarado(): string | null {
  const phone = limparNumeroTelefone(process.env.WHATSAPP_PHONE);
  if (!phone) return null;
  if (phone.length <= 6) return `+${phone}`;
  return `+${phone.slice(0, 4)}...${phone.slice(-4)}`;
}

function montarMensagemNovoPedido(
  pedido: PedidoEmailPayload,
  maxChars = 1500
): string {
  const cabecalho: string[] = [
    "🐟 *Novo pedido — Aquarius Piscicultura*",
    "",
    `👤 *Cliente:* ${pedido.nomeCliente}`,
  ];

  if (pedido.contatoCliente) {
    cabecalho.push(`📱 *Contato:* ${pedido.contatoCliente}`);
  }
  cabecalho.push(`📅 *Data:* ${formatDateTime(pedido.criadoEm)}`);
  if (pedido.linkCatalogo?.nomeReferencia) {
    cabecalho.push(`🔗 *Link:* ${pedido.linkCatalogo.nomeReferencia}`);
  }
  cabecalho.push("", "*Itens:*");

  const rodape: string[] = [];
  if (pedido.observacao) {
    rodape.push("", `📝 *Obs:* ${pedido.observacao}`);
  }
  rodape.push("", `💰 *Valor Total:* ${formatCurrency(pedido.valorTotal)}`);

  const baseLen = cabecalho.join("\n").length + rodape.join("\n").length + 60;
  const linhasItens: string[] = [];
  let usados = baseLen;
  let restantes = 0;

  for (let i = 0; i < pedido.itens.length; i++) {
    const item = pedido.itens[i];
    const subtotal = formatCurrency(item.quantidade * item.precoUnitario);
    const linha = `• ${item.quantidade}x ${item.peixe.nome} — ${subtotal}`;

    if (usados + linha.length + 1 > maxChars && i > 0) {
      restantes = pedido.itens.length - i;
      break;
    }
    linhasItens.push(linha);
    usados += linha.length + 1;
  }

  if (restantes > 0) {
    linhasItens.push(
      `... e mais ${restantes} ${restantes === 1 ? "item" : "itens"} (veja completo no painel)`
    );
  }

  return [...cabecalho, ...linhasItens, ...rodape].join("\n");
}

async function enviarMensagemWhatsAppBruta(
  mensagem: string,
  pedido?: PedidoEmailPayload
): Promise<{ ok: boolean; provider: ProvedorWhatsApp; error?: string }> {
  const provider = getProvedorWhatsApp();
  const phone = limparNumeroTelefone(process.env.WHATSAPP_PHONE);

  if (!provider) {
    return {
      ok: false,
      provider: null,
      error:
        "WhatsApp não configurado. Defina WHATSAPP_PHONE e CALLMEBOT_API_KEY (ou Meta Cloud / WHATSAPP_WEBHOOK_URL) nas variáveis de ambiente.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    if (provider === "callmebot") {
      const apiKey = process.env.CALLMEBOT_API_KEY!.trim();
      const params = new URLSearchParams({
        phone,
        apikey: apiKey,
        text: mensagem,
      });

      const response = await fetch(
        `https://api.callmebot.com/whatsapp.php?${params.toString()}`,
        {
          method: "GET",
          signal: controller.signal,
        }
      );

      const bodyText = await response.text().catch(() => "");
      if (!response.ok || /error|invalid|apikey is wrong/i.test(bodyText)) {
        throw new Error(
          bodyText.trim() || `CallMeBot HTTP ${response.status}`
        );
      }

      return { ok: true, provider: "callmebot" };
    }

    if (provider === "meta_cloud") {
      const token = process.env.WHATSAPP_CLOUD_TOKEN!.trim();
      const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_ID!.trim();

      const response = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "text",
            text: { body: mensagem },
          }),
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`Meta WhatsApp HTTP ${response.status}: ${errBody}`);
      }

      return { ok: true, provider: "meta_cloud" };
    }

    // Webhook genérico (Evolution API / Make / n8n / Z-API)
    const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL!.trim();
    const secret = process.env.WHATSAPP_WEBHOOK_SECRET?.trim();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (secret) {
      headers.Authorization = `Bearer ${secret}`;
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        phone: phone || null,
        message: mensagem,
        pedido: pedido ?? null,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Webhook WhatsApp HTTP ${response.status}: ${errBody}`);
    }

    return { ok: true, provider: "webhook" };
  } catch (error) {
    return {
      ok: false,
      provider,
      error:
        error instanceof Error
          ? error.message
          : "Erro ao enviar mensagem no WhatsApp.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function notificarNovoPedidoWhatsApp(
  pedido: PedidoEmailPayload
): Promise<void> {
  try {
    const provider = getProvedorWhatsApp();
    if (!provider) return;

    const maxChars = provider === "callmebot" ? 1400 : 3500;
    const mensagem = montarMensagemNovoPedido(pedido, maxChars);
    const res = await enviarMensagemWhatsAppBruta(mensagem, pedido);

    if (!res.ok) {
      console.warn("Aviso ao enviar WhatsApp de novo pedido:", res.error);
    }
  } catch (error) {
    console.error("Erro ao notificar novo pedido no WhatsApp:", error);
  }
}

export async function enviarWhatsAppTeste(): Promise<{
  ok: boolean;
  provider: ProvedorWhatsApp;
  error?: string;
}> {
  const mensagem = [
    "🐟 *Aquarius Piscicultura*",
    "",
    "✅ Teste concluído! As notificações automáticas de novos pedidos no WhatsApp estão funcionando.",
    `📅 ${formatDateTime(new Date())}`,
  ].join("\n");

  return enviarMensagemWhatsAppBruta(mensagem);
}
