/**
 * How many producers Adminium lets an outbox have: 64 up to 0.4.8. Set this to the limit of the release the app asks for,
 * and the mails that only wait for room go in with their kinds, templates, columns and producers.
 */
export const OUTBOX_ROOM: number = 64;
export const MORE_ROOM = OUTBOX_ROOM > 64;
