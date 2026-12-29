"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { Modal } from "@/components/modals/Modal";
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

  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState("");
  const [disponivel, setDisponivel] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErro(null);
    if (peixe) {
      setNome(peixe.nome);
      setPreco(String(peixe.preco));
      setDisponivel(peixe.disponivel);
    } else {
      setNome("");
      setPreco("");
      setDisponivel(true);
    }
  }, [open, peixe]);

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
          ? "Atualize o nome, valor ou disponibilidade."
          : "Informe o nome e o valor unitário do peixe."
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
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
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
            step="0.01"
            min="0.01"
            required
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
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
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={salvando}
            className="inline-flex items-center gap-2 rounded-xl bg-aqua-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
          >
            {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Salvar alterações" : "Cadastrar peixe"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
