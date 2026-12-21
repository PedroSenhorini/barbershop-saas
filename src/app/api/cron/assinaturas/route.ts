import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { shouldSuspend } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Suspende sozinho quem passou do vencimento mais a tolerância (Cron da
 * Vercel, uma vez por dia; ver vercel.json): o plano pago pelo `paid_until` e
 * o teste pelo `trial_ends_at`. Plano sem vencimento nunca é suspenso aqui.
 * Registrar um pagamento ou estender o teste no /superadmin reativa a
 * barbearia.
 */

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });

  const admin = createAdminClient();
  const { data: shops, error } = await admin
    .from("barbershops")
    .select("id, plan, active, trial_ends_at, paid_until")
    .eq("active", true)
    .or("paid_until.not.is.null,trial_ends_at.not.is.null");
  if (error) {
    console.error("[assinaturas] falha ao ler o banco:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  const now = Date.now();
  const ids = (shops ?? []).filter((s) => shouldSuspend(s, now)).map((s) => s.id);
  if (ids.length > 0) {
    const { error: updateError } = await admin.from("barbershops").update({ active: false }).in("id", ids);
    if (updateError) {
      console.error("[assinaturas] falha ao suspender:", updateError.message);
      return Response.json({ ok: false }, { status: 500 });
    }
  }
  return Response.json({ ok: true, suspended: ids.length });
}
