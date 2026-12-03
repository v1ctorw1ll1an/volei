import { runScheduledJobs } from "@/lib/scheduler";

// Chamado pelo agendador da Vercel (vercel.json → schedules) a cada 15 minutos.
// A rota é pública, então só roda com o CRON_SECRET que a Vercel envia no cabeçalho.

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runScheduledJobs();
  return Response.json(result);
}

export const GET = handle;
export const POST = handle;
