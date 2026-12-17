import Link from "next/link";
import { AuthForm } from "@/features/auth/AuthForm";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <AuthForm />
      <Link href="/privacy" className="mt-6 text-xs text-muted-foreground hover:text-primary transition-colors">
        Privacy Policy & Terms
      </Link>
    </div>
  );
}

