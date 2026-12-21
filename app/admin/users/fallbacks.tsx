import {
  BadgeSkeleton,
  ButtonSkeleton,
  FieldSkeleton,
  FilterBarSkeleton,
  PageHeaderSkeleton,
  PaginationSkeleton,
  TableSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { isPocMode } from "@/lib/poc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Mirrors the Users list: header, search, UsersTable and pagination. */
export const UsersListSkeleton = () => (
  <div className="flex flex-col gap-6 w-full">
    <PageHeaderSkeleton
      title="Utenti"
      description="Gestisci chi accede all'applicazione"
      breadcrumbs={["Utenti"]}
      actions={<ButtonSkeleton size="sm" className="w-40" />}
    />
    <div className="flex flex-col gap-3">
      <FilterBarSkeleton />
      <div className="flex flex-wrap gap-2">
        {["w-14", "w-28", "w-28", "w-28"].map((width, i) => (
          <ButtonSkeleton key={i} size="sm" className={width} />
        ))}
      </div>
    </div>
    <TableSkeleton
      className="rounded-lg"
      rows={5}
      columns={[
        { header: "Nome" },
        { header: "Email", cell: "muted" },
        { header: "Attore", cell: "muted" },
        { header: "Stato", cell: "badge" },
        { header: "Creato il", cell: "muted" },
        { header: "Ultimo accesso", cell: "muted" },
        {
          header: "Sessioni attive",
          headClassName: "text-right",
          cell: "muted",
          cellClassName: "text-right",
        },
      ]}
    />
    <PaginationSkeleton />
  </div>
);

/** Mirrors the add-from-Spindox page: header and directory user form card. */
export const CreateUserSkeleton = () => (
  <div className="flex flex-col gap-6 w-full">
    <PageHeaderSkeleton
      title="Aggiungi da Spindox"
      description="Cerca un dipendente aziendale e assegna il suo ruolo nell'app"
      breadcrumbs={["Utenti", "Aggiungi da Spindox"]}
    />
    <Card>
      <CardContent className="flex flex-col gap-4">
        <FieldSkeleton label="Dipendente Spindox" />
        <FieldSkeleton label="Attore" required />
        <div className="flex justify-end">
          <ButtonSkeleton className="w-40" />
        </div>
      </CardContent>
    </Card>
  </div>
);

/** Mirrors the user detail: header and the Dati, Accesso and Sessioni cards. */
export const UserDetailSkeleton = () => (
  <div className="flex flex-col gap-6 w-full">
    <PageHeaderSkeleton
      description
      breadcrumbs={["Utenti", null]}
      info={isPocMode() ? undefined : <TextSkeleton className="w-64" />}
    />
    <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Dati</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid gap-3 text-sm">
            {["Nome", "Cognome", "Email", "Ruolo aziendale", "Dipartimento"].map(
              (label) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <dt className="font-medium text-foreground">{label}</dt>
                  <dd>
                    <TextSkeleton className="w-40" />
                  </dd>
                </div>
              ),
            )}
          </dl>
          <p className="text-xs text-muted-foreground">
            Dati sincronizzati da Microsoft Entra ID
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Accesso</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Stato</span>
            <BadgeSkeleton />
          </div>
          <FieldSkeleton label="Attore" />
          <div className="flex flex-wrap gap-2">
            <ButtonSkeleton className="w-32" />
            <ButtonSkeleton className="w-32" />
          </div>
        </CardContent>
      </Card>
    </div>
    {!isPocMode() && (
      <Card>
        <CardHeader>
          <CardTitle>Sessioni attive</CardTitle>
        </CardHeader>
        <CardContent>
          <TableSkeleton
            rows={2}
            columns={[
              { header: "Creata il", cell: "muted" },
              { header: "Scade il", cell: "muted" },
              { header: "IP", cell: "muted" },
              { header: "Browser" },
              {
                header: <span className="sr-only">Azioni</span>,
                headClassName: "text-right",
                cell: "action",
                cellClassName: "text-right",
              },
            ]}
          />
        </CardContent>
      </Card>
    )}
  </div>
);
