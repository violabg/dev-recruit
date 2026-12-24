/**
 * Not a "use server" module: it is imported by the action files.
 */

import { requireUser } from "../auth-server";
import { refuseInterviewer } from "../services/staff";

/** The signed-in user, when they are not an interviewer */
export async function requireStaff() {
  const user = await requireUser();
  refuseInterviewer(user);
  return user;
}
