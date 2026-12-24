# Migrazioni del database

Lo schema è `prisma/contract.prisma` e cambia solo con migrazioni versionate, salvate in `app/` e committate insieme al codice che le richiede. `prisma db update` non si usa mai.

- `app/<data>_baseline` crea lo schema completo da un database vuoto.
- `app/refs/db.json` indica il contratto da cui parte la prossima migrazione; `snapshots/` conserva i contratti a cui le migrazioni arrivano. Si committano, non si modificano a mano.
- Ogni database porta la firma del contratto a cui è fermo: una migrazione si applica solo se parte da quel contratto.

## Database nuovo

```bash
pnpm db:migrate
pnpm db:seed   # facoltativo: dati di esempio
```

## Nuova modifica dello schema

1. Modifica `prisma/contract.prisma`.
2. `pnpm db:plan <nome>` rigenera il contratto e scrive la migrazione. Se chiede un dato che non può dedurre, completa `migration.ts` e rigenera i file con `node prisma/migrations/app/<cartella>/migration.ts`.
3. In sviluppo (`DATABASE_URL` sul ramo Neon `development`): `pnpm db:migrate`.
4. Committa la cartella della migrazione, `refs/` e `snapshots/` con il codice che la richiede.
5. Al rilascio: `pnpm db:migrate --db "<url del database di produzione>"`. Con `--db` il riferimento `db` del repository resta fermo.

Una rinomina si dichiara al piano (`--rename`), altrimenti diventa una cancellazione e una creazione. Un backfill sta nella stessa migrazione (`--backfill Modello.campo`), prima della rimozione delle colonne che legge.

## Verifica

```bash
pnpm db:verify                    # il database corrisponde al contratto
pnpm db:migrate --dry-run         # che cosa verrebbe applicato
pnpm exec prisma migration check  # le migrazioni su disco sono integre
```
