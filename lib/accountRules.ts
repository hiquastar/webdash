// @map The rules for staff accounts (Konton on Inställningar), apart so they can be tested without a database
// (tests/accounts.test.mjs): Better Auth's admin plugin settings (lib/auth.ts) and the app's own limits on a
// change (app/dashboard/installningar/actions.ts).

// Only "admin" may list, add, change the role of and spärra accounts; "staff" has none of these rights.
export const ADMIN_OPTIONS = {
  defaultRole: "staff",
  adminRoles: ["admin"],
  bannedUserMessage: "Kontot är spärrat. Prata med en admin.",
};

// Why an admin may not make this change, or null when it is fine.
// otherAdmins: admins who can still log in, apart from the account being changed.
// targetRole, targetBlocked: the account being changed, as it is saved now.
// remove: Ta bort konto. Only a staff account that is spärrad first (two steps, so not by mistake), never yourself
// and never an admin; their lines in the Ändringslogg keep the e-mail, so the history stays readable.
export function accountChangeProblem(c: {
  meId: string;
  targetId: string;
  otherAdmins: number;
  role?: string;
  block?: boolean;
  remove?: boolean;
  targetRole?: string;
  targetBlocked?: boolean;
}) {
  const other = c.targetId !== c.meId;
  if (c.remove) {
    if (!other) return "Du kan inte ta bort dig själv.";
    if (c.targetRole === "admin") return "En admin kan inte tas bort.";
    return c.targetBlocked ? null : "Spärra kontot först, ta bort det sedan.";
  }
  if (c.block) {
    if (!other) return "Du kan inte spärra dig själv.";
    // Spärra would lock another admin out, which is more than taking the role: never. A lost phone of an admin:
    // that admin sets a new password (Glömt lösenord), which logs out every device.
    return c.targetRole === "admin" ? "Du kan inte spärra en annan admin." : null;
  }
  if (c.role === undefined) return null; // Häv spärr: always fine
  if (c.role !== "admin" && c.role !== "staff") return "Ogiltig roll.";
  // An admin can step down themselves, but never take the role from another admin.
  if (c.role === "staff" && other && c.targetRole === "admin") return "Du kan inte göra en annan admin till staff.";
  // The company must never lock itself out: the last admin stays admin.
  if (c.role === "staff" && c.otherAdmins === 0) return "Det måste finnas minst en admin.";
  return null;
}
