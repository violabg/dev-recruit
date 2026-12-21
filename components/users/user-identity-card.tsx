import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { UserDetail } from "@/lib/data/users";

export function UserIdentityCard({ user }: { user: UserDetail }) {
  const rows = [
    { label: "Nome", value: user.firstName || user.name || "—" },
    { label: "Cognome", value: user.lastName || "—" },
    { label: "Email", value: user.email },
    { label: "Ruolo aziendale", value: user.jobTitle || "—" },
    { label: "Dipartimento", value: user.department || "—" },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dati</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-3 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5">
              <dt className="font-medium text-foreground">{row.label}</dt>
              <dd className="text-muted-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">
          Dati sincronizzati da Microsoft Entra ID
        </p>
      </CardContent>
    </Card>
  );
}
