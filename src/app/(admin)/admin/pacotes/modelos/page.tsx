import { ActionForm } from "@/components/action-form";
import { Card, Empty, Page, PageHeader, Section, fieldClass } from "@/components/page-ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireOwnerPage } from "@/lib/auth";
import { formatCurrency } from "@/lib/format";
import type { ServicePackage } from "@/lib/supabase/types";
import { savePackageModel } from "../actions";

type ServiceOption = { id: string; name: string };

function ModelFields({ model, services }: { model?: ServicePackage; services: ServiceOption[] }) {
  const key = model?.id ?? "novo";
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {model && <input type="hidden" name="id" value={model.id} />}
      <div className="space-y-1.5 sm:col-span-3">
        <Label htmlFor={`name-${key}`}>Nome</Label>
        <Input id={`name-${key}`} name="name" required maxLength={60} defaultValue={model?.name} placeholder="4 cortes" className="h-11" />
      </div>
      <div className="space-y-1.5 sm:col-span-3">
        <Label htmlFor={`service-${key}`}>Serviço</Label>
        <select id={`service-${key}`} name="serviceId" required defaultValue={model?.service_id ?? ""} className={fieldClass}>
          <option value="" disabled>
            Escolha o serviço
          </option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`uses-${key}`}>Sessões</Label>
        <Input id={`uses-${key}`} name="uses" type="number" required min={1} max={60} defaultValue={model?.uses ?? ""} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`price-${key}`}>Preço do pacote (R$)</Label>
        <Input id={`price-${key}`} name="price" required inputMode="decimal" defaultValue={model ? String(model.price).replace(".", ",") : ""} className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`validity-${key}`}>Validade em dias (vazio = não vence)</Label>
        <Input id={`validity-${key}`} name="validityDays" type="number" min={1} max={730} defaultValue={model?.validity_days ?? ""} className="h-11" />
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-3">
        <input type="checkbox" name="active" defaultChecked={model?.active ?? true} className="size-4" />À venda
      </label>
    </div>
  );
}

export default async function PackageModelsPage() {
  const { supabase } = await requireOwnerPage();
  const [{ data: models }, { data: services }] = await Promise.all([
    supabase.from("service_packages").select("*").order("active", { ascending: false }).order("name").throwOnError(),
    supabase.from("services").select("id, name, active").order("name").throwOnError(),
  ]);
  const list = (models ?? []) as ServicePackage[];
  const allServices = (services ?? []) as (ServiceOption & { active: boolean })[];
  const options = allServices.filter((s) => s.active);
  const serviceName = new Map(allServices.map((s) => [s.id, s.name]));
  // Ao editar, o serviço atual do modelo continua na lista mesmo se foi ocultado.
  const optionsFor = (m: ServicePackage) =>
    options.some((s) => s.id === m.service_id) ? options : [...options, ...allServices.filter((s) => s.id === m.service_id)];

  return (
    <Page>
      <PageHeader
        title="Modelos de pacote"
        description="Pacotes de sessões que você vende ao cliente, como 4 cortes por um preço fechado. Quem já comprou mantém o que pagou; mudar o modelo vale para as próximas vendas."
        back={{ href: "/admin/pacotes", label: "Pacotes" }}
      />
      <Section title="Modelos">
        {list.length === 0 ? (
          <Empty>Nenhum modelo ainda. Crie o primeiro abaixo.</Empty>
        ) : (
          list.map((m) => (
            <Card key={m.id}>
              <details>
                <summary className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="font-medium">
                    {m.name} {!m.active && <span className="text-xs text-muted-foreground">(fora de venda)</span>}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {m.uses}× {serviceName.get(m.service_id) ?? "serviço"} · {formatCurrency(Number(m.price))}
                  </span>
                </summary>
                <ActionForm action={savePackageModel} successMessage="Modelo salvo!" className="mt-3">
                  <ModelFields model={m} services={optionsFor(m)} />
                </ActionForm>
              </details>
            </Card>
          ))
        )}
      </Section>
      <Section title="Novo modelo">
        <Card>
          {options.length === 0 ? (
            <Empty>Cadastre um serviço antes de criar um pacote.</Empty>
          ) : (
            <ActionForm action={savePackageModel} submitLabel="Criar modelo" successMessage="Modelo criado!" resetOnSuccess>
              <ModelFields services={options} />
            </ActionForm>
          )}
        </Card>
      </Section>
    </Page>
  );
}
