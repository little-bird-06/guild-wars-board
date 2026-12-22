// render.js - Rendu des équipes, totems/drapeaux et tableau de bord

function getLocalAvatarUrlById(id, isPet = false, isTitan = false) {
    if (!id) return '';
    const folder = isTitan ? 'titans/avatars' : (isPet ? 'heroes/pets' : 'heroes/avatars');
    return `${folder}/${id}.png`;
}

function renderNormalizedTeamGrid(teamObj, isAttacker) {
    if (!teamObj || !Array.isArray(teamObj.members)) return '';

    const isTitanTeam = teamObj.kind === 'titan';
    const totemAbbrRaw = teamObj.totem || '';
    const totemSkillsRaw = teamObj.totemDesc || '';
    const totemsList = isTitanTeam ? parseTotemsWithSkills(totemAbbrRaw, totemSkillsRaw) : [];

    // Sépare les combattants (héros/titans) et le familier d'équipe (stocké en dernier dans members)
    const units = [];
    let petId = null;

    teamObj.members.forEach(id => {
        if (!isTitanTeam && isPetId(id)) {
            petId = id;
        } else {
            units.push({
                id,
                power: teamObj.powers ? (teamObj.powers[id] || 0) : 0,
                indPetId: (!isTitanTeam && teamObj.indPets) ? (teamObj.indPets[id] || null) : null,
                isPet: false
            });
        }
    });

    // À l'affichage de la modale :
    // - Pour le défenseur (isAttacker = false), on inverse l'ordre des héros pour retrouver l'affichage actuel.
    // - Le pet d'équipe est affiché à gauche pour l'attaquant, à droite pour le défenseur.
    let displayUnits = isAttacker ? [...units] : [...units].reverse();
    let slotsArray = [];

    if (isTitanTeam) {
        slotsArray = displayUnits;
    } else {
        const petSlot = petId !== null
            ? { id: petId, power: teamObj.powers ? (teamObj.powers[petId] || 0) : 0, indPetId: null, isPet: true }
            : { id: null, power: 0, indPetId: null, isPet: true };
        slotsArray = isAttacker ? [petSlot, ...displayUnits] : [...displayUnits, petSlot];
    }

    function renderTotemsHTML() {
        if (totemsList.length === 0) return '';
        return totemsList.map(t => `
            <div class="flex flex-col items-center justify-between p-1 rounded-xl bg-purple-950/40 border-2 ${t.borderColor} text-center w-[64px] shadow-md" title="Totem : ${escapeHtml(t.rawString)}">
                <div class="flex flex-col gap-1 w-full items-center my-1">
                    ${t.skill1 ? `
                        <div class="flex flex-col items-center">
                            <div class="relative w-[32px] h-[32px] rounded-full bg-slate-950 border border-purple-400/50 overflow-hidden shadow" title="Skill Lvl.${t.skill1.level}">
                                <img src="titans/fusion/${t.skill1.code}.png" width="100" height="100" alt="${t.skill1.code}" class="w-full h-full object-cover" onerror="this.style.display='none';">
                            </div>
                            <span class="text-[9px] font-bold text-amber-300 leading-none mt-0.5">${t.skill1.levelRoman}</span>
                        </div>
                    ` : ''}
                    ${t.skill2 ? `
                        <div class="flex flex-col items-center">
                            <div class="relative w-[32px] h-[32px] rounded-full bg-slate-950 border border-purple-400/50 overflow-hidden shadow" title="Skill Lvl.${t.skill2.level}">
                                <img src="titans/fusion/${t.skill2.code}.png" width="100" height="100" alt="${t.skill2.code}" class="w-full h-full object-cover" onerror="this.style.display='none';">
                            </div>
                            <span class="text-[9px] font-bold text-amber-300 leading-none mt-0.5">${t.skill2.levelRoman}</span>
                        </div>
                    ` : ''}
                </div>

                <div class="w-full bg-slate-950/80 rounded px-0.5 py-0.5 mt-1 border border-slate-800">
                    <div class="text-[9px] font-bold text-purple-200 truncate leading-tight">${escapeHtml(t.rawString)}</div>
                    <div class="text-[8px] font-mono text-purple-300 leading-tight">${t.power ? formatPower(t.power) : ''}</div>
                </div>
            </div>
        `).join('');
    }

    function renderHeroFlagHTML() {
        if (isTitanTeam) return '';
        const cleanFlag = String(totemAbbrRaw || '').trim();
        if (!cleanFlag) return '';
        const flagLetter = cleanFlag.charAt(0);
        const descText = String(totemSkillsRaw || '').trim();
        const tooltipText = descText || `Flag: ${cleanFlag}`;

        return `
            <img src="heroes/flags/${escapeHtml(flagLetter)}.png" width="160" height="160" alt="${escapeHtml(flagLetter)}" title="${escapeHtml(tooltipText)}" class="w-[50px] h-[50px] object-contain shadow-md shrink-0 self-start" onerror="this.style.display='none';">
        `;
    }

    const totemsMarkup = renderTotemsHTML();
    const flagMarkup = renderHeroFlagHTML();
    const containerClass = !isTitanTeam ? "flex items-end gap-2 pt-4" : "flex items-center gap-2";

    return `
        <div class="${containerClass}">
            ${isAttacker && isTitanTeam ? totemsMarkup : ''}
            ${isAttacker && !isTitanTeam ? flagMarkup : ''}

            ${slotsArray.map(slot => {
                if (!slot.id) {
                    return `
                        <div class="flex flex-col items-center justify-between p-1 rounded-xl bg-slate-950 border border-slate-900 text-slate-700 text-center w-14 opacity-40">
                            <div class="w-[50px] h-[50px] rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-xs">?</div>
                            <span class="text-[9px]">-</span>
                        </div>
                    `;
                }

                const avatarUrl = getLocalAvatarUrlById(slot.id, slot.isPet, isTitanTeam);
                const petAvatarUrl = slot.indPetId ? getLocalAvatarUrlById(slot.indPetId, true, false) : '';

                return `
                    <div class="flex flex-col items-center justify-between p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-center relative" title="ID: ${slot.id}">
                        <div class="relative w-[50px] h-[50px] rounded-full bg-slate-950 border-2 ${slot.isPet ? 'border-amber-400' : 'border-slate-700'} flex items-center justify-center overflow-hidden shadow-md">
                            <img src="${avatarUrl}" width="160" height="160" alt="${slot.id}" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
                            <span class="text-[10px] font-bold text-white hidden">${slot.id}</span>
                            ${slot.isPet ? '<span class="absolute -bottom-1 -right-1 text-[8px] bg-slate-950 px-0.5 rounded-full border border-amber-500 z-10">🐾</span>' : ''}
                        </div>

                        ${slot.indPetId ? `
                            <div class="absolute -top-3 -right-3 w-[30px] h-[30px] rounded-full bg-slate-950 border-2 border-amber-400 overflow-hidden shadow-xl z-30" title="Pet ID: ${slot.indPetId}">
                                <img src="${petAvatarUrl}" width="80" height="80" alt="${slot.indPetId}" class="w-full h-full object-cover" onerror="this.style.display='none';">
                            </div>
                        ` : ''}

                        <div class="text-[10px] font-mono text-amber-400/90 mt-1 h-3 leading-tight">${slot.power ? formatPower(slot.power) : ''}</div>
                    </div>
                `;
            }).join('')}

            ${!isAttacker && isTitanTeam ? totemsMarkup : ''}
            ${!isAttacker && !isTitanTeam ? flagMarkup : ''}
        </div>
    `;
}


const DOUBLE_COUNT_TITAN_IDS = new Set(['4004', '4014', '4024']);
const ELEMENT_THRESHOLDS = {
    dark: 2,
    light: 2,
    fire: 3,
    earth: 3,
    water: 3
};

function updateDatabaseUI() {
    const hMeta = document.getElementById('heroMeta');
    const tMeta = document.getElementById('titanMeta');
    if (hMeta) hMeta.innerText = `${appState.heroes.length} heroes`;
    if (tMeta) tMeta.innerText = `${appState.titans.length} titans`;
}


function toRoman(num) {
    let n = parseInt(num);
    if (isNaN(n) || n <= 0) return num;
    const lookup = {M:1000, CM:900, D:500, CD:400, C:100, XC:90, L:50, XL:40, X:10, IX:9, V:5, IV:4, I:1};
    let roman = "";
    for (let i in lookup ) {
        while ( n >= lookup[i] ) {
            roman += i;
            n -= lookup[i];
        }
    }
    return roman;
}

function getTotemBorderColor(totemName) {
    if (!totemName) return 'border-purple-500/60';
    let firstChar = totemName.trim().charAt(0).toUpperCase();
    switch (firstChar) {
        case 'W': return 'border-cyan-400';
        case 'F': return 'border-rose-500';
        case 'E': return 'border-emerald-400';
        case 'L': return 'border-amber-300';
        case 'D': return 'border-purple-500';
        case 'X': return 'border-slate-150';
        default:  return 'border-purple-400';
    }
}

function parseTotemsWithSkills(totemAbbrRaw, totemSkillsRaw) {
    let abbrs = totemAbbrRaw ? totemAbbrRaw.trim().split(/\s+/).filter(s => s.length > 0) : [];
    let skillTokens = totemSkillsRaw ? totemSkillsRaw.trim().split(/\s+/).filter(s => s.length > 0) : [];

    let result = [];
    for (let i = 0; i < abbrs.length; i++) {
        let totemStr = abbrs[i]; 
        let totemName = totemStr;
        let totemPower = '';

        let match = totemStr.match(/^(.+?)\((.+?)\)$/);
        if (match) {
            totemName = match[1].trim();
            totemPower = match[2].trim();
        }

        let s1Token = skillTokens[i * 2] || '';
        let s2Token = skillTokens[i * 2 + 1] || '';

        function parseSkill(token) {
            if (!token) return null;
            let m = token.match(/^([a-zA-Z]{2})(\d+)$/);
            if (m) {
                return { code: m[1].toUpperCase(), level: m[2], levelRoman: toRoman(m[2]) };
            }
            return { code: token, level: '', levelRoman: '' };
        }

        result.push({
            rawString: totemStr,
            name: totemName,
            power: totemPower,
            skill1: parseSkill(s1Token),
            skill2: parseSkill(s2Token),
            borderColor: getTotemBorderColor(totemName)
        });
    }
    return result;
}


function updateNavigationUI() {
    const keys = getSortedWarKeys();
    const dateTextEl = document.getElementById('warDateText');
    if (!dateTextEl) return;
    if (keys.length === 0) {
        dateTextEl.innerText = "--/--";
        return;
    }
    if (!appState.activeKey || !appState.wars[appState.activeKey]) appState.activeKey = keys[0];
    const activeData = appState.wars[appState.activeKey];
    const warDateObj = extractDateForWar(appState.activeKey, activeData);
    dateTextEl.innerText = warDateObj.fullDate;
}


function renderDashboard() {
    const statusEl = document.getElementById('globalStatus');
    const dash = document.getElementById('dashboard');
    if (!dash) return;

    if (!appState.activeKey || !appState.wars[appState.activeKey]) {
        if (statusEl) statusEl.innerText = `✅ Active DB: 0 war(s) | ${appState.heroes.length + appState.titans.length} tot. battles`;
        dash.innerHTML = `
            <div class="bg-slate-900 border border-slate-800 p-12 rounded-xl text-center text-slate-400 shadow-lg">
                <div class="text-xl font-medium text-slate-300 mb-2">No active war</div>
                <p class="text-sm">Click <span class="text-amber-400 font-bold">🔒 Admin</span> to import a war.</p>
            </div>
        `;
        return;
    }

    if (statusEl) statusEl.innerText = `✅ Active DB: ${Object.keys(appState.wars).length} war(s) | ${appState.heroes.length + appState.titans.length} tot. battles`;

    const data = appState.wars[appState.activeKey];
    const guildCtx = buildActiveWarGuildContext(data);
    const enemyName = getEnemyName(data);
    const ourMembersMap = guildCtx.ourMembersMap;
    const enemyMembersMap = guildCtx.enemyMembersMap;
    const enemySlots = data.data?.enemySlots || {};
    const ourSlots = data.data?.ourSlots || {};
    const ourClanName = getOurClanName(data);
    const maxAttacks = 30;
    const warDateObj = extractDateForWar(appState.activeKey, data);
    let warDateJs = warDateObj.iso ? new Date(warDateObj.iso + 'T00:00:00Z') : new Date();

    const guildChampions = typeof getGuildChampionsList === 'function'
        ? getGuildChampionsList(ourMembersMap)
        : [];
    const activeChampionId = typeof getSavedChampionId === 'function'
        ? getSavedChampionId(guildChampions)
        : '';

    // Planification des attaques parfaites (suggestions par slot)
    const plannedBySlot = new Map();
    if (appState.currentView === 'attacks' && typeof planPerfectAttacks === 'function') {
        const plannedAssignments = planPerfectAttacks(
            ourMembersMap,
            enemySlots,
            appState.heroes,
            appState.titans,
            2,
            CHAMPION_WIN_POINTS_THRESHOLD
        );
        
        plannedAssignments.forEach(item => {
            const slotNum = Number(item.slot);
            if (!plannedBySlot.has(slotNum)) {
                plannedBySlot.set(slotNum, []);
            }
            plannedBySlot.get(slotNum).push({
                name: item.championName,
                pastPoints: Number(item.pastPoints || 0)
            });
        });
    }

    const allKeys = getSortedWarKeys();
    const enemyWarKeys = allKeys.filter(k => getEnemyName(appState.wars[k]) === enemyName);
    const enemyWarIndex = enemyWarKeys.indexOf(appState.activeKey);
    const hasMultipleEnemyWars = enemyWarKeys.length > 1;

    let enemyHeroMap = {}, enemyTitanMap = {};
    let enemyUserIds = new Set();
    for (let [sId, sInfo] of Object.entries(enemySlots)) {
        if (sInfo && sInfo.user && sInfo.user.id) {
            let uId = String(sInfo.user.id);
            enemyUserIds.add(uId);
            let slotNum = parseInt(sId);
            let teamType = (sInfo.team && sInfo.team[0] && sInfo.team[0]['1'] && sInfo.team[0]['1'].type) || 'hero';
            if (teamType === 'titan') enemyTitanMap[uId] = slotNum;
            else enemyHeroMap[uId] = slotNum;
        }
    }

    let ourHeroMap = {}, ourTitanMap = {};
    let ourUserIds = new Set();
    for (let [sId, sInfo] of Object.entries(ourSlots)) {
        if (sInfo && sInfo.user && sInfo.user.id) {
            let uId = String(sInfo.user.id);
            ourUserIds.add(uId);
            let slotNum = parseInt(sId);
            let teamType = (sInfo.team && sInfo.team[0] && sInfo.team[0]['1'] && sInfo.team[0]['1'].type) || 'hero';
            if (teamType === 'titan') ourTitanMap[uId] = slotNum;
            else ourHeroMap[uId] = slotNum;
        }
    }

    let slotToFort = {};
    FORTIFICATIONS.forEach(f => { f.slots.forEach(s => slotToFort[s] = f.name); });

    let activeAttackerIds = new Set();

    function extractCsvDateDDMM(dateTimeStr) {
        if (!dateTimeStr) return '';
        const matches = dateTimeStr.match(/(\d{2})[-/](\d{2})/g);
        if (!matches) return false;
        return matches.some(m => m.replace(/-/g, '/') === warDateObj.shortDate);
    }

    function collectAttackersFromRows(rows) {
        if (!rows || !Array.isArray(rows)) return;
        rows.forEach(row => {
            const dateTime = row['date time'] || '';
            if (!extractCsvDateDDMM(dateTime)) return;
            let attId = String(row['attacker id'] || '');
            if (attId) activeAttackerIds.add(attId);
        });
    }

    collectAttackersFromRows(appState.heroes);
    collectAttackersFromRows(appState.titans);

    function getInactivePlayersFromMembersMap(membersMap, clanTitle) {
        let list = [];
        if (!(membersMap instanceof Map)) return list;

        membersMap.forEach((member, uId) => {
            if (!activeAttackerIds.has(uId)) {
                let tsVal = Number(member.lastLoginTime || 0);
                let loginDateJs = (tsVal > 0) ? new Date(tsVal > 1e12 ? tsVal : tsVal * 1000) : null;
                
                let daysInactive = 0;
                if (loginDateJs && !isNaN(loginDateJs.getTime())) {
                    let diffTime = warDateJs.getTime() - loginDateJs.getTime();
                    daysInactive = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
                }

                list.push({
                    name: member.name || 'Unknown',
                    clan: clanTitle,
                    daysInactive: daysInactive,
                    lastLogin: formatLoginDate(tsVal)
                });
            }
        });
        list.sort((a, b) => b.daysInactive - a.daysInactive);
        return list;
    }

    const ourInactives = getInactivePlayersFromMembersMap(ourMembersMap, ourClanName);
    const enemyInactives = getInactivePlayersFromMembersMap(enemyMembersMap, enemyName);

    window._activeBattlesMap.clear();
    let battleCounter = 0;

    function calculateModeData(isDefenseMode) {
        let slotPoints = {};
        for (let i = 1; i <= 30; i++) slotPoints[i] = 0;
        let fortAttacks = {};
        FORTIFICATIONS.forEach(f => fortAttacks[f.name] = []);
        let validCount = 0;

        let rawAttacksList = [];

        function collectRows(rows, heroMap, titanMap, typeLabel) {
            if (!rows || !Array.isArray(rows)) return;
            rows.forEach(row => {
                const dateTime = row['date time'] || '';
                if (!extractCsvDateDDMM(dateTime)) return;

                let attId = String(row['attacker id'] || '');
                let defId = String(row['defender id'] || '');
                let pts = parseInt(row['points'] || 0);

                if (!isDefenseMode) {
                    let sId = heroMap[defId] !== undefined ? heroMap[defId] : titanMap[defId];
                    if (sId !== undefined && ourUserIds.has(attId) && enemyUserIds.has(defId)) {
                        battleCounter++;
                        let bId = `atk_${battleCounter}`;
                        let bObj = {
                            id: bId,
                            attacker: row['att name'] || attId || 'Unknown',
                            defender: row['def name'] || defId || 'Unknown',
                            attId: attId,
                            defId: defId,
                            attPower: formatPower(row['att power'] || row['attacker power'] || row['power'] || 0),
                            defPower: formatPower(row['def power'] || row['defender power'] || row['target power'] || 0),
                            slot: sId, points: isNaN(pts) ? 0 : pts, type: typeLabel,
                            timeOnly: extractTimeOnly(dateTime),
                            dateTimeFull: dateTime,
                            rawAttTeam: row['att team'] || row['attacker team'] || '',
                            rawDefTeam: row['team'] || row['defender team'] || row['target team'] || '',
                            attIndPets: row['attacker pet'] || row['att pet'] || row['attacker pets'] || '',
                            defIndPets: row['defender pet'] || row['def pet'] || row['defender pets'] || '',
                            attTeam: normalizeCsvTeam(
                                row['att team'] || row['attacker team'] || '',
                                true,
                                typeLabel === 'Titan' ? 'titan' : 'hero',
                                row['att power'] || row['attacker power'] || row['power'] || null,
                                row['attacker pet'] || row['att pet'] || row['attacker pets'] || '',
                                row['A flag/totem'] || row['att totem'] || '',
                                row['A flag desc/Totem skills'] || row['att totem skills'] || ''
                            ),
                            defTeam: normalizeCsvTeam(
                                row['team'] || row['defender team'] || row['target team'] || '',
                                false,
                                typeLabel === 'Titan' ? 'titan' : 'hero',
                                row['def power'] || row['defender power'] || row['target power'] || null,
                                row['defender pet'] || row['def pet'] || row['defender pets'] || '',
                                row['D flag/totem'] || row['def totem'] || '',
                                row['D flag desc/Totem skills'] || row['def totem skills'] || ''
                            )
                        };
                        window._activeBattlesMap.set(bId, bObj);
                        rawAttacksList.push(bObj);
                        validCount++;
                    }
                } else {
                    let sId = heroMap[defId] !== undefined ? heroMap[defId] : titanMap[defId];
                    if (sId !== undefined && enemyUserIds.has(attId) && ourUserIds.has(defId)) {
                        battleCounter++;
                        let bId = `def_${battleCounter}`;
                        let bObj = {
                            id: bId,
                            attacker: row['att name'] || attId || 'Unknown',
                            defender: row['def name'] || defId || 'Unknown',
                            attId: attId,
                            defId: defId,
                            attPower: formatPower(row['att power'] || row['attacker power'] || row['power'] || 0),
                            defPower: formatPower(row['def power'] || row['defender power'] || row['target power'] || 0),
                            slot: sId, points: isNaN(pts) ? 0 : pts, type: typeLabel,
                            timeOnly: extractTimeOnly(dateTime),
                            dateTimeFull: dateTime,
                            rawAttTeam: row['att team'] || row['attacker team'] || '',
                            rawDefTeam: row['team'] || row['defender team'] || row['target team'] || '',
                            attIndPets: row['attacker pet'] || row['att pet'] || row['attacker pets'] || '',
                            defIndPets: row['defender pet'] || row['def pet'] || row['defender pets'] || '',
                            attTeam: normalizeCsvTeam(
                                row['att team'] || row['attacker team'] || '',
                                true,
                                typeLabel === 'Titan' ? 'titan' : 'hero',
                                row['att power'] || row['attacker power'] || row['power'] || null,
                                row['attacker pet'] || row['att pet'] || row['attacker pets'] || '',
                                row['A flag/totem'] || row['att totem'] || '',
                                row['A flag desc/Totem skills'] || row['att totem skills'] || ''
                            ),
                            defTeam: normalizeCsvTeam(
                                row['team'] || row['defender team'] || row['target team'] || '',
                                false,
                                typeLabel === 'Titan' ? 'titan' : 'hero',
                                row['def power'] || row['defender power'] || row['target power'] || null,
                                row['defender pet'] || row['def pet'] || row['defender pets'] || '',
                                row['D flag/totem'] || row['def totem'] || '',
                                row['D flag desc/Totem skills'] || row['def totem skills'] || ''
                            )
                        };
                        window._activeBattlesMap.set(bId, bObj);
                        rawAttacksList.push(bObj);
                        validCount++;
                    }
                }
            });
        }

        const activeHeroMap = isDefenseMode ? ourHeroMap : enemyHeroMap;
        const activeTitanMap = isDefenseMode ? ourTitanMap : enemyTitanMap;
        const activeSlotsTarget = isDefenseMode ? ourSlots : enemySlots;

        collectRows(appState.heroes, activeHeroMap, {}, 'Hero');
        collectRows(appState.titans, {}, activeTitanMap, 'Titan');

        let attacksBySlot = {};
        for (let i = 1; i <= 30; i++) attacksBySlot[i] = [];

        rawAttacksList.forEach(atk => {
            attacksBySlot[atk.slot].push(atk);
        });

        // Étape 1 : Calcul intermédiaire pour déterminer le score provisoire de chaque slot (notamment le Bridge 7, 8, 9)
        let tempSlotPoints = {};
        for (let sId = 1; sId <= 30; sId++) {
            let slotInfo = activeSlotsTarget[String(sId)];
            const normDefensesMap = isDefenseMode ? appState.ourDefenses : appState.enemyDefenses;
            const normDef = normDefensesMap ? normDefensesMap[sId] : null;
            let teamArr = slotInfo?.team;
            let isEmptyTeam = normDef
                ? !normDef.hasDefense
                : (!teamArr || teamArr.length === 0 || (Array.isArray(teamArr) && teamArr.length === 1 && Object.keys(teamArr[0]).length === 0));

            if (isEmptyTeam) {
                tempSlotPoints[sId] = (sId <= 9) ? 20 : 0;
            } else {
                let slotList = attacksBySlot[sId];
                let currentSlotTotal = 0;
                slotList.forEach(atk => {
                    let before = currentSlotTotal;
                    let added = atk.points;
                    if (before >= 20) added = 0;
                    else if (before + added > 20) added = 20 - before;
                    currentSlotTotal += added;
                });
                tempSlotPoints[sId] = currentSlotTotal;
            }
        }

        // Vérification si le Bridge (7, 8, 9) est entièrement validé (>= 20 pts chacun)
        let bridgeCaptured = (tempSlotPoints[7] >= 20 && tempSlotPoints[8] >= 20 && tempSlotPoints[9] >= 20);

        // Étape 2 : Attribution définitive des points et construction des objets d'affichage
        for (let sId = 1; sId <= 30; sId++) {
            let slotInfo = activeSlotsTarget[String(sId)];
            let teamArr = slotInfo?.team;
            let isEmptyTeam = !teamArr || teamArr.length === 0 || (Array.isArray(teamArr) && teamArr.length === 1 && Object.keys(teamArr[0]).length === 0);

            if (isEmptyTeam) {
                let pointsVal = 0;
                if (sId <= 9) {
                    pointsVal = 20;
                } else if (bridgeCaptured) {
                    pointsVal = 20;
                }

                slotPoints[sId] = pointsVal;

                battleCounter++;
                let bId = `empty_${isDefenseMode ? 'def' : 'atk'}_${battleCounter}`;
                let fName = slotToFort[sId];
                let dummyAtk = {
                    id: bId,
                    attacker: "No defense",
                    defender: slotInfo?.user?.name || `Slot ${sId}`,
                    attPower: "",
                    defPower: "",
                    slot: sId,
                    points: pointsVal,
                    type: isTitanSlot(sId) ? "Titan" : "Hero",
                    timeOnly: "",
                    dateTimeFull: "",
                    cumulBefore: 0,
                    cumulAfter: pointsVal,
                    isSuccessful: pointsVal > 0,
                    isEmptySlot: true
                };
                window._activeBattlesMap.set(bId, dummyAtk);
                if (fName) fortAttacks[fName].push(dummyAtk);
            } else {
                let slotList = attacksBySlot[sId];
                if (slotList.length === 0) {
                    battleCounter++;
                    let bId = `unatk_${isDefenseMode ? 'def' : 'atk'}_${battleCounter}`;
                    let fName = slotToFort[sId];
                    let defName = slotInfo?.user?.name || `Slot ${sId}`;
                    let defId = slotInfo?.user?.id ? String(slotInfo.user.id) : '';
                    let slotDefPower = getSlotDefenderPower(slotInfo);
                    let teamType = (slotInfo?.team && slotInfo.team[0] && slotInfo.team[0]['1'] && slotInfo.team[0]['1'].type) || (isTitanSlot(sId) ? 'titan' : 'hero');
                    let unattackedEntry = {
                        id: bId,
                        attacker: "No attacker",
                        defender: defName,
                        defId: defId,
                        attPower: "",
                        defPower: slotDefPower,
                        slot: sId,
                        points: 0,
                        type: teamType === 'titan' ? 'Titan' : 'Hero',
                        timeOnly: "",
                        dateTimeFull: "",
                        cumulBefore: 0,
                        cumulAfter: 0,
                        isSuccessful: false,
                        isEmptySlot: false,
                        isUnattackedSlot: true
                    };
                    window._activeBattlesMap.set(bId, unattackedEntry);
                    if (fName) fortAttacks[fName].push(unattackedEntry);
                    slotPoints[sId] = 0;
                } else {
                    slotList.sort((a, b) => a.dateTimeFull.localeCompare(b.dateTimeFull));

                    let currentSlotTotal = 0;
                    slotList.forEach(atk => {
                        let before = currentSlotTotal;
                        let added = atk.points;

                        if (before >= 20) {
                            added = 0;
                        } else if (before + added > 20) {
                            added = 20 - before;
                        }

                        currentSlotTotal += added;
                        let after = currentSlotTotal;

                        atk.cumulBefore = before;
                        atk.points = added;
                        atk.cumulAfter = after;
                        atk.isSuccessful = (after === 20) || (before >= 20 && added > 0);

                        let fName = slotToFort[sId];
                        if (fName) {
                            fortAttacks[fName].push(atk);
                        }
                    });
                    slotPoints[sId] = currentSlotTotal;
                }
            }
        }

        Object.keys(fortAttacks).forEach(fName => {
            fortAttacks[fName].sort((a, b) => { 
                if (a.slot !== b.slot) return a.slot - b.slot; 
                return a.dateTimeFull.localeCompare(b.dateTimeFull); 
            });
        });

        let rawPoints = Object.values(slotPoints).reduce((a, b) => a + b, 0);
        let totalBonus = 0;
        let fortResults = FORTIFICATIONS.map(f => {
            let allWon = f.slots.every(s => slotPoints[s] >= 20);
            if (allWon) totalBonus += f.bonus;
            return { ...f, allWon, attacks: fortAttacks[f.name] };
        });

        return {
            validCount,
            totalScore: rawPoints + totalBonus,
            fortResults
        };
    }

    const attackData = calculateModeData(false);
    const defenseData = calculateModeData(true);
    const currentData = appState.currentView === 'attacks' ? attackData : defenseData;

    const ourScore = attackData.totalScore;
    const enemyScore = defenseData.totalScore;
    
    let ourScoreColor = ourScore > enemyScore ? "text-emerald-400 font-black" : (enemyScore > ourScore ? "text-rose-400 font-black" : "text-amber-400 font-black");
    let enemyScoreColor = enemyScore > ourScore ? "text-emerald-400 font-black" : (ourScore > enemyScore ? "text-rose-400 font-black" : "text-amber-400 font-black");

    const championSelectorMarkup = typeof renderChampionSelectorHTML === 'function'
        ? renderChampionSelectorHTML(ourMembersMap, escapeHtml)
        : '';

    function getFortTypeBadgeHTML(fortType) {
        if (fortType === 'Titan') {
            return `<span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-semibold">Titan</span>`;
        }
        return `<span class="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-semibold">Hero</span>`;
    }

    dash.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl flex flex-col justify-between shadow-lg hover:border-amber-500/50 transition cursor-pointer group" onclick="openEnemyModal()" title="Click to choose an opponent">
                <div class="text-xs text-slate-400 uppercase tracking-wider mb-1 flex justify-between items-center">
                    <span>Opponent (Change 🔍)</span>
                    ${hasMultipleEnemyWars ? `<span class="text-[10px] bg-amber-500/20 text-amber-300 px-1 rounded font-mono">${enemyWarIndex + 1}/${enemyWarKeys.length}</span>` : ''}
                </div>
                <div class="flex items-center justify-between gap-1 my-1">
                    <button onclick="event.stopPropagation(); navigateEnemyWar(-1)" ${!hasMultipleEnemyWars || enemyWarIndex === 0 ? 'disabled class="opacity-20 cursor-not-allowed text-xs text-slate-500 p-1"' : 'class="text-xs text-amber-400 hover:text-amber-300 font-bold p-1 cursor-pointer transition"'}>◀</button>
                    <div class="text-base font-bold text-amber-400 group-hover:text-amber-300 truncate px-1 text-center" title="${enemyName}">${enemyName}</div>
                    <button onclick="event.stopPropagation(); navigateEnemyWar(1)" ${!hasMultipleEnemyWars || enemyWarIndex === enemyWarKeys.length - 1 ? 'disabled class="opacity-20 cursor-not-allowed text-xs text-slate-500 p-1"' : 'class="text-xs text-amber-400 hover:text-amber-300 font-bold p-1 cursor-pointer transition"'}>▶</button>
                </div>
                <div class="text-[10px] text-slate-500 text-center">${hasMultipleEnemyWars ? 'Multiple clashes' : 'Single clash'}</div>
            </div>

            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-lg flex flex-col justify-center">
                <div class="text-xs text-slate-400 uppercase tracking-wider mb-1">Our Attacks</div>
                <div class="text-lg font-bold text-cyan-400">${attackData.validCount} / ${maxAttacks}</div>
            </div>
            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-lg flex flex-col justify-center">
                <div class="text-xs text-slate-400 uppercase tracking-wider mb-1">Our Final Score</div>
                <div class="text-xl ${ourScoreColor}">${ourScore} pts</div>
            </div>

            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-lg flex flex-col justify-center">
                <div class="text-xs text-slate-400 uppercase tracking-wider mb-1">Enemy Attacks</div>
                <div class="text-lg font-bold text-orange-400">${defenseData.validCount} / ${maxAttacks}</div>
            </div>
            <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-lg flex flex-col justify-center">
                <div class="text-xs text-slate-400 uppercase tracking-wider mb-1">Enemy Final Score</div>
                <div class="text-xl ${enemyScoreColor}">${enemyScore} pts</div>
            </div>
        </div>

        <div class="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg space-y-4">
            <div class="flex flex-col sm:flex-row justify-between items-center border-b border-slate-800 pb-4 gap-3">
                <h2 class="text-base font-bold text-slate-200">
                    Fortifications Details <span class="text-xs font-normal text-slate-400 ml-2">(Click a row to view battle lineup)</span>
                </h2>
                <div class="flex flex-wrap items-center gap-3">
                    ${championSelectorMarkup}
                    <div class="inline-flex bg-slate-950 p-1 rounded-lg border border-slate-800">
                        <button onclick="switchView('attacks')" class="px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${appState.currentView === 'attacks' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}">
                            ⚔️ Attacks
                        </button>
                        <button onclick="switchView('defenses')" class="px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${appState.currentView === 'defenses' ? 'bg-rose-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}">
                            🛡️ Defenses
                        </button>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                ${currentData.fortResults.map(f => `
                    <div class="bg-slate-950 border ${f.allWon ? 'border-emerald-500/50 bg-emerald-950/10' : 'border-slate-800'} p-4 rounded-xl space-y-3">
                        <div class="flex justify-between items-center border-b border-slate-800 pb-2 gap-2 flex-wrap">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="font-bold text-slate-200 text-sm">${f.name}</span>
                                ${getFortTypeBadgeHTML(f.type)}
                                <span class="text-xs text-slate-500">(Slots: ${f.slots.join(', ')})</span>
                            </div>
                            <span class="text-xs px-2 py-0.5 rounded font-semibold ${f.allWon ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}">
                                ${f.allWon ? `Captured (+${f.bonus} pts)` : `Bonus: +${f.bonus} pts`}
                            </span>
                        </div>
                        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
                            ${f.attacks.length === 0 ? `<div class="text-xs text-slate-500 italic py-1">No battle recorded for this date.</div>` : 
                                f.attacks.map(atk => {
                                    if (atk.isEmptySlot) {
                                        const pointsColorClass = atk.points > 0 ? 'text-emerald-400' : 'text-slate-500';
                                        return `
                                            <div class="flex justify-between items-center text-xs bg-slate-900/50 px-3 py-2 rounded-lg border border-slate-800/40 opacity-75">
                                                <div class="flex items-center gap-2">
                                                    <span class="font-bold text-slate-500 bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded">S${atk.slot}</span>
                                                    <span class="text-slate-400 italic">No defense</span>
                                                </div>
                                                <span class="font-mono font-bold ${pointsColorClass}">+${atk.points}</span>
                                            </div>
                                        `;
                                    }

const suggestedChampions =
                                        appState.currentView === 'attacks' ? (plannedBySlot.get(Number(atk.slot)) || []) : [];

                                    const suggestionChipsHtml = suggestedChampions.length > 0
                                        ? suggestedChampions.map(sugg => {
                                            const isConfirmedWin = Number(sugg.pastPoints) === 20;
                                            const chipClasses = isConfirmedWin
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                                : 'bg-emerald-500/15 text-white border-slate-300';
                                            const tooltip = `${sugg.pastPoints} pts`;

                                            return `
                                                <span class="text-[8px] font-semibold px-1 py-0 rounded-full border whitespace-nowrap ${chipClasses}" title="${escapeHtml(tooltip)}">
                                                    🎯 ${escapeHtml(sugg.name)}
                                                </span>
                                            `;
                                        }).join('')
                                        : '';

                                    const targetBattles = atk.type === 'Titan' ? appState.titanBattles : appState.heroBattles;
                                        
                                    const isBeatenByChampion =
                                        appState.currentView === 'attacks' &&
                                        Boolean(activeChampionId) &&
                                        typeof hasChampionBeatenDefender === 'function'
                                            ? hasChampionBeatenDefender(
                                                activeChampionId,
                                                atk.defId,
                                                targetBattles,
                                                CHAMPION_WIN_POINTS_THRESHOLD
                                            )
                                            : '';

                                    const championHighlightClass =
                                        typeof getChampionSlotHighlightClass === 'function'
                                            ? getChampionSlotHighlightClass(isBeatenByChampion)
                                            : '';

                                    if (atk.isUnattackedSlot) {
                                        return `
                                        <div onclick="openBattleModal('${atk.id}')" class="flex flex-col sm:flex-row justify-between items-start sm:items-center text-[10px] bg-slate-900/70 hover:bg-slate-850 hover:border-amber-500/40 px-3 py-2 rounded-lg border border-slate-800/70 gap-2 cursor-pointer transition group ${championHighlightClass}">
                                            <div class="flex items-center gap-2 flex-wrap">
                                                <span class="font-bold text-amber-300 bg-amber-950/40 border border-amber-600/30 px-1.5 py-0.5 rounded">S${atk.slot}</span>

                                                <span class="text-slate-500 italic font-medium">${escapeHtml(atk.attacker)}</span>

                                                <span class="text-slate-500 font-bold">vs</span>

                                                <div class="flex items-baseline gap-1">
                                                    <span class="text-slate-100 font-bold group-hover:underline">${escapeHtml(atk.defender)}</span>
                                                    ${atk.defPower ? `<span class="text-[11px] font-mono text-purple-300 font-bold bg-purple-950/40 px-1 rounded">${atk.defPower}</span>` : ''}
                                                </div>
                                            </div>

                                            <div class="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                                                ${suggestionChipsHtml}
                                                <span class="font-mono font-bold text-slate-400 text-sm" title="Slot total: ${atk.cumulAfter}/20 pts">+${atk.points}</span>
                                            </div>
                                        </div>
                                    `;
                                    }

                                    const attackerColor = appState.currentView === 'attacks' ? 'text-cyan-300' : 'text-orange-300';
                                    const powerBg = appState.currentView === 'attacks' ? 'bg-cyan-950/40 text-cyan-300' : 'bg-orange-950/40 text-orange-300';
                                    const pointsColorClass = atk.isSuccessful ? 'text-emerald-400' : 'text-rose-500 font-black';

                                    return `
                                    <div onclick="openBattleModal('${atk.id}')" class="flex flex-col sm:flex-row justify-between items-start sm:items-center text-[10px] bg-slate-900 hover:bg-slate-850 hover:border-amber-500/40 px-3 py-2 rounded-lg border border-slate-800/80 gap-2 cursor-pointer transition group ${championHighlightClass}">
                                        <div class="flex items-center gap-2 flex-wrap">
                                            <span class="font-bold text-amber-300 bg-amber-950/40 border border-amber-600/30 px-1.5 py-0.5 rounded">S${atk.slot}</span>
                                            
                                            <div class="flex items-baseline gap-1">
                                                <span class="${attackerColor} font-semibold group-hover:underline">${atk.attacker}</span>
                                                ${atk.attPower ? `<span class="text-[11px] font-mono font-bold ${powerBg} px-1 rounded">${atk.attPower}</span>` : ''}
                                            </div>

                                            <span class="text-slate-500 font-bold">vs</span>

                                            <div class="flex items-baseline gap-1">
                                                <span class="text-slate-100 font-bold">${atk.defender}</span>
                                                ${atk.defPower ? `<span class="text-[11px] font-mono text-purple-300 font-bold bg-purple-950/40 px-1 rounded">${atk.defPower}</span>` : ''}
                                            </div>

                                            ${atk.timeOnly ? `<span class="text-slate-400 text-[8px] ml-auto sm:ml-1 font-mono bg-slate-800 px-1.5 py-0.5 rounded">[${atk.timeOnly}]</span>` : ''}
                                        </div>

                                        <div class="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                                            ${suggestionChipsHtml}
                                            <span class="font-mono font-bold ${pointsColorClass} text-sm" title="Slot total: ${atk.cumulAfter}/20 pts">+${atk.points}</span>
                                        </div>
                                    </div>
                                `;}).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg space-y-3">
                <div class="flex justify-between items-center border-b border-slate-800 pb-3">
                    <h3 class="text-sm font-bold text-cyan-400 flex items-center gap-2">
                        <span>💤</span> Inactive: ${ourClanName}
                    </h3>
                    <span class="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">${ourInactives.length} player(s)</span>
                </div>
                <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    ${ourInactives.length === 0 ? `<div class="text-xs text-emerald-400/80 italic py-2 text-center">No inactive players detected (everyone attacked)!</div>` :
                        ourInactives.map(p => `
                            <div class="flex justify-between items-center text-xs bg-slate-950 px-3 py-2 rounded-lg border border-slate-800/60">
                                <div class="flex items-center gap-2">
                                    <span class="text-slate-200 font-semibold">${p.name}</span>
                                </div>
                                <div class="flex items-center gap-3">
                                    <span class="text-[11px] text-slate-400">${p.clan}</span>
                                    <span class="text-[11px] font-mono text-amber-400 font-bold bg-amber-950/30 px-2 py-0.5 rounded">${p.daysInactive} days (${p.lastLogin})</span>
                                </div>
                            </div>
                        `).join('')}
                </div>
            </div>

            <div class="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg space-y-3">
                <div class="flex justify-between items-center border-b border-slate-800 pb-3">
                    <h3 class="text-sm font-bold text-orange-400 flex items-center gap-2">
                        <span>💤</span> Inactive: ${enemyName}
                    </h3>
                    <span class="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">${enemyInactives.length} player(s)</span>
                </div>
                <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    ${enemyInactives.length === 0 ? `<div class="text-xs text-emerald-400/80 italic py-2 text-center">No inactive players detected (everyone attacked)!</div>` :
                        enemyInactives.map(p => `
                            <div class="flex justify-between items-center text-xs bg-slate-950 px-3 py-2 rounded-lg border border-slate-800/60">
                                <div class="flex items-center gap-2">
                                    <span class="text-slate-200 font-semibold">${p.name}</span>
                                </div>
                                <div class="flex items-center gap-3">
                                    <span class="text-[11px] text-slate-400">${p.clan}</span>
                                    <span class="text-[11px] font-mono text-amber-400 font-bold bg-amber-950/30 px-2 py-0.5 rounded">${p.daysInactive} days (${p.lastLogin})</span>
                                </div>
                            </div>
                        `).join('')}
                </div>
            </div>
        </div>
    `;
}
