/**
 * Creates a demo gym with an owner, two coaches, two parent logins (Emma's and Liam's), two programs
 * (Rec gymnastics and USAG Levels), teams, classes with meeting times, athletes and
 * some random progress and coach notes.
 *
 *   npm run db:seed
 *
 * All demo accounts use the password "password123".
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, inArray } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import * as schema from '../src/lib/server/db/schema';
import { seedCurriculum } from '../src/lib/server/seedCurriculum';

const {
	gym,
	member,
	group,
	groupCoach,
	groupMeeting,
	groupMember,
	athlete,
	athleteLogin,
	athleteLevel,
	athleteSkill,
	skillLog,
	level,
	skill,
	user,
	account
} = schema;

const url =
	process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema });

const PASSWORD = 'password123';
const people = [
	{ key: 'owner', name: 'Olivia Owner', email: 'owner@demo.test' },
	{ key: 'coach', name: 'Carlos Coach', email: 'coach@demo.test' },
	{ key: 'coach2', name: 'Dana Diaz', email: 'coach2@demo.test' },
	{ key: 'emma', name: 'Kate Johnson', email: 'emma@demo.test' },
	{ key: 'liam', name: 'Wei Chen', email: 'liam@demo.test' }
] as const;

async function main() {
	// wipe previous demo users (cascades to their gyms via membership? no — delete gym explicitly)
	const emails = people.map((p) => p.email);
	const old = await db.select({ id: user.id }).from(user).where(inArray(user.email, emails));
	if (old.length) {
		const ids = old.map((o) => o.id);
		const gyms = await db
			.select({ gymId: member.gymId })
			.from(member)
			.where(inArray(member.userId, ids));
		if (gyms.length)
			await db.delete(gym).where(
				inArray(
					gym.id,
					gyms.map((g) => g.gymId)
				)
			);
		await db.delete(user).where(inArray(user.id, ids));
	}

	const hash = await hashPassword(PASSWORD);
	const uid: Record<string, string> = {};
	for (const p of people) {
		const id = crypto.randomUUID();
		uid[p.key] = id;
		await db.insert(user).values({ id, name: p.name, email: p.email, emailVerified: true });
		await db.insert(account).values({
			id: crypto.randomUUID(),
			accountId: id,
			providerId: 'credential',
			userId: id,
			password: hash
		});
	}

	const [g] = await db
		.insert(gym)
		.values({ name: 'Riverside Gymnastics (demo)', timeZone: 'America/Los_Angeles' })
		.returning();
	const programIds = await seedCurriculum(db, g.id, ['rec', 'usag'], { rec: 'Rec gymnastics' });

	const [ownerM] = await db
		.insert(member)
		.values({ gymId: g.id, userId: uid.owner, role: 'owner' })
		.returning();
	const [coachM] = await db
		.insert(member)
		.values({ gymId: g.id, userId: uid.coach, role: 'coach' })
		.returning();
	const [coach2M] = await db
		.insert(member)
		.values({ gymId: g.id, userId: uid.coach2, role: 'coach' })
		.returning();
	await db.insert(member).values([
		{ gymId: g.id, userId: uid.emma, role: 'student' },
		{ gymId: g.id, userId: uid.liam, role: 'student' }
	]);

	const allLevels = await db
		.select()
		.from(level)
		.where(eq(level.gymId, g.id))
		.orderBy(level.sortOrder);
	const ladder = {
		usag: allLevels.filter((l) => l.programId === programIds.usag),
		rec: allLevels.filter((l) => l.programId === programIds.rec)
	};
	type Prog = keyof typeof ladder;
	const skills = await db.select().from(skill).where(eq(skill.gymId, g.id));

	// Groups: the three original teams plus three weekly rec classes.
	const groupDefs: {
		kind: 'team' | 'class';
		name: string;
		level?: [Prog, number];
		coach: string;
		meetings: [number, string, number][];
		ages?: [number, number];
	}[] = [
		{
			kind: 'team',
			name: 'Girls Level 2',
			level: ['usag', 1],
			coach: coachM.id,
			meetings: [
				[1, '16:00', 120],
				[3, '16:00', 120]
			]
		},
		{
			kind: 'team',
			name: 'Girls Level 4',
			level: ['usag', 3],
			coach: ownerM.id,
			meetings: [
				[2, '16:00', 180],
				[4, '16:00', 180]
			]
		},
		{ kind: 'team', name: 'Boys Rec', coach: coachM.id, meetings: [[6, '09:00', 120]] },
		{
			kind: 'class',
			name: 'Mon 4pm Beginner 1',
			level: ['rec', 0],
			coach: coachM.id,
			meetings: [[1, '16:00', 45]],
			ages: [5, 7]
		},
		{
			kind: 'class',
			name: 'Tue/Thu 5pm Beginner 2',
			level: ['rec', 1],
			coach: coach2M.id,
			meetings: [
				[2, '17:00', 60],
				[4, '17:00', 60]
			],
			ages: [6, 9]
		},
		{
			kind: 'class',
			name: 'Sat 9am Advanced Beginner',
			level: ['rec', 2],
			coach: coachM.id,
			meetings: [[6, '09:00', 60]]
		}
	];
	const groups: string[] = [];
	for (const d of groupDefs) {
		const [row] = await db
			.insert(group)
			.values({
				gymId: g.id,
				kind: d.kind,
				name: d.name,
				levelId: d.level ? ladder[d.level[0]][d.level[1]].id : null,
				minAge: d.ages?.[0] ?? null,
				maxAge: d.ages?.[1] ?? null
			})
			.returning();
		groups.push(row.id);
		await db.insert(groupCoach).values({ groupId: row.id, memberId: d.coach });
		await db.insert(groupMeeting).values(
			d.meetings.map(([weekday, startTime, durationMinutes]) => ({
				groupId: row.id,
				weekday,
				startTime,
				durationMinutes
			}))
		);
	}
	const [L2, L4, BOYS, B1, B2, AB] = [0, 1, 2, 3, 4, 5];

	const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

	const roster: {
		name: string;
		groups: number[];
		levels: Partial<Record<Prog, number>>;
		user?: string;
		/** Past memberships: [group, joined days ago, left days ago] */
		past?: [number, number, number][];
	}[] = [
		// Emma: two programs, a team and a class.
		{ name: 'Emma Johnson', groups: [L2, AB], levels: { usag: 1, rec: 2 }, user: uid.emma },
		{ name: 'Sofia Martinez', groups: [L2], levels: { usag: 1 } },
		{ name: 'Ava Williams', groups: [L2], levels: { usag: 1 } },
		{ name: 'Mia Brown', groups: [L2], levels: { usag: 0 } },
		{ name: 'Chloe Davis', groups: [L4], levels: { usag: 3 } },
		{ name: 'Grace Wilson', groups: [L4], levels: { usag: 3 } },
		{ name: 'Zoe Taylor', groups: [L4], levels: { usag: 2 } },
		{ name: 'Liam Chen', groups: [BOYS, B2], levels: { usag: 0, rec: 1 }, user: uid.liam },
		{ name: 'Noah Smith', groups: [BOYS], levels: { usag: 0 } },
		{ name: 'Ethan Moore', groups: [BOYS], levels: { usag: 1 } },
		{ name: 'Olivia Park', groups: [B1], levels: { rec: 0 } },
		// Lucas has passed Beginner 1 mid-session: his own level differs from his class's.
		{ name: 'Lucas Rossi', groups: [B1], levels: { rec: 1 } },
		{ name: 'Amelia Garcia', groups: [B1], levels: { rec: 0 } },
		// Harper moved up from Beginner 1 last month (roster history) and is ready again.
		{ name: 'Harper Lee', groups: [B2], levels: { rec: 1 }, past: [[B1, 120, 30]] },
		{ name: 'Isla Novak', groups: [B2], levels: { rec: 1 } },
		{ name: 'Mateo Silva', groups: [AB], levels: { rec: 2 } }
	];
	// Athletes who have mastered every skill of their level → "ready to move up".
	const allMastered = new Set(['Sofia Martinez', 'Harper Lee']);

	const emmaNotes: [string, string][] = [
		['coach', 'Arms by the ears on the way up'],
		['coach2', 'Much tighter today, try it without the mat next week']
	];

	let seed = 42;
	const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

	for (const [n, r] of roster.entries()) {
		const [a] = await db
			.insert(athlete)
			.values({
				gymId: g.id,
				name: r.name,
				birthYear: 2012 + (n % 6),
				createdAt: new Date(Date.now() - 150 * 86400_000)
			})
			.returning();
		if (r.user)
			await db.insert(athleteLogin).values({
				athleteId: a.id,
				userId: r.user,
				relation: 'guardian',
				confirmedAt: new Date(),
				invitedBy: uid.owner
			});
		for (const [prog, idx] of Object.entries(r.levels) as [Prog, number][])
			await db
				.insert(athleteLevel)
				.values({ athleteId: a.id, programId: programIds[prog], levelId: ladder[prog][idx].id });
		await db
			.insert(groupMember)
			.values(
				r.groups.map((gi) => ({ groupId: groups[gi], athleteId: a.id, joinedOn: daysAgo(90) }))
			);
		for (const [gi, from, to] of r.past ?? [])
			await db.insert(groupMember).values({
				groupId: groups[gi],
				athleteId: a.id,
				joinedOn: daysAgo(from),
				leftOn: daysAgo(to)
			});

		for (const sk of skills) {
			const lvl = allLevels.find((l) => l.id === sk.levelId)!;
			const prog = (Object.keys(ladder) as Prog[]).find((p) => programIds[p] === lvl.programId)!;
			const mine = r.levels[prog];
			if (mine === undefined) continue;
			const li = ladder[prog].findIndex((l) => l.id === lvl.id);
			let status: 'not_started' | 'working' | 'mastered' | null = null;
			if (li < mine) status = 'mastered';
			else if (li === mine) {
				const x = allMastered.has(r.name) ? 0 : rand();
				status = x < 0.45 ? 'mastered' : x < 0.75 ? 'working' : null;
			}
			if (!status) continue;
			const at = new Date(Date.now() - Math.floor(rand() * 60) * 86400_000);
			await db.insert(athleteSkill).values({
				athleteId: a.id,
				skillId: sk.id,
				status,
				masteredAt: status === 'mastered' ? at : null,
				updatedAt: at,
				updatedBy: uid.coach
			});
			if (li === mine) {
				await db.insert(skillLog).values({
					gymId: g.id,
					athleteId: a.id,
					skillId: sk.id,
					fromStatus: 'not_started',
					toStatus: status,
					byUserId: uid.coach,
					createdAt: at
				});
			}
			if (status === 'working' && rand() < 0.3) {
				await db.insert(skillLog).values({
					gymId: g.id,
					athleteId: a.id,
					skillId: sk.id,
					type: 'note',
					body: 'Getting close — keep practising with a spot',
					byUserId: uid.coach,
					createdAt: new Date(at.getTime() + 60_000)
				});
			}
			// Emma gets a note from each coach so note permissions can be tried out.
			if (n === 0 && status === 'working' && emmaNotes.length) {
				const [by, body] = emmaNotes.shift()!;
				await db.insert(skillLog).values({
					gymId: g.id,
					athleteId: a.id,
					skillId: sk.id,
					type: 'note',
					body,
					byUserId: uid[by],
					createdAt: new Date(at.getTime() + 120_000)
				});
			}
		}
	}

	console.log(`Seeded "${g.name}".`);
	console.log(`Sign in with any of: ${emails.join(', ')}  (password: ${PASSWORD})`);
}

main()
	.then(() => client.end())
	.catch(async (e) => {
		console.error(e);
		await client.end();
		process.exit(1);
	});
