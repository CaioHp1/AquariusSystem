import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.response) return auth.response;

  return NextResponse.json({ usuario: auth.user });
}
