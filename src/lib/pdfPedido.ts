import { formatCurrency, formatDateTime } from "@/lib/format";
import type { StatusPedido, TipoDescontoAdmin } from "@/lib/validators";

export interface PedidoPdfInput {
  id: number;
  nomeCliente: string;
  contatoCliente?: string | null;
  status: StatusPedido;
  criadoEm: string;
  observacao?: string | null;
  valorTotal: number;
  descontoAdminTipo?: TipoDescontoAdmin;
  descontoAdminValor?: number;
  descontoAdminAplicado?: number;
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

const STATUS_COLORS: Record<
  StatusPedido,
  { bg: [number, number, number]; text: [number, number, number] }
> = {
  PENDENTE: { bg: [254, 243, 199], text: [146, 64, 14] },
  CONFIRMADO: { bg: [224, 242, 254], text: [7, 89, 133] },
  ENTREGUE: { bg: [209, 250, 229], text: [6, 95, 70] },
  CANCELADO: { bg: [255, 228, 230], text: [159, 18, 57] },
};

function slugArquivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export async function gerarPdfPedido(
  pedido: PedidoPdfInput,
  options?: { mostrarDescontoFinal?: boolean }
): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182

  // 1. Cabeçalho institucional (faixa azul-petróleo)
  doc.setFillColor(31, 84, 102); // #1f5466
  doc.rect(0, 0, pageWidth, 35, "F");

  // Filete decorativo aqua
  doc.setFillColor(76, 171, 190); // #4cabbe
  doc.rect(0, 35, pageWidth, 1.8, "F");

  // Emblema circular com silhueta estilizada de peixe
  doc.setFillColor(42, 115, 137);
  doc.circle(margin + 7, 17.5, 7, "F");
  doc.setFillColor(217, 240, 243);
  doc.ellipse(margin + 7.6, 17.5, 3.6, 2.2, "F");
  doc.triangle(
    margin + 4.3,
    17.5,
    margin + 2.1,
    15.3,
    margin + 2.1,
    19.7,
    "F"
  );
  doc.setFillColor(31, 84, 102);
  doc.circle(margin + 9.4, 17.1, 0.55, "F");

  // Nome da marca
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("AQUARIUS PISCICULTURA", margin + 17.5, 16.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(203, 232, 239);
  doc.text(
    "Comprovante de Pedido  •  Peixes Ornamentais",
    margin + 17.5,
    22.5
  );

  // Número do pedido e status à direita
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`PEDIDO #${pedido.id}`, pageWidth - margin, 15, {
    align: "right",
  });

  const statusLabel = STATUS_LABELS[pedido.status] ?? pedido.status;
  const statusPalette = STATUS_COLORS[pedido.status] ?? STATUS_COLORS.PENDENTE;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  const pillWidth = Math.max(24, doc.getTextWidth(statusLabel) + 8);
  const pillX = pageWidth - margin - pillWidth;
  doc.setFillColor(...statusPalette.bg);
  doc.roundedRect(pillX, 19, pillWidth, 6.2, 2.8, 2.8, "F");
  doc.setTextColor(...statusPalette.text);
  doc.text(statusLabel, pillX + pillWidth / 2, 23.2, { align: "center" });

  // 2. Cartão de dados do cliente e resumo
  const totalEspecies = pedido.itens.length;
  const totalPeixes = pedido.itens.reduce((acc, i) => acc + i.quantidade, 0);
  const cardY = 42;
  const cardH = pedido.contatoCliente ? 24 : 20;

  doc.setFillColor(244, 249, 250);
  doc.setDrawColor(207, 228, 233);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, cardY, contentWidth, cardH, 3, 3, "FD");

  // Coluna esquerda: Cliente
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(91, 122, 133);
  doc.text("CLIENTE", margin + 4.5, cardY + 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  const nomeCortado = doc.splitTextToSize(pedido.nomeCliente, 98)[0] ?? "";
  doc.text(nomeCortado, margin + 4.5, cardY + 12.2);

  if (pedido.contatoCliente) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Contato: ${pedido.contatoCliente}`,
      margin + 4.5,
      cardY + 18.5
    );
  }

  // Coluna direita: Data e quantidade total
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(91, 122, 133);
  doc.text("DATA E QUANTIDADE", pageWidth - margin - 4.5, cardY + 6, {
    align: "right",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(31, 84, 102);
  doc.text(
    `${totalEspecies} ${totalEspecies === 1 ? "espécie" : "espécies"}  •  ${totalPeixes} ${totalPeixes === 1 ? "peixe" : "peixes"}`,
    pageWidth - margin - 4.5,
    cardY + 12.2,
    { align: "right" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Emitido em ${formatDateTime(pedido.criadoEm)}`,
    pageWidth - margin - 4.5,
    cardY + (pedido.contatoCliente ? 18.5 : 17),
    { align: "right" }
  );

  // 3. Tabela de peixes escolhidos
  const tableStartY = cardY + cardH + 6;
  const rows = pedido.itens.map((item, index) => [
    String(index + 1),
    item.peixe.nome,
    String(item.quantidade),
    formatCurrency(item.precoUnitario),
    formatCurrency(item.quantidade * item.precoUnitario),
  ]);

  autoTable(doc, {
    startY: tableStartY,
    head: [["#", "Peixe / Espécie", "Qtd", "Valor Unit.", "Subtotal"]],
    body: rows,
    margin: { left: margin, right: margin, bottom: 22 },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 9,
      textColor: [30, 41, 59],
      lineColor: [226, 236, 239],
      lineWidth: 0.25,
      cellPadding: { top: 2.8, right: 3, bottom: 2.8, left: 3 },
      valign: "middle",
    },
    headStyles: {
      fillColor: [31, 84, 102],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: { top: 3.2, right: 3, bottom: 3.2, left: 3 },
    },
    alternateRowStyles: {
      fillColor: [247, 251, 252],
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 11, textColor: [100, 116, 139] },
      1: { halign: "left", fontStyle: "bold" },
      2: { halign: "center", cellWidth: 18, fontStyle: "bold" },
      3: { halign: "right", cellWidth: 30 },
      4: {
        halign: "right",
        cellWidth: 33,
        fontStyle: "bold",
        textColor: [15, 23, 42],
      },
    },
  });

  const lastTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? tableStartY + 20;

  let currentY = lastTableY + 6;

  // 4. Bloco de observação (se houver)
  if (pedido.observacao && pedido.observacao.trim().length > 0) {
    const obsLines = doc.splitTextToSize(
      pedido.observacao.trim(),
      contentWidth - 10
    ) as string[];
    const obsHeight = Math.max(14, 9 + obsLines.length * 4.3);

    if (currentY + obsHeight > pageHeight - 24) {
      doc.addPage();
      currentY = 18;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, currentY, contentWidth, obsHeight, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text("Observações:", margin + 4.5, currentY + 5.8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    doc.text(obsLines, margin + 4.5, currentY + 10.8);

    currentY += obsHeight + 6;
  }

  // 5. Resumo Financeiro (card alinhado à direita)
  const subtotalItens =
    Math.round(
      pedido.itens.reduce(
        (acc, i) => acc + i.quantidade * i.precoUnitario,
        0
      ) * 100
    ) / 100;
  const mostrarDesconto =
    Boolean(options?.mostrarDescontoFinal) &&
    (pedido.descontoAdminAplicado ?? 0) > 0;

  const boxWidth = 86;
  const boxX = pageWidth - margin - boxWidth;
  const boxHeight = mostrarDesconto ? 33 : 18;

  if (currentY + boxHeight > pageHeight - 24) {
    doc.addPage();
    currentY = 18;
  }

  if (mostrarDesconto) {
    doc.setFillColor(244, 249, 250);
    doc.setDrawColor(183, 225, 232);
    doc.setLineWidth(0.35);
    doc.roundedRect(boxX, currentY, boxWidth, boxHeight, 3, 3, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text("Subtotal dos itens", boxX + 4.5, currentY + 7);
    doc.text(formatCurrency(subtotalItens), boxX + boxWidth - 4.5, currentY + 7, {
      align: "right",
    });

    const labelDesc =
      pedido.descontoAdminTipo === "PERCENTUAL" &&
      (pedido.descontoAdminValor ?? 0) > 0
        ? `Desconto (${pedido.descontoAdminValor}%)`
        : "Desconto";
    doc.setFont("helvetica", "bold");
    doc.setTextColor(4, 120, 87);
    doc.text(labelDesc, boxX + 4.5, currentY + 13.5);
    doc.text(
      `-${formatCurrency(pedido.descontoAdminAplicado ?? 0)}`,
      boxX + boxWidth - 4.5,
      currentY + 13.5,
      { align: "right" }
    );

    // Faixa destacada do valor final
    doc.setFillColor(31, 84, 102);
    doc.roundedRect(boxX, currentY + 18, boxWidth, 15, 2.5, 2.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("VALOR FINAL", boxX + 4.5, currentY + 27);
    doc.setFontSize(13);
    doc.text(
      formatCurrency(pedido.valorTotal),
      boxX + boxWidth - 4.5,
      currentY + 27.3,
      { align: "right" }
    );
  } else {
    doc.setFillColor(31, 84, 102);
    doc.roundedRect(boxX, currentY, boxWidth, 16, 3, 3, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("VALOR FINAL", boxX + 4.5, currentY + 9.8);
    doc.setFontSize(13.5);
    doc.text(
      formatCurrency(pedido.valorTotal),
      boxX + boxWidth - 4.5,
      currentY + 10.2,
      { align: "right" }
    );
  }

  // 6. Rodapé em todas as páginas
  const totalPages = doc.getNumberOfPages();
  const geradoEm = formatDateTime(new Date());

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Aquarius Piscicultura  •  PDF gerado em ${geradoEm}`,
      margin,
      pageHeight - 10
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      pageWidth - margin,
      pageHeight - 10,
      { align: "right" }
    );
  }

  const slugNome = slugArquivo(pedido.nomeCliente) || "cliente";
  doc.save(`pedido-${pedido.id}-${slugNome}.pdf`);
}
