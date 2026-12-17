import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_VIP_DAILY_LIMIT, VIP_MONTHLY_PRICE_EUR, hasVipAccess } from "@/entities/user/model/vip";
import { VipRequestForm } from "@/features/vip-request/VipRequestForm";
import { createClient } from "@/shared/api/supabaseServer";
import { createAdminClient } from "@/shared/api/supabaseAdmin";

// Página "Request Tickle VIP": o utilizador pede o VIP e o admin ativa ou recusa no /admin.
// Precisa de login (o VIP é ativado numa conta). Mostra um de 3 estados: já é VIP, pedido à espera, ou formulário.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Request VIP - Tickle AI",
};

const PRICE = VIP_MONTHLY_PRICE_EUR.toLocaleString("en-IE", { style: "currency", currency: "EUR" });

export default async function VipRequestPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const supabaseAdmin = createAdminClient();
  const [{ data: profile }, { data: pending }] = await Promise.all([
    supabaseAdmin.from("users").select("role, is_vip, vip_expires_at").eq("id", user.id).single(),
    supabaseAdmin
      .from("vip_requests")
      .select("id, created_at")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  const alreadyVip = hasVipAccess(profile);

  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground">
      <main className="mx-auto max-w-xl space-y-6 px-4 py-10 md:px-8">
        <Button asChild size="sm">
          <Link href="/chat">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Tickle AI
          </Link>
        </Button>

        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/40 bg-primary/15 text-primary">
              <Crown className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Request Tickle VIP</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Saucy Mode 18+ and up to {DEFAULT_VIP_DAILY_LIMIT} messages per day, for {PRICE}/month. Online payments
            aren&apos;t available yet: send your request and we&apos;ll review it and activate VIP on your account.
          </p>
        </header>

        {alreadyVip ? (
          <StatusBox icon={<CheckCircle2 className="mx-auto h-10 w-10 text-primary" />} title="You already have VIP">
            Enjoy Saucy Mode and your VIP messages.
          </StatusBox>
        ) : pending ? (
          <StatusBox icon={<Clock className="mx-auto h-10 w-10 text-primary" />} title="Request received">
            Your VIP request is waiting for review. When VIP is active, you&apos;ll see it the next time you open
            Tickle AI.
          </StatusBox>
        ) : (
          <>
            <p className="text-sm">
              Requesting VIP for <strong>{user.email}</strong>
            </p>
            <VipRequestForm />
          </>
        )}
      </main>
    </div>
  );
}

function StatusBox({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-6 text-center">
      {icon}
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-muted-foreground">{children}</p>
      <Button asChild>
        <Link href="/chat">Back to Tickle AI</Link>
      </Button>
    </div>
  );
}
