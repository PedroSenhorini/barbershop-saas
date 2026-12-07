import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Conta excluída" };

export default function AccountDeletedPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">Conta excluída</h1>
      <p className="max-w-sm text-muted-foreground">Seus dados de acesso foram apagados. Obrigado por usar o sistema.</p>
      <Link href="/login" className={buttonVariants({ size: "lg" })}>
        Voltar ao início
      </Link>
    </main>
  );
}
