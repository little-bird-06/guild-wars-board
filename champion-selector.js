const CHAMPION_STORAGE_KEY = 'hw_selected_champion_id';

function getGuildChampionsList(membersMap) {
    if (!(membersMap instanceof Map)) return [];

    const byId = new Map();
    membersMap.forEach((member, mapKey) => {
        const id = String(member?.id ?? mapKey ?? '').trim();
        const name = String(member?.name || '').trim();
        if (id && name && !byId.has(id)) {
            byId.set(id, { id, name });
        }
    });

    return Array.from(byId.values()).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
}

function getSavedChampionId(championsList) {
    try {
        const savedId = String(localStorage.getItem(CHAMPION_STORAGE_KEY) || '').trim();
        if (!savedId) return '';
        if (Array.isArray(championsList) && championsList.some((c) => c.id === savedId)) {
            return savedId;
        }
        localStorage.removeItem(CHAMPION_STORAGE_KEY);
        return '';
    } catch (err) {
        console.warn("Erreur lecture champion ID localStorage :", err);
        return '';
    }
}

function getChampionNameById(championsList, championId) {
    const cleanId = String(championId || '').trim();
    if (!cleanId || !Array.isArray(championsList)) return '';
    const found = championsList.find((c) => c.id === cleanId);
    return found ? found.name : '';
}

function onChampionSelectChange(selectedId) {
    const cleanId = String(selectedId || '').trim();
    try {
        if (cleanId) {
            localStorage.setItem(CHAMPION_STORAGE_KEY, cleanId);
        } else {
            localStorage.removeItem(CHAMPION_STORAGE_KEY);
        }
    } catch (err) {
        console.warn("Erreur sauvegarde champion ID localStorage :", err);
    }

    if (typeof renderDashboard === 'function') {
        renderDashboard();
    }
}

function renderChampionSelectorHTML(sourceData, escapeFn = (s) => String(s)) {
    const champions = getGuildChampionsList(sourceData);
    const activeChampionId = getSavedChampionId(champions);

    const optionsHTML = champions
        .map((champ) => {
            const selectedAttr = champ.id === activeChampionId ? ' selected' : '';
            return `<option value="${escapeFn(champ.id)}"${selectedAttr}>${escapeFn(champ.name)}</option>`;
        })
        .join('');

    return `
        <div class="flex items-center gap-2">
            <label for="championSelect" class="text-xs text-slate-400 font-semibold">Champion:</label>
            <select
                id="championSelect"
                onchange="onChampionSelectChange(this.value)"
                class="text-xs bg-slate-950 hover:bg-slate-900 text-amber-300 border border-slate-700 rounded-lg px-3 py-1.5 font-semibold outline-none focus:border-amber-400 transition cursor-pointer"
                title="Select your champion to highlight previously beaten defenders"
            >
                <option value=""${!activeChampionId ? ' selected' : ''}>select your champion</option>
                ${optionsHTML}
            </select>
        </div>
    `;
}

function hasChampionBeatenDefender(championId, defenderId, battles, winPointsThreshold) {
    const cleanChampId = String(championId || '').trim();
    const cleanDefId = String(defenderId || '').trim();
    if (!cleanChampId || !cleanDefId || !Array.isArray(battles) || battles.length === 0) {
        return '';
    }

    const threshold = Number(winPointsThreshold);
    const minPts = Number.isNaN(threshold) ? 20 : threshold;

    let bestMatch = 'failed'; // failed, damaged, victory

    for (const battle of battles) {
        if (!battle || typeof battle !== 'object') continue;

        const attId = String(battle.attackerId || '').trim();
        const defId = String(battle.defenderId || '').trim();
        if (attId !== cleanChampId || defId !== cleanDefId) continue;

        const pts = Number(battle.points);
        if (Number.isNaN(pts) || pts < minPts) continue;

        if (pts >= 20) return 'victory';
        bestMatch = 'damaged';
    }

    return bestMatch;
}

function getChampionSlotHighlightClass(matchType) {
    if (matchType === 'victory') {
        return '!border-2 !border-emerald-400 !bg-emerald-900/50 ring-2 ring-inset ring-emerald-400/50 shadow-[inset_0_0_16px_rgba(16,185,129,0.45)] animate-pulse';
    }
    if (matchType === 'damaged') {
        return '!border-2 !border-white !bg-white/15 ring-2 ring-inset ring-white/50 shadow-[inset_0_0_16px_rgba(255,255,255,0.3)] animate-pulse';
    }
    return '';
}
