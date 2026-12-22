// history.js - Historique des combats et modale de détail (100% structure unifiée)

function isBattleFromAttackingGuild(battle, attackingMembersMap) {
    if (!(attackingMembersMap instanceof Map) || attackingMembersMap.size === 0) {
        return false;
    }
    const attId = String(battle?.attackerId || '').trim();
    if (attId && attackingMembersMap.has(attId)) {
        return true;
    }
    const attName = String(battle?.attackerName || '').trim().toLowerCase();
    if (!attName) return false;

    for (const member of attackingMembersMap.values()) {
        if (member.name && member.name.toLowerCase() === attName) {
            return true;
        }
    }
    return false;
}

function getDefenderAttacksHistory(defId, isTitan, viewMode = appState.currentView) {
    const cleanDefId = String(defId || '').trim();
    if (!cleanDefId) return [];

    const ctx = appState.activeWarContext || {};
    // En mode 'attacks', les attaquants doivent appartenir à notre guilde ; en mode 'defenses', à la guilde adverse
    const attackingMembersMap = (viewMode === 'defenses') ? ctx.enemyMembersMap : ctx.ourMembersMap;

    const targetIsTitan = Boolean(isTitan);
    const battles = targetIsTitan
        ? (Array.isArray(appState.titanBattles) ? appState.titanBattles : [])
        : (Array.isArray(appState.heroBattles) ? appState.heroBattles : []);

    const history = [];
    for (const b of battles) {
        if (!b || String(b.defenderId || '').trim() !== cleanDefId) continue;
        if (!isBattleFromAttackingGuild(b, attackingMembersMap)) continue;

        const dateTime = String(b.dateTime || '').trim();
        let datePart = '--/--';
        const matchDate = dateTime.match(/(\d{2})[-/](\d{2})/);
        if (matchDate) {
            datePart = `${matchDate[1]}/${matchDate[2]}`;
        }

        history.push({
            date: datePart,
            attackerName: b.attackerName || 'Unknown',
            defenderName: b.defenderName || 'Unknown',
            points: Number(b.points ?? 0),
            dateTimeFull: dateTime,
            sortKey: Number(b.sortKey || 0),
            attTeam: b.attTeam || null,
            defTeam: b.defTeam || null
        });
    }

    // Tri du plus récent au plus ancien
    history.sort((a, b) => b.sortKey - a.sortKey || b.dateTimeFull.localeCompare(a.dateTimeFull));
    return history;
}

window._activeBattlesMap = new Map();
window._currentBattleModalContext = null;

function openBattleModal(battleId) {
    const b = window._activeBattlesMap.get(battleId);
    if (!b || b.isEmptySlot || !b.defId) return;

    window._currentBattleModalContext = {
        battleId: battleId,
        isTitan: b.type === 'Titan',
        defId: b.defId,
        viewMode: appState.currentView
    };

    renderBattleModalContent(b);
    document.getElementById('battleModal').classList.remove('hidden');
}

function getNormalizedDefenseTeamForSlot(slotNum, viewMode = appState.currentView) {
    const sNum = Number(slotNum);
    const defensesMap = viewMode === 'defenses' ? appState.ourDefenses : appState.enemyDefenses;
    const slotDef = defensesMap && defensesMap[sNum] ? defensesMap[sNum] : null;
    if (!slotDef || !Array.isArray(slotDef.teams)) return null;
    const firstTeam = slotDef.teams.find(t => t && !t.isEmpty && Array.isArray(t.members) && t.members.length > 0);
    return firstTeam ? { slotDef, team: firstTeam } : null;
}

function renderBattleModalContent(b) {
    const contentEl = document.getElementById('battleModalContent');
    const isTitan = b.type === 'Titan';

    let datePart = '--/--';
    let timePart = b.timeOnly || '--:--';
    if (b.dateTimeFull) {
        const matchDate = b.dateTimeFull.match(/(\d{2})[-/](\d{2})/);
        if (matchDate) datePart = `${matchDate[1]}/${matchDate[2]}`;
    } else if (b.isUnattackedSlot && appState.activeKey && appState.wars[appState.activeKey]) {
        const warDateObj = extractDateForWar(appState.activeKey, appState.wars[appState.activeKey]);
        if (warDateObj && warDateObj.shortDate && warDateObj.shortDate !== '--/--') {
            datePart = warDateObj.shortDate;
        }
    }

    const pointsColorClass = b.isSuccessful ? 'text-emerald-400' : 'text-rose-500';
    const viewMode = window._currentBattleModalContext?.viewMode || appState.currentView;
    const defenderAttacksHistory = getDefenderAttacksHistory(b.defId, isTitan, viewMode);

    function renderHistorySelect(historyList) {
        if (!historyList || historyList.length === 0) {
            return `<select class="w-full text-[11px] bg-slate-900 text-slate-400 border border-slate-800 rounded px-2 py-1 outline-none mt-2 cursor-not-allowed" disabled>
                <option>No attack history</option>
            </select>`;
        }

        const optionsHTML = historyList.map((h, idx) => {
            const isSelected = (h.dateTimeFull === b.dateTimeFull && h.attackerName === b.attacker && String(h.points) === String(b.points)) ? 'selected' : '';
            return `<option value="${idx}"${isSelected}>${escapeHtml(h.dateTimeFull)} - ${escapeHtml(h.attackerName)} (+${h.points} pts)</option>`;
        }).join('');

        return `
            <select onchange="onSelectHistoryBattle(this.value)" class="w-full text-[11px] bg-slate-900 text-slate-200 border border-slate-800 rounded px-2 py-1 outline-none mt-2 focus:border-amber-500/50 cursor-pointer">
                <option value="" selected>History (${historyList.length} attack(s))...</option>
                ${optionsHTML}
            </select>
        `;
    }

    const defenseEntry = b.isUnattackedSlot ? getNormalizedDefenseTeamForSlot(b.slot, viewMode) : null;
    const defenseTeamGridHTML = defenseEntry
        ? renderNormalizedTeamGrid(defenseEntry.team, false)
        : `<span class="text-slate-500 italic">Defense lineup unavailable</span>`;
    const defensePowerLabel = defenseEntry && defenseEntry.team.power
        ? formatPower(defenseEntry.team.power)
        : (b.defPower || '0');

    let topBlockHTML = '';
    if (b.isUnattackedSlot) {
        topBlockHTML = `
        <!-- 1. BLOC HAUT : Slot non attaqué -> défense actuelle du JSON sur la partie droite -->
        <div class="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-amber-500/30 gap-4 overflow-x-auto text-xs">
            <div class="flex flex-col items-center justify-center min-w-[70px] border-r border-slate-800 pr-4">
                <span class="font-mono font-bold text-amber-300 text-sm">${datePart}</span>
                <span class="font-mono text-slate-400 text-xs">${timePart}</span>
            </div>

            <div class="flex flex-col space-y-1 flex-1 items-center justify-center text-slate-500 italic">
                No attacker
            </div>

            <span class="text-slate-600 font-bold text-sm px-2">VS</span>

            <div class="flex flex-col space-y-1 flex-1">
                <div class="flex items-center gap-2 text-[11px] px-1">
                    <span class="font-bold text-orange-400 truncate max-w-[180px]">${escapeHtml(b.defender)}</span>
                    <span class="font-mono text-purple-300 font-bold bg-purple-950/60 border border-purple-800/50 px-2 py-0.5 rounded shadow-sm">${defensePowerLabel}</span>
                </div>
                ${defenseTeamGridHTML}
            </div>

            <div class="flex items-center justify-center min-w-[70px] border-l border-slate-800 pl-4">
                <span class="font-mono font-black text-xl text-slate-400">+${b.points}</span>
            </div>
        </div>
        `;
    } else {
        topBlockHTML = `
        <!-- 1. BLOC HAUT : Le combat de référence du slot -->
        <div class="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-slate-800 gap-4 overflow-x-auto text-xs">
            <div class="flex flex-col items-center justify-center min-w-[70px] border-r border-slate-800 pr-4">
                <span class="font-mono font-bold text-slate-200 text-sm">${datePart}</span>
                <span class="font-mono text-slate-400 text-xs">${timePart}</span>
            </div>

            <div class="flex flex-col space-y-1 flex-1">
                <div class="flex items-center gap-2 text-[11px] px-1">
                    <span class="font-bold text-cyan-400 truncate max-w-[180px]">${escapeHtml(b.attacker)}</span>
                    <span class="font-mono text-cyan-300 font-bold bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded shadow-sm">${b.attPower || '0'}</span>
                </div>
                ${b.attTeam ? renderNormalizedTeamGrid(b.attTeam, true) : `<span class="text-slate-500 italic">Attacker lineup unavailable</span>`}
            </div>

            <span class="text-slate-600 font-bold text-sm px-2">VS</span>

            <div class="flex flex-col space-y-1 flex-1">
                <div class="flex items-center gap-2 text-[11px] px-1">
                    <span class="font-bold text-orange-400 truncate max-w-[180px]">${escapeHtml(b.defender)}</span>
                    <span class="font-mono text-purple-300 font-bold bg-purple-950/60 border border-purple-800/50 px-2 py-0.5 rounded shadow-sm">${b.defPower || '0'}</span>
                </div>
                ${b.defTeam ? renderNormalizedTeamGrid(b.defTeam, false) : `<span class="text-slate-500 italic">Defender lineup unavailable</span>`}
            </div>

            <div class="flex items-center justify-center min-w-[70px] border-l border-slate-800 pl-4">
                <span class="font-mono font-black text-xl ${pointsColorClass}">+${b.points}</span>
            </div>
        </div>
        `;
    }

    // Structure en 3 blocs verticaux distincts et en pleine largeur
    contentEl.innerHTML = `
        ${topBlockHTML}

        <!-- 2. BLOC CENTRE : Le sélecteur d'historique ajusté au contenu -->
        <div class="flex items-center gap-3 w-full">
            <span class="text-xs font-bold text-slate-300 uppercase tracking-wider whitespace-nowrap mt-2">Battles log</span>
            ${renderHistorySelect(defenderAttacksHistory)}
        </div>

        <!-- 3. BLOC BAS : Le conteneur de comparaison en pleine largeur -->
        <div id="comparisonContainer" class="w-full"></div>
    `;

    if (b.isUnattackedSlot && defenderAttacksHistory.length > 0) {
        const selectEl = contentEl.querySelector('select[onchange^="onSelectHistoryBattle"]');
        if (selectEl) selectEl.value = "0";
        onSelectHistoryBattle("0");
    }
}

function onSelectHistoryBattle(indexStr) {
    const idx = parseInt(indexStr, 10);
    const container = document.getElementById('comparisonContainer');
    if (!container || isNaN(idx) || !window._currentBattleModalContext) return;

    const ctx = window._currentBattleModalContext;
    const historyList = getDefenderAttacksHistory(ctx.defId, ctx.isTitan, ctx.viewMode);
    const selectedItem = historyList[idx];

    if (!selectedItem) {
        container.innerHTML = '';
        return;
    }

    const dateTime = selectedItem.dateTimeFull || '';
    const pts = Number(selectedItem.points ?? 0);

    let datePart = selectedItem.date || '--/--';
    let timePart = '--:--';
    if (dateTime) {
        const matchTime = dateTime.match(/(\d{2}:\d{2})/);
        if (matchTime) timePart = matchTime[1];
    }

    const pointsColorClass = 'text-white';
    const attPower = formatPower(selectedItem.attTeam?.power || 0);
    const defPower = formatPower(selectedItem.defTeam?.power || 0);
    const attackerName = selectedItem.attackerName || 'Unknown';
    const defenderName = selectedItem.defenderName || 'Unknown';

    // Utilisation du même design en pleine largeur que la boîte principale, avec une bordure ambrée distinctive
    container.innerHTML = `
        <div class="bg-slate-950/90 border border-amber-500/40 p-4 rounded-xl space-y-3 shadow-xl">
            <div class="flex items-center justify-between gap-4 overflow-x-auto text-xs">
                <div class="flex flex-col items-center justify-center min-w-[70px] border-r border-slate-800 pr-4">
                    <span class="font-mono font-bold text-amber-300 text-sm">${datePart}</span>
                    <span class="font-mono text-slate-400 text-xs">${timePart}</span>
                </div>

                <div class="flex flex-col space-y-1 flex-1">
                    <div class="flex items-center gap-2 text-[11px] px-1">
                        <span class="font-bold text-cyan-400 truncate max-w-[180px]">${escapeHtml(attackerName)}</span>
                        <span class="font-mono text-cyan-300 font-bold bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded shadow-sm">${attPower}</span>
                    </div>
                    ${selectedItem.attTeam ? renderNormalizedTeamGrid(selectedItem.attTeam, true) : `<span class="text-slate-500 italic">Attacker lineup unavailable</span>`}
                </div>

                <span class="text-slate-600 font-bold text-sm px-2">VS</span>

                <div class="flex flex-col space-y-1 flex-1">
                    <div class="flex items-center gap-2 text-[11px] px-1">
                        <span class="font-bold text-orange-400 truncate max-w-[180px]">${escapeHtml(defenderName)}</span>
                        <span class="font-mono text-purple-300 font-bold bg-purple-950/60 border border-purple-800/50 px-2 py-0.5 rounded shadow-sm">${defPower}</span>
                    </div>
                    ${selectedItem.defTeam ? renderNormalizedTeamGrid(selectedItem.defTeam, false) : `<span class="text-slate-500 italic">Defender lineup unavailable</span>`}
                </div>

                <div class="flex items-center justify-center min-w-[70px] border-l border-slate-800 pl-4">
                    <span class="font-mono font-black text-xl ${pointsColorClass}">+${pts}</span>
                </div>
            </div>
        </div>
    `;
}

function closeBattleModal() {
    document.getElementById('battleModal').classList.add('hidden');
    window._currentBattleModalContext = null;
}
