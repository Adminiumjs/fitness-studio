import { withdrawalPeopleCopies } from "@adminiumjs/legal-kit/manifest";

/** The studio's people, as Adminium is told of them: one table, and every copy of a name or an address kept elsewhere. */
export const PEOPLE = [
  {
    table: "people",
    kind: "people",
    email: "email",
    name: "name",
    phone: "phone",
    firstName: "firstWordOfName",
    language: "language",
    copies: [
      { table: "rule_signatures", column: "typed_name", holds: "name", via: "person_id" },
      { table: "outbox", column: "to_address", holds: "email", via: "person_id" },
      { table: "sign_ups", column: "email", holds: "email", via: "person_id" },
      // Found by the address they hold: a withdrawal sent with no sign-in names nobody's account.
      ...withdrawalPeopleCopies("withdrawal_notices"),
    ],
  },
];
