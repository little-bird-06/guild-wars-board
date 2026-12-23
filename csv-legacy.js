// csv-legacy.js - Fonctions liées aux données CSV (export, parsing et conversion vers la structure unifiée)

function parseTeamString(rawStr, isAttacker, isTitanTeam = false) {
    if (!rawStr || typeof rawStr !== 'string') {
        return { pet: { name: '###', power: '' }, heroes: Array(5).fill({ name: '###', power: '' }) };
    }

    let parts = rawStr.trim().split(/\s+/).filter(s => s.length > 0);
    let petRaw = '###';
    let heroesRaw = [];

    if (isTitanTeam) {
        heroesRaw = parts.slice(0, 5);
    } else {
        if (isAttacker) {
            if (parts.length > 0) petRaw = parts[0];
            heroesRaw = parts.slice(1, 6);
        } else {
            heroesRaw = parts.slice(0, 5);
            if (parts.length >= 6) {
                petRaw = parts[5];
            }
        }
    }

    while (heroesRaw.length < 5) {
        heroesRaw.push('###');
    }

    function formatItem(itemStr) {
        if (!itemStr || itemStr === '###') return { name: '###', power: '' };
        let match = itemStr.match(/^(.+?)\((.+?)\)$/);
        if (match) {
            return { name: match[1].trim(), power: match[2].trim() };
        }
        return { name: itemStr, power: '' };
    }

    return {
        pet: formatItem(petRaw),
        heroes: heroesRaw.map(formatItem)
    };
}

function parseIndividualPets(petsRawStr) {
    if (!petsRawStr || typeof petsRawStr !== 'string') {
        return Array(5).fill({ name: '###' });
    }
    let parts = petsRawStr.trim().split(/\s+/).filter(s => s.length > 0);
    while (parts.length < 5) {
        parts.push('###');
    }
    return parts.slice(0, 5).map(itemStr => {
        if (!itemStr || itemStr === '###') return { name: '###' };
        let namePart = itemStr.split('(')[0].trim();
        let shortName = namePart.slice(0, 3);
        return { name: shortName, raw: itemStr };
    });
}


function exportCSV(type) {
    const rows = type === 'hero' ? appState.heroes : appState.titans;
    const label = type === 'hero' ? 'heros' : 'titans';
    if (!rows || rows.length === 0) return false;

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", url);
    downloadAnchor.setAttribute("download", `database_batailles_${label}_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    return true;
}

function exportAllBattlesCSV() {
    const hasHeroes = appState.heroes && appState.heroes.length > 0;
    const hasTitans = appState.titans && appState.titans.length > 0;
    if (!hasHeroes && !hasTitans) {
        alert("No battle data in database to export.");
        return;
    }
    if (hasHeroes) exportCSV('hero');
    if (hasTitans) {
        setTimeout(() => { exportCSV('titan'); }, 300);
    }
}


function parseCsvIntPower(val) {
    if (val == null || val === '') return 0;
    if (typeof val === 'number') {
        return Number.isFinite(val) && val > 0 ? Math.trunc(val) : 0;
    }
    const cleaned = String(val).trim().toLowerCase().replace(/\s+/g, '').replace(/k$/, '');
    const num = parseInt(cleaned, 10);
    return !Number.isNaN(num) && num > 0 ? num : 0;
}

function parseCsvTeamPower(val) {
    if (val == null || val === '') return 0;
    if (typeof val === 'number') {
        return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    }
    const str = String(val).trim().toLowerCase().replace(/\s+/g, '');
    const match = str.match(/^([\d.,]+)([kmb])?$/);
    if (!match) {
        const digits = Number(str.replace(/[^\d.-]/g, ''));
        return Number.isFinite(digits) && digits > 0 ? Math.round(digits) : 0;
    }
    let num = parseFloat(match[1].replace(/,/g, ''));
    if (Number.isNaN(num) || num <= 0) return 0;
    if (match[2] === 'k') num *= 1_000;
    else if (match[2] === 'm') num *= 1_000_000;
    else if (match[2] === 'b') num *= 1_000_000_000;
    return Math.round(num);
}

function parseDateTimeToIso(dateTimeStr) {
    if (!dateTimeStr) return '';
    const raw = String(dateTimeStr).trim();

    // Déjà au format ISO (YYYY-MM-DD ou YYYY-MM-DD HH:MM...)
    const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{2}:\d{2}))?/);
    if (isoMatch) {
        return isoMatch[2] ? `${isoMatch[1]} ${isoMatch[2]}` : isoMatch[1];
    }

    // Format avec année explicite (DD/MM/YYYY HH:MM ou DD-MM-YYYY)
    const fullMatch = raw.match(/(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{2}:\d{2}))?/);
    if (fullMatch) {
        const [, day, month, year, time] = fullMatch;
        return time ? `${year}-${month}-${day} ${time}` : `${year}-${month}-${day}`;
    }

    // Format legacy sans année (DD/MM HH:MM ou DD-MM) -> année de référence 2026
    const shortMatch = raw.match(/(\d{2})[-/](\d{2})(?:\s+(\d{2}:\d{2}))?/);
    if (shortMatch) {
        const [, day, month, time] = shortMatch;
        return time ? `2026-${month}-${day} ${time}` : `2026-${month}-${day}`;
    }

    return '';
}

function convertDateTimeToSortKey(dateTimeStr) {
    const iso = parseDateTimeToIso(dateTimeStr);
    if (!iso) return 0;
    const digits = iso.replace(/[^\d]/g, '').padEnd(12, '0').slice(0, 12);
    const num = parseInt(digits, 10);
    return Number.isNaN(num) ? 0 : num;
}

function normalizeCsvTeam(rawStr, isAttacker, kind, explicitPowerRaw = null, individualPetsRaw = '', totemRaw = '', totemDescRaw = '') {
    const cleanKind = kind === 'titan' ? 'titan' : 'hero';
    const parsed = parseTeamString(rawStr, isAttacker, cleanKind === 'titan');

    // Ordre de référence JSON : héros/titans dans l'ordre d'attaque, pet d'équipe en dernier.
    // - Pour "att team" (isAttacker = true) : on extrait le pet puis on garde les héros dans le même ordre.
    // - Pour "team" (isAttacker = false) : on inverse l'ordre des héros (et on garde le pet en dernier).
    let orderedUnits = [...parsed.heroes];
    if (!isAttacker) {
        orderedUnits.reverse();
    }

    let orderedIndPets = [];
    if (cleanKind === 'hero' && individualPetsRaw) {
        orderedIndPets = parseIndividualPets(individualPetsRaw);
        if (!isAttacker) {
            orderedIndPets.reverse();
        }
    }

    const members = [];
    const powers = {};
    const indPets = {};

    orderedUnits.forEach((item, idx) => {
        if (!item || !item.name || item.name === '###') return;
        const unitId = resolveUnitId(item.name, cleanKind);
        if (unitId === null) return;

        members.push(unitId);
        if (item.power) {
            powers[unitId] = parseCsvIntPower(item.power);
        }

        if (cleanKind === 'hero' && orderedIndPets[idx]) {
            const petInfo = orderedIndPets[idx];
            if (petInfo && petInfo.name && petInfo.name !== '###') {
                const rawCandidate = petInfo.raw
                    ? String(petInfo.raw).split('(')[0].trim()
                    : String(petInfo.name).trim();
                const indPetId = resolveUnitId(rawCandidate, 'pet') ?? resolveUnitId(petInfo.name, 'pet');
                if (indPetId !== null) {
                    indPets[unitId] = indPetId;
                }
            }
        }
    });

    // Le familier d'équipe est toujours ajouté en dernier dans l'ordre de référence JSON
    if (cleanKind === 'hero' && parsed.pet && parsed.pet.name && parsed.pet.name !== '###') {
        const petId = resolveUnitId(parsed.pet.name, 'pet');
        if (petId !== null) {
            members.push(petId);
            if (parsed.pet.power) {
                powers[petId] = parseCsvIntPower(parsed.pet.power);
            }
        }
    }

    const sortedKey = [...members].sort((a, b) => a - b).join(',');

    return {
        kind: cleanKind,
        members,
        powers,
        power: parseCsvTeamPower(explicitPowerRaw),
        indPets,
        totem: String(totemRaw || '').trim(),
        totemDesc: String(totemDescRaw || '').trim(),
        key: sortedKey
    };
}

function normalizeCsvBattleRow(row, kind) {
    const cleanKind = kind === 'titan' ? 'titan' : 'hero';
    const rawDateTime = String(row['date time'] || row['date'] || '').trim();
    const dateTime = parseDateTimeToIso(rawDateTime) || rawDateTime;
    const ptsRaw = parseInt(row['points'] ?? 0, 10);

    return {
        kind: cleanKind,
        attackerId: String(row['attacker id'] || '').trim(),
        defenderId: String(row['defender id'] || '').trim(),
        attackerName: String(row['att name'] || row['attacker name'] || row['attacker id'] || 'Unknown').trim(),
        defenderName: String(row['def name'] || row['defender id'] || 'Unknown').trim(),
        dateTime,
        sortKey: convertDateTimeToSortKey(dateTime),
        points: Number.isNaN(ptsRaw) ? 0 : ptsRaw,
        attTeam: normalizeCsvTeam(
            row['att team'] || row['attacker team'] || '',
            true,
            cleanKind,
            row['att power'] || row['attacker power'] || row['power'] || null,
            row['attacker pet'] || row['att pet'] || row['attacker pets'] || '',
            row['A flag/totem'] || row['att totem'] || '',
            row['A flag desc/Totem skills'] || row['att totem skills'] || ''
        ),
        defTeam: normalizeCsvTeam(
            row['team'] || row['defender team'] || row['target team'] || '',
            false,
            cleanKind,
            row['def power'] || row['defender power'] || row['target power'] || null,
            row['defender pet'] || row['def pet'] || row['defender pets'] || '',
            row['D flag/totem'] || row['def totem'] || '',
            row['D flag desc/Totem skills'] || row['def totem skills'] || ''
        )
    };
}

function buildNormalizedBattlesInMemory() {
    appState.heroBattles = Array.isArray(appState.heroes)
        ? appState.heroes.map(r => normalizeCsvBattleRow(r, 'hero'))
        : [];
    appState.titanBattles = Array.isArray(appState.titans)
        ? appState.titans.map(r => normalizeCsvBattleRow(r, 'titan'))
        : [];
}
