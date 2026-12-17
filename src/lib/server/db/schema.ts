import {
	pgTable,
	text,
	integer,
	timestamp,
	pgEnum,
	primaryKey,
	uniqueIndex,
	index,
	check,
	bigint,
	smallint,
	date,
	time,
	unique,
	foreignKey
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { user } from './auth.schema';

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp('created_at').defaultNow().notNull();

export const roleEnum = pgEnum('member_role', ['owner', 'coach', 'student']);
export const skillStatusEnum = pgEnum('skill_status', ['not_started', 'working', 'mastered']);
export const groupKindEnum = pgEnum('group_kind', ['team', 'class']);
/** How a login is linked to an athlete: a parent/guardian, or the athlete themselves (13+). */
export const athleteLoginRelationEnum = pgEnum('athlete_login_relation', ['guardian', 'self']);

/** Kinds of entry on a skill's history timeline. Add 'video' here in phase 2. */
export const skillEventTypeEnum = pgEnum('skill_event_type', ['status_change', 'note']);

export type Role = (typeof roleEnum.enumValues)[number];
export type SkillEventType = (typeof skillEventTypeEnum.enumValues)[number];
export type SkillStatus = (typeof skillStatusEnum.enumValues)[number];
export type GroupKind = (typeof groupKindEnum.enumValues)[number];
export type AthleteLoginRelation = (typeof athleteLoginRelationEnum.enumValues)[number];

export const gym = pgTable('gym', {
	id: id(),
	name: text('name').notNull(),
	/**
	 * IANA time zone (e.g. America/Los_Angeles) that decides "today" for the gym's classes and teams.
	 * Null for gyms made before it existed: they fall back to each viewer's device time until set.
	 */
	timeZone: text('time_zone'),
	createdAt: createdAt()
});

export const member = pgTable(
	'member',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: roleEnum('role').notNull(),
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('member_gym_user_idx').on(t.gymId, t.userId),
		index('member_user_idx').on(t.userId)
	]
);

/** A program is one ladder of levels (e.g. Rec gymnastics, Tumbling, USAG Levels, Xcel). */
export const program = pgTable(
	'program',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sortOrder: integer('sort_order').notNull().default(0)
	},
	(t) => [index('program_gym_idx').on(t.gymId)]
);

/** One rung of a program's ladder. sortOrder is within the program; "next level" = next in it. */
export const level = pgTable(
	'level',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		programId: text('program_id')
			.notNull()
			.references(() => program.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sortOrder: integer('sort_order').notNull().default(0)
	},
	(t) => [
		index('level_gym_idx').on(t.gymId),
		index('level_program_idx').on(t.programId),
		// Target of athlete_level's composite FK: a child's level must be in that program.
		unique('level_id_program_unique').on(t.id, t.programId)
	]
);

export const apparatus = pgTable(
	'apparatus',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sortOrder: integer('sort_order').notNull().default(0)
	},
	(t) => [index('apparatus_gym_idx').on(t.gymId)]
);

export const skill = pgTable(
	'skill',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		levelId: text('level_id')
			.notNull()
			.references(() => level.id, { onDelete: 'cascade' }),
		apparatusId: text('apparatus_id')
			.notNull()
			.references(() => apparatus.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		sortOrder: integer('sort_order').notNull().default(0)
	},
	(t) => [index('skill_gym_idx').on(t.gymId), index('skill_level_idx').on(t.levelId)]
);

export const athlete = pgTable(
	'athlete',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		birthYear: integer('birth_year'),
		notes: text('notes'),
		createdAt: createdAt()
	},
	(t) => [index('athlete_gym_idx').on(t.gymId)]
);

/**
 * A login that can see an athlete's progress (read-only family view). An athlete can have several
 * (two parents, the athlete's own at 13+); a login can cover several athletes (siblings).
 * Only src/lib/server/family.ts reads or writes this table.
 */
export const athleteLogin = pgTable(
	'athlete_login',
	{
		athleteId: text('athlete_id')
			.notNull()
			.references(() => athlete.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		relation: athleteLoginRelationEnum('relation').notNull(),
		createdAt: createdAt(),
		/**
		 * When the login confirmed the link: a guardian ticked "I'm the parent or legal guardian and
		 * 18 or older"; an athlete answered the date-of-birth question 13+ (the date isn't stored).
		 * Null only for links migrated from athlete.user_id, made before confirmations existed.
		 */
		confirmedAt: timestamp('confirmed_at'),
		/** Staff member who created the invite. */
		invitedBy: text('invited_by').references(() => user.id, { onDelete: 'set null' }),
		/** Self links only: the staff member who confirmed "13 or older" (borderline or no birth year). */
		ageConfirmedBy: text('age_confirmed_by').references(() => user.id, { onDelete: 'set null' }),
		ageConfirmedAt: timestamp('age_confirmed_at')
	},
	(t) => [
		primaryKey({ columns: [t.athleteId, t.userId] }),
		index('athlete_login_user_idx').on(t.userId)
	]
);

/** A child's current level in one program (at most one per program). */
export const athleteLevel = pgTable(
	'athlete_level',
	{
		athleteId: text('athlete_id')
			.notNull()
			.references(() => athlete.id, { onDelete: 'cascade' }),
		programId: text('program_id')
			.notNull()
			.references(() => program.id, { onDelete: 'cascade' }),
		levelId: text('level_id').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.athleteId, t.programId] }),
		index('athlete_level_level_idx').on(t.levelId),
		foreignKey({
			name: 'athlete_level_level_program_fk',
			columns: [t.levelId, t.programId],
			foreignColumns: [level.id, level.programId]
		}).onDelete('cascade')
	]
);

/**
 * A team or a class: kids training together with coaches (and, for classes, meeting times).
 * A class has a level (its default skill grid); for teams it's optional.
 * Archived groups are hidden from lists; their members got a leftOn date when archived, and those
 * rows are marked (`groupMember.archivedAt`) so restoring brings the same athletes back.
 */
export const group = pgTable(
	'gym_group',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		kind: groupKindEnum('kind').notNull(),
		name: text('name').notNull(),
		description: text('description'),
		levelId: text('level_id').references(() => level.id, { onDelete: 'set null' }),
		minAge: smallint('min_age'),
		maxAge: smallint('max_age'),
		archivedAt: timestamp('archived_at'),
		createdAt: createdAt()
	},
	(t) => [index('gym_group_gym_kind_idx').on(t.gymId, t.kind)]
);

/** Weekly meeting slot. weekday is ISO: 1 = Monday … 7 = Sunday. */
export const groupMeeting = pgTable(
	'group_meeting',
	{
		id: id(),
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		weekday: smallint('weekday').notNull(),
		startTime: time('start_time').notNull(),
		durationMinutes: integer('duration_minutes').notNull()
	},
	(t) => [
		index('group_meeting_group_idx').on(t.groupId),
		check('group_meeting_weekday_check', sql`${t.weekday} between 1 and 7`),
		check('group_meeting_duration_check', sql`${t.durationMinutes} > 0`)
	]
);

/** Roster history: rows are never deleted. Current members have leftOn = null. */
export const groupMember = pgTable(
	'group_member',
	{
		id: id(),
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		athleteId: text('athlete_id')
			.notNull()
			.references(() => athlete.id, { onDelete: 'cascade' }),
		// Writes set joinedOn/leftOn to the gym's own day (`gymToday` in athletes.ts); this default is
		// only a fallback for inserts that don't (the demo seed sets its own dates).
		joinedOn: date('joined_on')
			.notNull()
			.default(sql`current_date`),
		leftOn: date('left_on'),
		// Set when archiving the group ended this membership: the group's `archivedAt` at that moment.
		// Restoring re-adds the rows whose value equals the group's current `archivedAt`, so kids removed
		// by hand (even the same day) and earlier archives don't come back. Null for every other leave.
		archivedAt: timestamp('archived_at')
	},
	(t) => [
		uniqueIndex('group_member_current_idx')
			.on(t.groupId, t.athleteId)
			.where(sql`${t.leftOn} is null`),
		index('group_member_athlete_idx').on(t.athleteId)
	]
);

export const groupCoach = pgTable(
	'group_coach',
	{
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		memberId: text('member_id')
			.notNull()
			.references(() => member.id, { onDelete: 'cascade' })
	},
	(t) => [primaryKey({ columns: [t.groupId, t.memberId] })]
);

export const athleteSkill = pgTable(
	'athlete_skill',
	{
		athleteId: text('athlete_id')
			.notNull()
			.references(() => athlete.id, { onDelete: 'cascade' }),
		skillId: text('skill_id')
			.notNull()
			.references(() => skill.id, { onDelete: 'cascade' }),
		status: skillStatusEnum('status').notNull().default('not_started'),
		masteredAt: timestamp('mastered_at'),
		updatedAt: timestamp('updated_at').defaultNow().notNull(),
		updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' })
	},
	(t) => [primaryKey({ columns: [t.athleteId, t.skillId] })]
);

/**
 * Skill events: one dated entry per change to an athlete's skill (the history timeline).
 * - status_change: from_status/to_status set, body null. Never edited or deleted.
 * - note: body set (+ edited_at once edited), statuses null. Author may edit/delete;
 *   owners may delete.
 * Order entries by (created_at, seq); seq breaks ties between rows written in one instant.
 */
export const skillLog = pgTable(
	'skill_log',
	{
		id: id(),
		seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity().notNull(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		athleteId: text('athlete_id')
			.notNull()
			.references(() => athlete.id, { onDelete: 'cascade' }),
		skillId: text('skill_id')
			.notNull()
			.references(() => skill.id, { onDelete: 'cascade' }),
		type: skillEventTypeEnum('type').notNull().default('status_change'),
		fromStatus: skillStatusEnum('from_status'),
		toStatus: skillStatusEnum('to_status'),
		body: text('body'),
		editedAt: timestamp('edited_at'),
		byUserId: text('by_user_id').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [
		index('skill_log_gym_idx').on(t.gymId, t.createdAt),
		index('skill_log_athlete_time_idx').on(t.athleteId, t.createdAt, t.seq),
		index('skill_log_athlete_skill_time_idx').on(t.athleteId, t.skillId, t.createdAt, t.seq),
		check(
			'skill_log_shape_check',
			sql`(${t.type} = 'status_change' and ${t.fromStatus} is not null and ${t.toStatus} is not null and ${t.body} is null) or (${t.type} = 'note' and ${t.body} is not null and ${t.fromStatus} is null and ${t.toStatus} is null)`
		)
	]
);

export const invite = pgTable(
	'invite',
	{
		id: id(),
		gymId: text('gym_id')
			.notNull()
			.references(() => gym.id, { onDelete: 'cascade' }),
		token: text('token').notNull().unique(),
		role: roleEnum('role').notNull(),
		athleteId: text('athlete_id').references(() => athlete.id, { onDelete: 'cascade' }),
		/** Athlete invites only: who the link is for. */
		relation: athleteLoginRelationEnum('relation'),
		createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
		/** Self invites only: staff confirmed the athlete is 13+ (birth year Y-13 or unknown). */
		ageConfirmedBy: text('age_confirmed_by').references(() => user.id, { onDelete: 'set null' }),
		ageConfirmedAt: timestamp('age_confirmed_at'),
		/**
		 * Self invites only: whoever opened the link said they were under 13. Nothing about them is
		 * stored; the link stops working and staff must send a parent invite instead.
		 */
		refusedAt: timestamp('refused_at'),
		expiresAt: timestamp('expires_at').notNull(),
		usedAt: timestamp('used_at'),
		usedBy: text('used_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [
		index('invite_gym_idx').on(t.gymId),
		index('invite_athlete_idx').on(t.athleteId),
		check(
			'invite_relation_check',
			sql`(${t.athleteId} is null and ${t.relation} is null and ${t.role} <> 'student') or (${t.athleteId} is not null and ${t.relation} is not null and ${t.role} = 'student')`
		),
		check(
			'invite_self_only_check',
			sql`${t.relation} = 'self' or (${t.ageConfirmedAt} is null and ${t.refusedAt} is null)`
		)
	]
);

// ---------- relations ----------

export const gymRelations = relations(gym, ({ many }) => ({
	members: many(member),
	programs: many(program),
	levels: many(level),
	apparatus: many(apparatus),
	skills: many(skill),
	groups: many(group),
	athletes: many(athlete)
}));

export const programRelations = relations(program, ({ one, many }) => ({
	gym: one(gym, { fields: [program.gymId], references: [gym.id] }),
	levels: many(level)
}));

export const memberRelations = relations(member, ({ one, many }) => ({
	gym: one(gym, { fields: [member.gymId], references: [gym.id] }),
	user: one(user, { fields: [member.userId], references: [user.id] }),
	groups: many(groupCoach)
}));

export const levelRelations = relations(level, ({ one, many }) => ({
	gym: one(gym, { fields: [level.gymId], references: [gym.id] }),
	program: one(program, { fields: [level.programId], references: [program.id] }),
	skills: many(skill)
}));

export const apparatusRelations = relations(apparatus, ({ one, many }) => ({
	gym: one(gym, { fields: [apparatus.gymId], references: [gym.id] }),
	skills: many(skill)
}));

export const skillRelations = relations(skill, ({ one }) => ({
	gym: one(gym, { fields: [skill.gymId], references: [gym.id] }),
	level: one(level, { fields: [skill.levelId], references: [level.id] }),
	apparatus: one(apparatus, { fields: [skill.apparatusId], references: [apparatus.id] })
}));

export const groupRelations = relations(group, ({ one, many }) => ({
	gym: one(gym, { fields: [group.gymId], references: [gym.id] }),
	level: one(level, { fields: [group.levelId], references: [level.id] }),
	coaches: many(groupCoach),
	members: many(groupMember),
	meetings: many(groupMeeting)
}));

export const groupCoachRelations = relations(groupCoach, ({ one }) => ({
	group: one(group, { fields: [groupCoach.groupId], references: [group.id] }),
	member: one(member, { fields: [groupCoach.memberId], references: [member.id] })
}));

export const groupMemberRelations = relations(groupMember, ({ one }) => ({
	group: one(group, { fields: [groupMember.groupId], references: [group.id] }),
	athlete: one(athlete, { fields: [groupMember.athleteId], references: [athlete.id] })
}));

export const groupMeetingRelations = relations(groupMeeting, ({ one }) => ({
	group: one(group, { fields: [groupMeeting.groupId], references: [group.id] })
}));

export const athleteLevelRelations = relations(athleteLevel, ({ one }) => ({
	athlete: one(athlete, { fields: [athleteLevel.athleteId], references: [athlete.id] }),
	program: one(program, { fields: [athleteLevel.programId], references: [program.id] }),
	level: one(level, { fields: [athleteLevel.levelId], references: [level.id] })
}));

export const athleteRelations = relations(athlete, ({ one, many }) => ({
	gym: one(gym, { fields: [athlete.gymId], references: [gym.id] }),
	logins: many(athleteLogin),
	skills: many(athleteSkill),
	levels: many(athleteLevel),
	groups: many(groupMember)
}));

export const athleteLoginRelations = relations(athleteLogin, ({ one }) => ({
	athlete: one(athlete, { fields: [athleteLogin.athleteId], references: [athlete.id] }),
	user: one(user, { fields: [athleteLogin.userId], references: [user.id] })
}));

export const athleteSkillRelations = relations(athleteSkill, ({ one }) => ({
	athlete: one(athlete, { fields: [athleteSkill.athleteId], references: [athlete.id] }),
	skill: one(skill, { fields: [athleteSkill.skillId], references: [skill.id] })
}));

export const skillLogRelations = relations(skillLog, ({ one }) => ({
	athlete: one(athlete, { fields: [skillLog.athleteId], references: [athlete.id] }),
	skill: one(skill, { fields: [skillLog.skillId], references: [skill.id] }),
	by: one(user, { fields: [skillLog.byUserId], references: [user.id] })
}));

export * from './auth.schema';
