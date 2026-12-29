import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { user } = await getSessionUser();
  if (user) {
    redirect("/");
  }

  const params = await searchParams;
  const initialError =
    params.erro === "desativado"
      ? "Sua permissão de acesso foi revogada ou sua conta está inativa. Contate o administrador."
      : undefined;

  return <LoginForm initialError={initialError} />;
}
