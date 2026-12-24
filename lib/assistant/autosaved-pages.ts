/**
 * The pages of a session whose fields save by themselves: what the assistant
 * writes there is in the draft at once, not in a preview.
 */
export const savesByItself = (pathname: string) =>
  /^\/dashboard\/sessions\/[^/]+\/(feedback|live)$/.test(pathname);
