// Whether this app session has just deleted its account.
//
// Deleting an account signs the person out, which lands them on the welcome
// screen a new person sees. Without a word there, nothing says the delete
// worked. The flag is kept in memory only: it is for the screen that follows
// the delete, and a restart should show the plain welcome.

let deleted = false;

/** Call once the server has confirmed the delete, before signing out. */
export function markAccountDeleted(): void {
  deleted = true;
}

export function wasAccountDeleted(): boolean {
  return deleted;
}

/** Call when the person moves on from the welcome screen. */
export function clearAccountDeleted(): void {
  deleted = false;
}
