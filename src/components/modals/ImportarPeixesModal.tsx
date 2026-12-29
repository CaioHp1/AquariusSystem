"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { formatCurrency } from "@/lib/format";
import {
  normalizarTexto,
  parseTextoParaPeixes,
  type PeixeImportadoDraft,
} from "@/lib/importParser";
import type { PeixeDTO } from "@/types";

interface ImportarPeixesModalProps {
  open: boolean;
  onClose: () => void;
  peixesExistentes: PeixeDTO[];
  onImported: (result: {
    criados: number;
    atualizados: number;
    peixes: PeixeDTO[];
  }) => void;
}

interface LinhaEditavel extends PeixeImportadoDraft {
  _key: string;
  selecionado: boolean;
}

const ACCEPTED_FILES =
  ".xlsx,.xls,.csv,.ods,.png,.jpg,.jpeg,.webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,image/png,image/jpeg,image/webp";

function createKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function preprocessarImagemParaOcr(
  file: File
): Promise<HTMLCanvasElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Não foi possível decodificar a imagem enviada."));
      image.src = objectUrl;
    });

    const minWidth = 1600;
    const maxWidth = 2800;
    let scale = 1;
    if (img.width < minWidth) {
      scale = Math.min(2.5, minWidth / img.width);
    } else if (img.width > maxWidth) {
      scale = maxWidth / img.width;
    }

    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const contrast = 1.28;

    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const adjusted = Math.max(
        0,
        Math.min(255, (lum - 128) * contrast + 128)
      );
      data[i] = adjusted;
      data[i + 1] = adjusted;
      data[i + 2] = adjusted;
    }
    ctx.putImageData(imageData, 0, 0);

    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ImportarPeixesModal({
  open,
  onClose,
  peixesExistentes,
  onImported,
}: ImportarPeixesModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [arquivoNome, setArquivoNome] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [origemLeitura, setOrigemLeitura] = useState<
    "spreadsheet" | "vision_ai" | "client_ocr" | null
  >(null);

  const [analisando, setAnalisando] = useState(false);
  const [progressoOcr, setProgressoOcr] = useState<number | null>(null);
  const [statusAnalise, setStatusAnalise] = useState<string>("");
  const [textoOcrBruto, setTextoOcrBruto] = useState<string | null>(null);

  const [linhas, setLinhas] = useState<LinhaEditavel[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizarExistentes, setAtualizarExistentes] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setArquivoNome(null);
      setOrigemLeitura(null);
      setLinhas([]);
      setAvisos([]);
      setErro(null);
      setAnalisando(false);
      setProgressoOcr(null);
      setStatusAnalise("");
      setTextoOcrBruto(null);
      setAtualizarExistentes(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const mapaExistentes = useMemo(() => {
    return new Map(peixesExistentes.map((p) => [normalizarTexto(p.nome), p]));
  }, [peixesExistentes]);

  const linhasSelecionadas = useMemo(
    () => linhas.filter((l) => l.selecionado),
    [linhas]
  );

  function limparArquivo() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setArquivoNome(null);
    setOrigemLeitura(null);
    setLinhas([]);
    setAvisos([]);
    setErro(null);
    setTextoOcrBruto(null);
    setProgressoOcr(null);
    setStatusAnalise("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function processarArquivo(file: File) {
    limparArquivo();
    setArquivoNome(file.name);
    setAnalisando(true);
    setErro(null);

    const isImage =
      file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name);

    if (isImage) {
      setPreviewUrl(URL.createObjectURL(file));
    }

    try {
      setStatusAnalise(
        isImage ? "Analisando imagem..." : "Lendo planilha Excel/CSV..."
      );

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/peixes/importar/analisar", {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível analisar o arquivo enviado.");
        setAnalisando(false);
        return;
      }

      if (data.requiresClientOcr && isImage) {
        setOrigemLeitura("client_ocr");
        setStatusAnalise("Preparando imagem para leitura de texto (OCR)...");
        setProgressoOcr(5);

        const canvas = await preprocessarImagemParaOcr(file);
        setStatusAnalise("Carregando leitor OCR em português...");
        setProgressoOcr(15);

        const { createWorker } = await import("tesseract.js");
        const worker = await createWorker("por", 1, {
          logger: (msg) => {
            if (
              msg.status === "recognizing text" &&
              typeof msg.progress === "number"
            ) {
              setStatusAnalise("Lendo peixes e valores da imagem...");
              setProgressoOcr(Math.round(25 + msg.progress * 70));
            }
          },
        });

        try {
          const {
            data: { text },
          } = await worker.recognize(canvas);

          setTextoOcrBruto(text);
          setProgressoOcr(100);

          const resultado = parseTextoParaPeixes(text);
          setAvisos(resultado.avisos);
          setLinhas(
            resultado.itens.map((item) => ({
              ...item,
              _key: createKey(),
              selecionado: true,
            }))
          );
        } finally {
          await worker.terminate();
        }
      } else {
        setOrigemLeitura(data.source ?? "spreadsheet");
        setAvisos(Array.isArray(data.avisos) ? data.avisos : []);
        const itensExtraidos: PeixeImportadoDraft[] = Array.isArray(data.itens)
          ? data.itens
          : [];
        setLinhas(
          itensExtraidos.map((item) => ({
            ...item,
            _key: createKey(),
            selecionado: true,
          }))
        );
      }
    } catch (err) {
      console.error("Erro na análise de importação:", err);
      setErro(
        "Erro ao ler o arquivo. Se for uma imagem, verifique a nitidez ou tente enviar uma planilha Excel."
      );
    } finally {
      setAnalisando(false);
      setProgressoOcr(null);
      setStatusAnalise("");
    }
  }

  function atualizarLinha(key: string, patch: Partial<LinhaEditavel>) {
    setLinhas((prev) =>
      prev.map((l) => (l._key === key ? { ...l, ...patch } : l))
    );
  }

  function removerLinha(key: string) {
    setLinhas((prev) => prev.filter((l) => l._key !== key));
  }

  function adicionarLinhaManual() {
    setLinhas((prev) => [
      ...prev,
      {
        _key: createKey(),
        selecionado: true,
        nome: "",
        preco: 0,
        disponivel: true,
      },
    ]);
  }

  async function handleConfirmarImportacao() {
    setErro(null);

    if (linhasSelecionadas.length === 0) {
      setErro("Selecione pelo menos um peixe para importar.");
      return;
    }

    for (const item of linhasSelecionadas) {
      if (item.nome.trim().length < 2) {
        setErro("Todos os itens selecionados precisam ter um nome válido.");
        return;
      }
      if (!Number.isFinite(item.preco) || item.preco <= 0) {
        setErro(
          `Informe um valor maior que zero para "${item.nome || "item sem nome"}".`
        );
        return;
      }
    }

    setSalvando(true);
    try {
      const response = await fetch("/api/peixes/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          atualizarExistentes,
          itens: linhasSelecionadas.map((item) => ({
            nome: item.nome.trim(),
            preco: item.preco,
            disponivel: item.disponivel,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Erro ao importar peixes no catálogo.");
        setSalvando(false);
        return;
      }

      onImported({
        criados: data.criados ?? 0,
        atualizados: data.atualizados ?? 0,
        peixes: data.peixes ?? [],
      });
      onClose();
    } catch {
      setErro("Erro de conexão ao salvar importação.");
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !analisando && !salvando && onClose()}
      title="Importar Peixes por Excel ou Imagem"
      subtitle="Envie sua planilha (.xlsx, .xls, .csv) ou imagem de tabela (.png, .jpg) para importar nomes e valores automaticamente."
      maxWidthClass="max-w-3xl"
    >
      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {!arquivoNome && !analisando && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void processarArquivo(file);
            }}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragOver
                ? "border-aqua-500 bg-aqua-50/70"
                : "border-slate-300 bg-slate-50/60 hover:border-aqua-400 hover:bg-aqua-50/30"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_FILES}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void processarArquivo(file);
              }}
            />

            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-aqua-100 text-aqua-700">
              <Upload className="h-7 w-7" />
            </div>

            <p className="text-base font-semibold text-slate-900">
              Arraste o arquivo aqui ou clique para selecionar
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Suporta planilhas Excel (<strong>.xlsx, .xls, .csv</strong>) e
              imagens de tabelas (<strong>.png, .jpg, .webp</strong>) até 10 MB.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Planilha Excel / CSV
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
                <ImageIcon className="h-3.5 w-3.5 text-aqua-600" />
                Foto ou Print de Tabela (OCR)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <div>
              <strong className="text-slate-800">Compatível direto com sua tabela:</strong>{" "}
              lê automaticamente colunas <em>NOME VULGAR</em> / <em>Nome</em> e{" "}
              <em>R$</em> / <em>Valor</em>, ignorando linhas sem preço.
            </div>
            <a
              href="/api/peixes/importar/modelo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-aqua-200 bg-aqua-50 px-3 py-1.5 font-semibold text-aqua-800 transition hover:bg-aqua-100"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar modelo Excel
            </a>
          </div>
        </div>
      )}

      {analisando && (
        <div className="rounded-2xl border border-aqua-100 bg-aqua-50/40 p-8 text-center">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Prévia da imagem"
              className="mx-auto mb-4 max-h-40 rounded-xl border border-slate-200 object-contain shadow-sm"
            />
          )}
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-aqua-600" />
          <p className="text-sm font-semibold text-slate-800">
            {statusAnalise || "Processando arquivo..."}
          </p>
          <p className="mt-1 text-xs text-slate-500">{arquivoNome}</p>

          {progressoOcr !== null && (
            <div className="mx-auto mt-4 max-w-xs">
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-aqua-600 transition-all duration-300"
                  style={{ width: `${progressoOcr}%` }}
                />
              </div>
              <span className="mt-1 block text-[11px] font-medium text-aqua-700">
                {progressoOcr}% concluído
              </span>
            </div>
          )}
        </div>
      )}

      {!analisando && arquivoNome && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex items-center gap-3">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Arquivo enviado"
                  className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {arquivoNome}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    {linhas.length}{" "}
                    {linhas.length === 1
                      ? "peixe identificado"
                      : "peixes identificados"}
                  </span>
                  {origemLeitura === "vision_ai" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-aqua-100 px-2 py-0.5 text-[10px] font-semibold text-aqua-800">
                      <Sparkles className="h-3 w-3" />
                      Leitura por IA Vision
                    </span>
                  )}
                  {origemLeitura === "client_ocr" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      OCR Automático
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={limparArquivo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Trocar arquivo
            </button>
          </div>

          {avisos.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {avisos.map((aviso, idx) => (
                <p key={idx}>{aviso}</p>
              ))}
            </div>
          )}

          {/* Tabela editável: Nome e Valor (R$) */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="max-h-72 overflow-x-auto overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todos"
                        checked={
                          linhas.length > 0 &&
                          linhasSelecionadas.length === linhas.length
                        }
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setLinhas((prev) =>
                            prev.map((l) => ({ ...l, selecionado: checked }))
                          );
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
                      />
                    </th>
                    <th className="px-3 py-2.5">Nome</th>
                    <th className="px-3 py-2.5">Valor (R$)</th>
                    <th className="px-3 py-2.5">Ação</th>
                    <th className="px-2 py-2.5 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linhas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Nenhuma linha detectada. Você pode trocar o arquivo ou
                        adicionar linhas manualmente abaixo.
                      </td>
                    </tr>
                  ) : (
                    linhas.map((linha) => {
                      const existente = mapaExistentes.get(
                        normalizarTexto(linha.nome)
                      );
                      const vaiAtualizar = Boolean(
                        existente && atualizarExistentes
                      );

                      return (
                        <tr
                          key={linha._key}
                          className={
                            linha.selecionado
                              ? "bg-white"
                              : "bg-slate-50/70 opacity-60"
                          }
                        >
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={linha.selecionado}
                              onChange={(e) =>
                                atualizarLinha(linha._key, {
                                  selecionado: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
                            />
                          </td>

                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={linha.nome}
                              onChange={(e) =>
                                atualizarLinha(linha._key, {
                                  nome: e.target.value,
                                })
                              }
                              placeholder="Nome do peixe"
                              className="w-full min-w-[220px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:border-aqua-500"
                            />
                          </td>

                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={linha.preco || ""}
                              onChange={(e) =>
                                atualizarLinha(linha._key, {
                                  preco: Number(e.target.value),
                                })
                              }
                              className="w-28 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-aqua-500"
                            />
                            {vaiAtualizar &&
                              existente &&
                              existente.preco !== linha.preco && (
                                <span className="mt-0.5 block text-[10px] text-slate-400">
                                  Atual: {formatCurrency(existente.preco)}
                                </span>
                              )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2">
                            {vaiAtualizar ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                                Atualizar
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                Novo
                              </span>
                            )}
                          </td>

                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removerLinha(linha._key)}
                              title="Remover linha"
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2">
              <button
                type="button"
                onClick={adicionarLinhaManual}
                className="inline-flex items-center gap-1 text-xs font-semibold text-aqua-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar linha manual
              </button>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={atualizarExistentes}
                  onChange={(e) => setAtualizarExistentes(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
                />
                Atualizar peixes já cadastrados com o mesmo nome
              </label>
            </div>
          </div>

          {textoOcrBruto && (
            <details className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-700">
                Ver texto bruto lido da imagem (OCR)
              </summary>
              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-2.5 text-[11px] text-slate-600">
                {textoOcrBruto}
              </pre>
            </details>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={salvando}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={salvando || linhasSelecionadas.length === 0}
              onClick={() => void handleConfirmarImportacao()}
              className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-aqua-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
              Importar {linhasSelecionadas.length}{" "}
              {linhasSelecionadas.length === 1 ? "peixe" : "peixes"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
