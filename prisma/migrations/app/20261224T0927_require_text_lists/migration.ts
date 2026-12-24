#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1f8d1e3c30f199dcbb934bd837e908665a8e1c327ff5e1f14e7ffc75ea648c72/contract';
import startContract from '../../snapshots/1f8d1e3c30f199dcbb934bd837e908665a8e1c327ff5e1f14e7ffc75ea648c72/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a6b5ed2b66ac866bec365d1802d7bbbca7e4ae62f50efc7d61d566db5bafd5a4/contract';
import endContract from '../../snapshots/a6b5ed2b66ac866bec365d1802d7bbbca7e4ae62f50efc7d61d566db5bafd5a4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.setNotNull({ schema: 'public', table: 'evaluations', column: 'strengths' }),
      this.setNotNull({ schema: 'public', table: 'evaluations', column: 'weaknesses' }),
      this.setNotNull({ schema: 'public', table: 'positions', column: 'skills' }),
      this.setNotNull({ schema: 'public', table: 'positions', column: 'softSkills' }),
      this.setNotNull({ schema: 'public', table: 'presets', column: 'evaluationCriteria' }),
      this.setNotNull({ schema: 'public', table: 'presets', column: 'focusAreas' }),
      this.setNotNull({ schema: 'public', table: 'presets', column: 'tags' }),
      this.setNotNull({ schema: 'public', table: 'questions', column: 'keywords' }),
      this.setNotNull({ schema: 'public', table: 'questions', column: 'options' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'evaluations',
        constraint: 'evaluations_strengths_elem_not_null_6d81061e',
        expression: sql`array_position("strengths", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'evaluations',
        constraint: 'evaluations_weaknesses_elem_not_null_4a8c5379',
        expression: sql`array_position("weaknesses", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'positions',
        constraint: 'positions_skills_elem_not_null_79c19a4f',
        expression: sql`array_position("skills", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'positions',
        constraint: 'positions_softSkills_elem_not_null_f2a820ad',
        expression: sql`array_position("softSkills", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'presets',
        constraint: 'presets_evaluationCriteria_elem_not_null_3f8854a4',
        expression: sql`array_position("evaluationCriteria", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'presets',
        constraint: 'presets_focusAreas_elem_not_null_222c8e05',
        expression: sql`array_position("focusAreas", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'presets',
        constraint: 'presets_tags_elem_not_null_aecbe9e2',
        expression: sql`array_position("tags", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'questions',
        constraint: 'questions_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'questions',
        constraint: 'questions_options_elem_not_null_cd282aaa',
        expression: sql`array_position("options", NULL) IS NULL`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
