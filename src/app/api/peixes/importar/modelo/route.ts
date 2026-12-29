import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireApiAuth } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiAuth("ADMIN");
  if (auth.response) return auth.response;

  const dadosExemplo = [
    { "NOME VULGAR": "AURATUS AZUL MD", "R$": 6.0 },
    { "NOME VULGAR": "SOCOLOFI AZUL", "R$": 2.5 },
    { "NOME VULGAR": "ZEBRA LARANJA 5 A 6 CM", "R$": 6.0 },
    { "NOME VULGAR": "TETRA NEON NEGRO", "R$": 2.8 },
  ];

  const worksheet = XLSX.utils.json_to_sheet(dadosExemplo);
  worksheet["!cols"] = [{ wch: 34 }, { wch: 14 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Peixes");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="modelo-tabela-peixes.xlsx"',
    },
  });
}
