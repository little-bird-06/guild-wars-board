// Tables de correspondance abréviation (minuscule) -> ID numérique
const HERO_ABBR_TO_ID = new Map([
	['aur',1], 
	['gal',2], 
	['kei',3], 
	['ast',4],
	['kai',5],
	['pho',6],
	['the',7],
	['dar',8],
	['hei',9],
	['fac',10],
	['cha',11],
	['ara',12],
	['ori',13],
	['fox',14],
	['gin',15],
	['dan',16],
	['moj',17],
	['jud',18],
	['drk',19],
	['art',20],
	['mrk',21],
	['pep',22],
	['lia',23],
	['cle',24],
	['ish',25],
	['lil',26],
	['lut',27],
	['qin',28],
	['dor',29],
	['krn',30],
	['jet',31],
	['hel',32],
	['lrs',33],
	['kri',34],
	['jor',35],
	['may',36],
	['jhu',37],
	['elm',38],
	['zir',39],
	['neb',40],
	["k'a",41],
	['ruf',42],
	['cel',43],
	["a&l",44],
	['sat',45],
	['mar',46],
	['and',47],
	['seb',48],
	['yas',49],
	['krv',50],
	['mor',51],
	['isa',52],
	['alv',53],
	['tri',54],
	['iri',55],
	['ami',56],
	['faf',57],
	['aid',58],
	['kay',59],
	['mus',60],
	['jul',61],
	['pol',62],
	['lac',63],
	['aug',64],
	['nin',65],
	['fol',66],
	['lyr',67],
	['guu',68],
	['cas',69],
	['ele',70],
	['flu',71],
	['byr',72],
	['ada',73],
	['som',74],
	['eva',75],
	['wod',76]
]);

const TITAN_ABBR_TO_ID = new Map([
	['sig',4000],
	['nov',4001],
	['mai',4002],
	['hyp',4003],
	['tid',4004],
	['mol',4010],
	['vul',4011],
	['ign',4012],
	['ara',4013],
	['ash',4014],
	['ang',4020],
	['syl',4021],
	['ava',4022],
	['ede',4023],
	['ver',4024],
	['bru',4030],
	['ker',4031],
	['mor',4032],
	['ten',4033],
	['umb',4034],
	['rig',4040],
	['amo',4041],
	['iya',4042],
	['sol',4043],
	['lum',4044],
	['pal',4050],
	['ale',4051],
	['orm',4052],
	['val',4054]
]);

const PET_ABBR_TO_ID = new Map([
	['fen',6000],
	['oli',6001],
	['mer',6002],
	['mar',6003],
	['cai',6004],
	['alb',6005],
	['axe',6006],
	['bis',6007],
	['kho',6008],
	['vex',6009],
	['rob',6011],
	['gar',6012]
]);

const ID_TO_DESC = new Map([
	[1, 'T'],
	[2, 'P'],
	[3, 'D'],
	[4, 'R'],
	[5, 'W'],
	[6, 'F'],
	[7, 'E'],
	[8, 'V'],
	[9, 'B'],
	[10, 'S'],
	[11, 'I'],
	[12, 'J'],
	[4500, 'LF'],
	[4501, 'SD'],
	[4502, 'IA'],
	[4503, 'WD'],
	[4504, 'GA'],
	[4505, 'NF'],
	[4506, 'PA'],
	[4507, 'PZ'],
	[4508, 'EA'],
	[4509, 'FD'],
	[4510, 'DW'],
	[4511, 'MC'],
	[4512, 'DM'],
	[4513, 'MS'],
	[4514, 'TC'],
	[4515, 'CE'],
	[4516, 'DV'],
	['dark', 'D'],
	['distorsion', 'X'],
	['earth', 'E'],
	['fire', 'F'],
	['light', 'L'],
	['water', 'W']
]);

// from an abbreviation, return the ID thanks to the above mapping tables
function resolveUnitId(abbr, category) {
    if (!abbr || abbr === '###') return null;
    const clean = String(abbr).trim().toLowerCase();
    if (!clean) return null;

    if (/^\d+$/.test(clean)) {
        const num = Number(clean);
        return num > 0 ? num : null;
    }

    let targetMap;
    if (category === 'titan') targetMap = TITAN_ABBR_TO_ID;
    else if (category === 'pet') targetMap = PET_ABBR_TO_ID;
    else targetMap = HERO_ABBR_TO_ID;

    const id = targetMap.get(clean);
    return typeof id === 'number' && !Number.isNaN(id) ? id : null;
}
