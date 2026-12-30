"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import { Modal } from "@/components/modals/Modal";
import type { UsuarioResumo } from "@/types";
import type { PerfilUsuario } from "@/lib/session";

interface UsuariosModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: number;
}

interface StatusEmailInfo {
  configurado: boolean;
  provedor: "smtp" | "resend" | null;
  destinatarios: string[];
}

interface StatusWhatsAppInfo {
  configurado: boolean;
  provedor: "callmebot" | "meta_cloud" | "webhook" | null;
  telefone: string | null;
}

export function UsuariosModal({
  open,
  onClose,
  currentUserId,
}: UsuariosModalProps) {
  const [usuarios, setUsuarios] = useState<UsuarioResumo[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [atualizandoId, setAtualizandoId] = useState<number | null>(null);

  // Status de e-mail / WhatsApp / testes
  const [emailInfo, setEmailInfo] = useState<StatusEmailInfo | null>(null);
  const [testandoEmail, setTestandoEmail] = useState(false);
  const [whatsInfo, setWhatsInfo] = useState<StatusWhatsAppInfo | null>(null);
  const [testandoWhats, setTestandoWhats] = useState(false);

  // Campos do formulário (criar ou editar)
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [perfil, setPerfil] = useState<PerfilUsuario>("ADMIN");
  const [ativo, setAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregarDados = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [resUsers, resEmail, resWhats] = await Promise.all([
        fetch("/api/usuarios", { cache: "no-store" }),
        fetch("/api/admin/email-teste", { cache: "no-store" }),
        fetch("/api/admin/whatsapp-teste", { cache: "no-store" }),
      ]);

      const dataUsers = await resUsers.json().catch(() => ({}));
      if (!resUsers.ok) {
        setErro(dataUsers.error || "Não foi possível carregar os usuários.");
        return;
      }
      setUsuarios(dataUsers.usuarios ?? []);

      if (resEmail.ok) {
        const dataEmail = await resEmail.json().catch(() => null);
        if (dataEmail) setEmailInfo(dataEmail);
      }

      if (resWhats.ok) {
        const dataWhats = await resWhats.json().catch(() => null);
        if (dataWhats) setWhatsInfo(dataWhats);
      }
    } catch {
      setErro("Erro de conexão ao carregar usuários.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setSucesso(null);
      setErro(null);
      setMostrarForm(false);
      setEditandoId(null);
      void carregarDados();
    }
  }, [open, carregarDados]);

  function abrirNovoUsuario() {
    setErro(null);
    setSucesso(null);
    setEditandoId(null);
    setNome("");
    setEmail("");
    setSenha("");
    setPerfil("ADMIN");
    setAtivo(true);
    setMostrarForm(true);
  }

  function abrirEdicao(usuario: UsuarioResumo) {
    setErro(null);
    setSucesso(null);
    setEditandoId(usuario.id);
    setNome(usuario.nome);
    setEmail(usuario.email);
    setSenha("");
    setPerfil(usuario.perfil);
    setAtivo(usuario.ativo);
    setMostrarForm(true);
  }

  async function handleSalvarUsuario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setSucesso(null);

    if (!editandoId && senha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (editandoId && senha.length > 0 && senha.length < 6) {
      setErro("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setSalvando(true);
    try {
      if (editandoId) {
        const payload: Record<string, unknown> = {
          nome: nome.trim(),
          email: email.trim().toLowerCase(),
          perfil,
          ativo,
        };
        if (senha.length > 0) {
          payload.senha = senha;
        }

        const response = await fetch(`/api/usuarios/${editandoId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setErro(data.error || "Não foi possível atualizar o usuário.");
          setSalvando(false);
          return;
        }

        setUsuarios((prev) =>
          prev.map((u) => (u.id === editandoId ? data.usuario : u))
        );
        setMostrarForm(false);
        setEditandoId(null);
        setSucesso(`Usuário "${data.usuario.nome}" atualizado com sucesso.`);
        void carregarDados();
      } else {
        const response = await fetch("/api/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nome: nome.trim(),
            email: email.trim().toLowerCase(),
            senha,
            perfil,
            ativo,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setErro(data.error || "Não foi possível cadastrar o usuário.");
          setSalvando(false);
          return;
        }

        setUsuarios((prev) => [...prev, data.usuario]);
        setMostrarForm(false);
        setSucesso(
          `Usuário "${data.usuario.nome}" (${data.usuario.email}) cadastrado com sucesso!`
        );
        void carregarDados();
      }
    } catch {
      setErro("Erro de conexão ao salvar usuário.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleToggleAtivo(usuario: UsuarioResumo) {
    setAtualizandoId(usuario.id);
    setErro(null);
    setSucesso(null);

    try {
      const response = await fetch(`/api/usuarios/${usuario.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !usuario.ativo }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível atualizar a permissão.");
        return;
      }

      setUsuarios((prev) =>
        prev.map((u) => (u.id === usuario.id ? data.usuario : u))
      );
      setSucesso(
        data.usuario.ativo
          ? `Acesso ativado para ${data.usuario.nome}.`
          : `Acesso revogado para ${data.usuario.nome}.`
      );
      void carregarDados();
    } catch {
      setErro("Erro de conexão ao alterar permissão.");
    } finally {
      setAtualizandoId(null);
    }
  }

  async function handleTestarEmail() {
    setTestandoEmail(true);
    setErro(null);
    setSucesso(null);
    try {
      const response = await fetch("/api/admin/email-teste", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(data.error || "Não foi possível enviar o e-mail de teste.");
        return;
      }
      setSucesso(data.message || "E-mail de teste enviado com sucesso!");
    } catch {
      setErro("Erro de conexão ao testar envio de e-mail.");
    } finally {
      setTestandoEmail(false);
    }
  }

  async function handleTestarWhatsApp() {
    setTestandoWhats(true);
    setErro(null);
    setSucesso(null);
    try {
      const response = await fetch("/api/admin/whatsapp-teste", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErro(
          data.error || "Não foi possível enviar a mensagem de teste no WhatsApp."
        );
        return;
      }
      setSucesso(
        data.message || "Mensagem de teste enviada para o seu WhatsApp!"
      );
    } catch {
      setErro("Erro de conexão ao testar envio no WhatsApp.");
    } finally {
      setTestandoWhats(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Usuários e Notificações"
      subtitle="Gerencie logins e notificações automáticas por E-mail e WhatsApp."
      maxWidthClass="max-w-2xl"
    >
      {/* Card de status de Notificações por E-mail */}
      {emailInfo && (
        <div
          className={`mb-4 rounded-2xl border p-3.5 ${
            emailInfo.configurado
              ? "border-emerald-200 bg-emerald-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Mail
                  className={`h-4 w-4 ${
                    emailInfo.configurado
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                />
                <span>
                  Notificações de pedidos por e-mail:{" "}
                  {emailInfo.configurado
                    ? `Ativas (${emailInfo.provedor === "smtp" ? "SMTP / Gmail" : "Resend"})`
                    : "Aguardando configuração"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {emailInfo.destinatarios.length > 0 ? (
                  <>
                    Destinatário(s):{" "}
                    <strong className="text-slate-800">
                      {emailInfo.destinatarios.join(", ")}
                    </strong>
                  </>
                ) : (
                  "Cadastre abaixo um Admin com seu e-mail real (ou defina NOTIFY_EMAIL) e configure SMTP_USER + SMTP_PASS (Gmail) ou RESEND_API_KEY."
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={testandoEmail || !emailInfo.configurado}
              onClick={() => void handleTestarEmail()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testandoEmail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Testar e-mail
            </button>
          </div>
        </div>
      )}

      {/* Card de status de Notificações no WhatsApp */}
      {whatsInfo && (
        <div
          className={`mb-4 rounded-2xl border p-3.5 ${
            whatsInfo.configurado
              ? "border-emerald-200 bg-emerald-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <MessageCircle
                  className={`h-4 w-4 ${
                    whatsInfo.configurado
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                />
                <span>
                  Notificações no WhatsApp:{" "}
                  {whatsInfo.configurado
                    ? `Ativas (${
                        whatsInfo.provedor === "callmebot"
                          ? "CallMeBot"
                          : whatsInfo.provedor === "meta_cloud"
                          ? "Meta Cloud"
                          : "Webhook"
                      })`
                    : "Aguardando configuração"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {whatsInfo.configurado ? (
                  <>
                    Número configurado:{" "}
                    <strong className="text-slate-800">
                      {whatsInfo.telefone || "Webhook externo"}
                    </strong>
                  </>
                ) : (
                  "Configure WHATSAPP_PHONE e CALLMEBOT_API_KEY (grátis) nas variáveis de ambiente do .env e da Vercel."
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={testandoWhats || !whatsInfo.configurado}
              onClick={() => void handleTestarWhatsApp()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testandoWhats ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Testar WhatsApp
            </button>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">
          {usuarios.length} {usuarios.length === 1 ? "usuário" : "usuários"}{" "}
          cadastrados
        </span>
        {!mostrarForm ? (
          <button
            type="button"
            onClick={abrirNovoUsuario}
            className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-aqua-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Novo Usuário
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMostrarForm(false);
              setEditandoId(null);
              setErro(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
        )}
      </div>

      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {sucesso && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{sucesso}</span>
        </div>
      )}

      {mostrarForm && (
        <form
          onSubmit={handleSalvarUsuario}
          className="mb-5 space-y-3 rounded-2xl border border-aqua-200 bg-aqua-50/40 p-4"
        >
          <h3 className="text-sm font-semibold text-slate-800">
            {editandoId ? "Editar usuário" : "Cadastrar novo usuário"}
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Caio Patrício"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                E-mail real *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {editandoId
                  ? "Nova senha (deixe vazio para manter)"
                  : "Senha inicial *"}
              </label>
              <input
                type="password"
                required={!editandoId}
                minLength={editandoId ? undefined : 6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={
                  editandoId ? "Opcional (mín. 6 caracteres)" : "Mínimo 6 caracteres"
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Perfil
              </label>
              <select
                value={perfil}
                disabled={editandoId === currentUserId}
                onChange={(e) => setPerfil(e.target.value as PerfilUsuario)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-aqua-500 focus:ring-2 focus:ring-aqua-500/20 disabled:opacity-60"
              >
                <option value="ADMIN">Admin (recebe avisos de pedidos)</option>
                <option value="CLIENTE">Cliente</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={ativo}
                disabled={editandoId === currentUserId}
                onChange={(e) => setAtivo(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-aqua-600 focus:ring-aqua-500"
              />
              Permissão de login ativa
            </label>

            <button
              type="submit"
              disabled={salvando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-aqua-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-aqua-700 disabled:opacity-60"
            >
              {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editandoId ? "Salvar alterações" : "Salvar usuário"}
            </button>
          </div>
        </form>
      )}

      {carregando && usuarios.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-aqua-600" />
          Carregando usuários...
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {usuarios.map((usuario) => {
            const isSelf = usuario.id === currentUserId;
            return (
              <div
                key={usuario.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {usuario.nome}
                    </span>
                    {isSelf && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                        Você
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        usuario.perfil === "ADMIN"
                          ? "bg-aqua-100 text-aqua-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {usuario.perfil === "ADMIN" && (
                        <Shield className="h-3 w-3" />
                      )}
                      {usuario.perfil === "ADMIN" ? "Admin" : "Cliente"}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        usuario.ativo
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {usuario.ativo ? "Ativo" : "Sem permissão"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {usuario.email}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => abrirEdicao(usuario)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-aqua-600" />
                    Editar
                  </button>

                  <button
                    type="button"
                    disabled={isSelf || atualizandoId === usuario.id}
                    onClick={() => void handleToggleAtivo(usuario)}
                    title={
                      isSelf
                        ? "Não é possível revogar a própria permissão"
                        : usuario.ativo
                        ? "Revogar permissão de login"
                        : "Ativar permissão de login"
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      usuario.ativo
                        ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {atualizandoId === usuario.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : usuario.ativo ? (
                      <UserX className="h-3.5 w-3.5" />
                    ) : (
                      <UserCheck className="h-3.5 w-3.5" />
                    )}
                    {usuario.ativo ? "Revogar" : "Ativar"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
