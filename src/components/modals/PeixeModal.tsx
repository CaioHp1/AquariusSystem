"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Camera,
  Image as ImageIcon,
  Link as LinkIcon,
  Loader2,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import { comprimirImagemParaDataUrl } from "@/lib/imageUtils";
import type { PeixeDTO } from "@/types";

interface PeixeModalProps {
  open: boolean;
  onClose: () => void;
  peixe?: PeixeDTO | null;
  onSaved: (peixe: PeixeDTO, isEdit: boolean) => void;
}

export function PeixeModal({
  open,
  onClose,
  peixe,
  onSaved,
}: PeixeModalProps) {
  const isEdit = Boolean(peixe);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState("");
  const [imagemUrl, setImagemUrl] = useState<string | null>(null);
  const [mostrarUrlInput, setMostrarUrlInput] = useState(false);
  const [urlManual, setUrlManual] = useState("");
  const [processandoFoto, setProcessandoFoto] = useState(false);
  const [disponivel, setDisponivel] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErro(null);
    setMostrarUrlInput(false);
    setProcessandoFoto(false);
    if (peixe) {
      setNome(peixe.nome);
      setPreco(String(peixe.preco));
      setImagemUrl(peixe.imagemUrl ?? null);
      setUrlManual(
        peixe.imagemUrl && /^https?:\/\//i.test(peixe.imagemUrl)
          ? peixe.imagemUrl
          : ""
      );
      setDisponivel(peixe.disponivel);
    } else {
      setNome("");
      setPreco("");
      setImagemUrl(null);
      setUrlManual("");
      setDisponivel(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [open, peixe]);

  async function handleSelecionarArquivo(file: File) {
    setErro(null);
    setProcessandoFoto(true);
    try {
      const dataUrl = await comprimirImagemParaDataUrl(file);
      setImagemUrl(dataUrl);
      setUrlManual("");
      setMostrarUrlInput(false);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao processar a foto."
      );
    } finally {
      setProcessandoFoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    const precoNum = Number(preco.replace(",", "."));

    if (nome.trim().length < 2) {
      setErro("Informe o nome do peixe.");
      return;
    }
    if (!Number.isFinite(precoNum) || precoNum <= 0) {
      setErro("Informe um valor maior que zero.");
      return;
    }

    const imagemFinal =
      mostrarUrlInput && urlManual.trim()
        ? urlManual.trim()
        : imagemUrl;

    setSalvando(true);
    try {
      const url = isEdit && peixe ? `/api/peixes/${peixe.id}` : "/api/peixes";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          preco: precoNum,
          imagemUrl: imagemFinal,
          disponivel,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Erro ao salvar peixe.");
        setSalvando(false);
        return;
      }

      onSaved(data.peixe, isEdit);
      onClose();
    } catch {
      setErro("Erro de conexão ao salvar peixe.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Editar Peixe" : "Novo Peixe"}
      subtitle={
        isEdit
          ? "Atualize o nome, valor, foto ou disponibilidade."
          : "Informe o nome, valor e foto opcional do peixe."
      }
      maxWidthClass="max-w-md"
    >
      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Foto do Peixe */}
        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Foto do peixe{" "}
            <span className="font-normal text-slate-400">(opcional)</span>
          </span>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
              {processandoFoto ? (
                <Loader2 className="h-6 w-6 animate-spin text-aqua-600" />
              ) : imagemUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imagemUrl}
                  alt={nome || "Prévia do peixe"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon className="h-7 w-7 text-slate-300" />
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleSelecionarArquivo(file);
                }}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={processandoFoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {imagemUrl ? "Trocar foto" : "Enviar foto"}
                </button>

                <button
                  type="button"
                  onClick={() => setMostrarUrlInput((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
                >
                  <LinkIcon className="h-3.5 w-3.5" />
                  URL
                </button>

                {imagemUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImagemUrl(null);
                      setUrlManual("");
                    }}
                    title="Remover foto"
                    className="inline-flex items-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-700 transition hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <p className="text-[11px] text-slate-400">
                Foto da galeria, câmera ou link da internet (otimizada
                automaticamente).
              </p>
            </div>
          </div>

          {mostrarUrlInput && (
            <div className="mt-2 flex gap-2">
              <input
                type="url"
                value={urlManual}
                onChange={(e) => {
                  setUrlManual(e.target.value);
                  if (/^https?:\/\/.+/i.test(e.target.value.trim())) {
                    setImagemUrl(e.target.value.trim());
                  }
                }}
                placeholder="https://exemplo.com/foto-peixe.jpg"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="peixe-nome"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Nome *
          </label>
          <input
            id="peixe-nome"
            type="text"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: AURATUS AZUL MD"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="peixe-preco"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Valor (R$) *
          </label>
          <input
            id="peixe-preco"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <input
            type="checkbox"
            checked={disponivel}
            onChange={(e) => setDisponivel(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
          />
          <div>
            <span className="block text-sm font-medium text-slate-800">
              Disponível para pedidos
            </span>
            <span className="block text-xs text-slate-500">
              Desmarque se este peixe estiver temporariamente indisponível.
            </span>
          </div>
        </label>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={salvando || processandoFoto}
            className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
          >
            {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Salvar alterações" : "Cadastrar peixe"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
