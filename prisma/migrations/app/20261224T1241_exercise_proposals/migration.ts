#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/16e4a6a90c350c1a6e9345a98299f56a673a74176d6ab8108d5170cb6555efce/contract';
import endContract from '../../snapshots/16e4a6a90c350c1a6e9345a98299f56a673a74176d6ab8108d5170cb6555efce/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/a6b5ed2b66ac866bec365d1802d7bbbca7e4ae62f50efc7d61d566db5bafd5a4/contract';
import startContract from '../../snapshots/a6b5ed2b66ac866bec365d1802d7bbbca7e4ae62f50efc7d61d566db5bafd5a4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'session_feedbacks',
        column: col('exerciseProposals', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
