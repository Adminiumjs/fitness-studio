/** The studio's people, as Adminium is told of them: one table, and every copy of a name or an address kept elsewhere. */
export const PEOPLE = [
  {
    table: "people",
    kind: "people",
    email: "email",
    name: "name",
    firstName: "firstWordOfName",
    language: "language",
    copies: [
      { table: "rule_signatures", column: "typed_name", holds: "name", via: "person_id" },
      { table: "outbox", column: "to_address", holds: "email", via: "person_id" },
    ],
  },
];
