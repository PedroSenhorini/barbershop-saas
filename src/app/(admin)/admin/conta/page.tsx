import Link from "next/link";
import { Card, Page, PageHeader } from "@/components/page-ui";
import { deletionScope } from "@/lib/account";
import { requireStaff } from "@/lib/auth";
import { DeleteAccountForm } from "./delete-account-form";

export default async function AccountPage() {
  const { supabase, profile, barbershop } = await requireStaff();
  const { data: owners } = await supabase.from("users").select("id").eq("role", "owner").eq("active", true).throwOnError();
  const otherOwners = (owners ?? []).filter((o) => o.id !== profile.id).length;
  const wholeShop = deletionScope(profile.role, otherOwners) === "barbearia";

  return (
    <Page>
      <PageHeader title="Minha conta" description={profile.full_name} />
      <Card>
        <Link href="/privacidade" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2">
          Política de privacidade
        </Link>
      </Card>
      <Card>
        <div className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-semibold text-destructive">Excluir conta</h2>
            <p className="text-sm text-muted-foreground">
              {wholeShop
                ? "Apaga de vez a barbearia, a agenda, os clientes, o financeiro e o acesso de toda a equipe. Não tem como desfazer."
                : "Apaga o seu acesso. A barbearia, a agenda e o histórico continuam. Não tem como desfazer."}
            </p>
          </div>
          <DeleteAccountForm shopName={wholeShop ? barbershop.name : null} />
        </div>
      </Card>
    </Page>
  );
}
