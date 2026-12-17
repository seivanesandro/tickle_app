import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_VIP_DAILY_LIMIT, GLOBAL_DAILY_FREE_LIMIT, VIP_MONTHLY_PRICE_EUR } from "@/entities/user/model/vip";
import { DeleteAccountButton } from "@/features/account/DeleteAccountButton";
import { createClient } from "@/shared/api/supabaseServer";

// Página pública (sem login): Política de Privacidade, Termos e Eliminação de Conta (exigências da Google Play).
// O proxy.ts só protege /chat, por isso /privacy fica acessível a qualquer pessoa.

// Depende da sessão (mostra o botão de apagar só a quem tem login), por isso não pode ser estática.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Policy & Terms - Tickle AI",
  description: "How Tickle AI handles your data, the terms of use and how to delete your account.",
};

const SUPPORT_EMAIL = "admin.tickle@sapo.pt";
const LAST_UPDATED = "17 December 2026";
const PRICE = VIP_MONTHLY_PRICE_EUR.toLocaleString("en-IE", { style: "currency", currency: "EUR" });

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-3 scroll-mt-6">
      <h2 className="text-xl font-bold text-foreground">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default async function PrivacyPage() {
  // Sessão opcional: a página é pública, mas quem tem login vê o botão "Delete my account"
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let isAdmin = false;
  if (user) {
    const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).maybeSingle();
    isAdmin = profile?.role === "admin";
  }

  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground">
      <main className="mx-auto max-w-3xl space-y-10 px-4 py-10 md:px-8">
        <div className="flex items-center justify-between gap-4">
          <Button asChild size="sm">
            <Link href="/chat">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Tickle AI
            </Link>
          </Button>
          <span className="text-xs text-muted-foreground">Last updated: {LAST_UPDATED}</span>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">Privacy Policy & Terms of Use</h1>
          <p className="text-sm text-muted-foreground">
            Tickle AI is an AI chat app for adults (18+). This page explains what data we collect, how we use
            it, the rules for using the app and how to delete your account.
          </p>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-sm">
            <a href="#privacy" className="text-primary hover:underline">Privacy Policy</a>
            <a href="#terms" className="text-primary hover:underline">Terms of Use</a>
            <a href="#delete-account" className="text-primary hover:underline">Delete your account</a>
            <a href="#contact" className="text-primary hover:underline">Contact</a>
          </nav>
        </header>

        <Section id="privacy" title="1. Privacy Policy">
          <p className="font-semibold text-foreground">Data we collect</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Account data:</strong> your email address and password (the password is stored encrypted by our authentication provider; we never see it).</li>
            <li><strong>Chats:</strong> the messages you send, the AI replies and the chat titles and modes.</li>
            <li><strong>Images:</strong> photos you upload and images generated for you, stored in private storage that only your account can access.</li>
            <li><strong>Usage data:</strong> message counters used for daily limits, your plan (Free or VIP) and its end date.</li>
            <li><strong>Reports:</strong> when you report an AI reply, we keep a copy of that reply so it can be reviewed.</li>
            <li><strong>VIP requests:</strong> when you request VIP, we keep the request and the optional message you write.</li>
          </ul>

          <p className="font-semibold text-foreground">How we use it</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>To run the chat: your messages are sent to AI model providers to generate replies.</li>
            <li>To apply daily limits and VIP access.</li>
            <li>To review reported content and keep the app safe.</li>
          </ul>
          <p>We do not sell your data and we do not use it for advertising.</p>

          <p className="font-semibold text-foreground">Services that process your data</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Supabase</strong>: database, login and private image storage.</li>
            <li><strong>Vercel</strong>: hosting of the app.</li>
            <li><strong>OpenRouter</strong> and the AI models it gives access to: generate the AI replies from your messages.</li>
            <li><strong>Pollinations</strong>: generates images from a text description when you ask for an image.</li>
            <li><strong>Stripe</strong> (when VIP payments are available): processes payments. We never see or store your card details.</li>
          </ul>

          <p className="font-semibold text-foreground">Cookies and local storage</p>
          <p>
            We only use the cookies needed to keep you logged in, and your browser&apos;s local storage to log you
            out automatically after 30 minutes of inactivity. We don&apos;t use tracking or advertising cookies.
          </p>

          <p className="font-semibold text-foreground">How long we keep your data</p>
          <p>
            We keep your data while your account exists. When you delete your account, your account, chats,
            messages and images are deleted immediately and permanently.
          </p>

          <p className="font-semibold text-foreground">Your rights</p>
          <p>
            Under the GDPR you can ask to access, correct or delete your data, or object to its use, by emailing{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary hover:underline">{SUPPORT_EMAIL}</a>. You
            can also complain to your data protection authority (in Portugal, the CNPD).
          </p>
        </Section>

        <Section id="terms" title="2. Terms of Use">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Adults only:</strong> you must be at least 18 years old to use Tickle AI.</li>
            <li>
              <strong>AI content:</strong> replies are generated by AI and may be wrong, inappropriate or
              offensive. Don&apos;t rely on them for medical, legal or financial advice. You can report any reply
              with the 🚩 flag.
            </li>
            <li>
              <strong>Saucy Mode:</strong> contains adult content and is only available to VIP subscribers. It is
              fictional roleplay between the AI and an adult user.
            </li>
            <li>
              <strong>Not allowed:</strong> illegal content, any sexual content involving minors, content about
              real people without their consent, harassment, or trying to break or abuse the service. Accounts
              that break these rules may be suspended or deleted.
            </li>
            <li>
              <strong>Plans:</strong> the Free plan has {GLOBAL_DAILY_FREE_LIMIT} free messages per day shared by
              all free users. Tickle VIP costs {PRICE}/month (VAT included) and gives access to Saucy Mode and up
              to {DEFAULT_VIP_DAILY_LIMIT} messages per day. You can cancel at any time; access continues until
              the end of the paid month.
            </li>
          </ul>
        </Section>

        <Section id="delete-account" title="3. Delete your account and data">
          <p className="font-semibold text-foreground">In the app (immediate)</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Log in to Tickle AI.</li>
            <li>
              In the side menu, tap <strong>Privacy, Terms &amp; Delete account</strong> (at the bottom) to open
              this page.
            </li>
            <li>Tap the red <strong>Delete my account</strong> button below, type <strong>DELETE</strong> and confirm.</li>
          </ol>
          <p>
            Your account, all your chats, messages, images and reports are deleted immediately and permanently.
          </p>

          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
            {!user ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span>Log in to delete your account from here.</span>
                <Button asChild size="sm">
                  <Link href="/login">Log in</Link>
                </Button>
              </div>
            ) : isAdmin ? (
              <span>The administrator account can&apos;t be deleted from the app.</span>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span>
                  Logged in as <strong className="text-foreground">{user.email}</strong>
                </span>
                <DeleteAccountButton />
              </div>
            )}
          </div>

          <p className="font-semibold text-foreground">By email (if you can&apos;t log in)</p>
          <p>
            Send an email to{" "}
            <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20Tickle%20AI%20account`} className="text-primary hover:underline">
              {SUPPORT_EMAIL}
            </a>{" "}
            from the email address of your account, with the subject &quot;Delete my Tickle AI account&quot;. We
            delete the account and all its data within 30 days and confirm by email.
          </p>
        </Section>

        <Section id="contact" title="4. Contact">
          <p>
            For any question about privacy, your data or these terms:{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary hover:underline">{SUPPORT_EMAIL}</a>
          </p>
        </Section>
      </main>
    </div>
  );
}
