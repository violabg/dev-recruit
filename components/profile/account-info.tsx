"use client";

import { UserAvatar } from "@/components/auth/user-avatar";
import { LogoutButton } from "@/components/auth/logout-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { ProfileUser } from "@/lib/data/profile";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import { formatLongDate, formatLongDateTime } from "@/lib/utils/dates";
import { cn } from "cn";

type AccountInfoProps = {
  user: ProfileUser;
  className?: string;
} & React.ComponentPropsWithoutRef<"div">;

export const AccountInfo = ({
  user,
  className,
  ...props
}: AccountInfoProps) => {
  const createdAt = formatLongDate(user.createdAt);
  const lastLogin = user.lastLoginAt
    ? formatLongDateTime(user.lastLoginAt)
    : "Mai registrato";

  const rows = [
    { label: "Email", value: user.email },
    { label: "Ruolo in DevRecruit", value: ACTOR_TYPE_LABEL[user.actor] },
    { label: "Ruolo aziendale", value: user.jobTitle || "—" },
    { label: "Dipartimento", value: user.department || "—" },
    { label: "Account creato", value: createdAt },
    { label: "Ultimo accesso", value: lastLogin },
  ];

  return (
    <div className={cn("w-full", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle>Informazioni Account</CardTitle>
          <CardDescription>
            Dati sincronizzati dal tuo account aziendale Microsoft Entra ID
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <UserAvatar name={user.name || user.email} image={user.image} />
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold text-lg">
                {user.name || user.email}
              </h3>
              <p className="text-muted-foreground text-sm">
                {ACTOR_TYPE_LABEL[user.actor]}
              </p>
            </div>
          </div>

          <Separator />

          <dl className="flex flex-col gap-3">
            {rows.map((row) => (
              <div key={row.label}>
                <dt className="font-medium text-sm">{row.label}</dt>
                <dd className="text-muted-foreground text-sm">{row.value}</dd>
              </div>
            ))}
          </dl>

          <Separator />

          <div className="flex flex-col gap-3">
            <h4 className="font-medium text-sm">Azioni Account</h4>
            <div className="flex flex-col gap-2">
              <LogoutButton variant="outline" className="w-full">
                Logout
              </LogoutButton>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
