/**
 * Starter programs a new gym can pick at onboarding. Level names and generic, commonly known
 * skills only: no USAG routine text (see the plan doc's licensing section). Gyms can freely
 * edit, reorder, add or delete any of it afterwards.
 */
export const starterEvents = ['Floor', 'Beam', 'Bars', 'Vault'] as const;

type Event = (typeof starterEvents)[number];
type StarterLevel = { name: string; skills: Partial<Record<Event, string[]>> };
export type StarterProgram = { key: string; name: string; blurb: string; levels: StarterLevel[] };

const recreational: StarterProgram = {
	key: 'rec',
	name: 'Recreational',
	blurb: 'Beginner 1, Beginner 2, Advanced Beginner, Advanced',
	levels: [
		{
			name: 'Beginner 1',
			skills: {
				Floor: ['Forward roll', 'Log roll', 'Straddle sit', 'Bridge'],
				Beam: ['Forward walk', 'Side walk', 'Straight jump dismount'],
				Bars: ['Front support', 'Hang (5s)'],
				Vault: ['Run and jump onto mats']
			}
		},
		{
			name: 'Beginner 2',
			skills: {
				Floor: ['Backward roll', 'Cartwheel', 'Handstand kick-up'],
				Beam: ['Relevé walk', 'Passé balance', 'Tuck jump dismount'],
				Bars: ['Pullover (with spot)', 'Cast'],
				Vault: ['Run, hurdle and rebound']
			}
		},
		{
			name: 'Advanced Beginner',
			skills: {
				Floor: ['Round-off', 'Bridge kick-over', 'Handstand (2s hold)'],
				Beam: ['Half turn', 'Cartwheel on low beam', 'Split jump'],
				Bars: ['Pullover', 'Back hip circle'],
				Vault: ['Handstand flat-back onto mats']
			}
		},
		{
			name: 'Advanced',
			skills: {
				Floor: ['Back walkover', 'Front walkover', 'Round-off back handspring'],
				Beam: ['Cartwheel on high beam', 'Leap', 'Round-off dismount'],
				Bars: ['Kip (attempt)', 'Glide swing', 'Underswing dismount'],
				Vault: ['Front handspring onto mats']
			}
		}
	]
};

const preschool: StarterProgram = {
	key: 'preschool',
	name: 'Preschool',
	blurb: 'Preschool 1 and 2',
	levels: [
		{
			name: 'Preschool 1',
			skills: {
				Floor: [
					'Forward roll down an incline',
					'Log roll',
					'Bear walk',
					'Balance on one foot (3s)'
				],
				Beam: ['Beam walk with help'],
				Bars: ['Hang (5s)'],
				Vault: ['Straight jump off a block']
			}
		},
		{
			name: 'Preschool 2',
			skills: {
				Floor: ['Forward roll', 'Bunny hops', 'Tripod balance'],
				Beam: ['Beam walk on own', 'Squat on beam'],
				Bars: ['Pullover with spot', 'Front support'],
				Vault: ['Run and jump onto mats']
			}
		}
	]
};

const usagLevels: StarterProgram = {
	key: 'usag',
	name: 'USAG Levels',
	blurb: 'Levels 1–5',
	levels: [
		{
			name: 'Level 1',
			skills: {
				Floor: ['Forward roll', 'Backward roll', 'Cartwheel', 'Bridge'],
				Beam: ['Forward walk', 'Relevé walk', 'Straight jump dismount'],
				Bars: ['Front support', 'Pullover', 'Cast'],
				Vault: ['Run and hurdle', 'Straight jump onto mats']
			}
		},
		{
			name: 'Level 2',
			skills: {
				Floor: ['Handstand (2s hold)', 'Round-off', 'Backward roll to push-up'],
				Beam: ['Half turn on toes', 'Stretch jump', 'Cartwheel on low beam'],
				Bars: ['Back hip circle', 'Squat-on', 'Cast to horizontal'],
				Vault: ['Handstand flat-back']
			}
		},
		{
			name: 'Level 3',
			skills: {
				Floor: ['Back walkover', 'Front walkover', 'Round-off rebound'],
				Beam: ['Split leap', 'Handstand on beam', 'Cartwheel dismount'],
				Bars: ['Glide swing', 'Underswing dismount', 'Mill circle'],
				Vault: ['Front handspring onto mats']
			}
		},
		{
			name: 'Level 4',
			skills: {
				Floor: ['Back handspring', 'Round-off back handspring', 'Front handspring'],
				Beam: ['Cartwheel on high beam', 'Back walkover on beam', 'Full turn'],
				Bars: ['Kip', 'Clear hip circle', 'Squat-on to long hang kip'],
				Vault: ['Front handspring vault']
			}
		},
		{
			name: 'Level 5',
			skills: {
				Floor: ['Back tuck', 'Round-off back handspring back tuck', 'Front tuck'],
				Beam: ['Back handspring on beam', 'Split jump', 'Round-off dismount'],
				Bars: ['Cast to handstand', 'Flyaway', 'Giant (strapped)'],
				Vault: ['Yurchenko timer']
			}
		}
	]
};

const xcel: StarterProgram = {
	key: 'xcel',
	name: 'Xcel',
	blurb: 'Bronze to Sapphire (skills for Bronze–Gold to start)',
	levels: [
		{
			name: 'Bronze',
			skills: {
				Floor: ['Cartwheel', 'Handstand', 'Bridge kick-over'],
				Beam: ['Relevé walk', 'Straight jump', 'Cartwheel dismount'],
				Bars: ['Pullover', 'Back hip circle', 'Cast'],
				Vault: ['Handstand flat-back']
			}
		},
		{
			name: 'Silver',
			skills: {
				Floor: ['Round-off', 'Back walkover', 'Split leap'],
				Beam: ['Half turn', 'Split jump', 'Round-off dismount'],
				Bars: ['Squat-on', 'Underswing dismount'],
				Vault: ['Front handspring onto mats']
			}
		},
		{
			name: 'Gold',
			skills: {
				Floor: ['Round-off back handspring', 'Front handspring', 'Back tuck'],
				Beam: ['Cartwheel on high beam', 'Back walkover on beam'],
				Bars: ['Kip', 'Clear hip circle', 'Flyaway'],
				Vault: ['Front handspring vault']
			}
		},
		{ name: 'Platinum', skills: {} },
		{ name: 'Diamond', skills: {} },
		{ name: 'Sapphire', skills: {} }
	]
};

export const starterPrograms: StarterProgram[] = [recreational, preschool, usagLevels, xcel];
