/** "Nome Cognome" of a candidate or a person, as every page shows it */
export const fullName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`.trim();
