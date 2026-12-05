/** Client-safe helpers for groups (teams and classes), shared by server and pages. */
export type GroupKind = 'team' | 'class';

export const kindPath: Record<GroupKind, string> = { team: 'teams', class: 'classes' };
export const kindLabel: Record<GroupKind, string> = { team: 'Team', class: 'Class' };

/** Link to a group's page, e.g. `/g/<gym>/classes/<id>`. */
export const groupHref = (gymBase: string, g: { id: string; kind: GroupKind }) =>
	`${gymBase}/${kindPath[g.kind]}/${g.id}`;

/** Placeholder for the "paste names" textareas. */
export const namesPlaceholder = 'One athlete per line, e.g.\nEmma Johnson\nLiam Chen';
