// clipboard.js - Import intelligent de batailles CSV depuis le presse-papiers

function incrementOneMinute(dateTimeStr) {
    if (!dateTimeStr) return dateTimeStr;
    let parts = dateTimeStr.split(' ');
    if (parts.length < 2) return dateTimeStr;

    let datePart = parts[0];
    let timeSubParts = parts[1].split(':');
    if (timeSubParts.length < 2) return dateTimeStr;

    let hours = parseInt(timeSubParts[0], 10);
    let minutes = parseInt(timeSubParts[1], 10);

    minutes += 1;
    if (minutes >= 60) {
        minutes = 0;
        hours = (hours + 1) % 24;
    }

    let newTimePart = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    return `${datePart} ${newTimePart}`;
}

// utilitaire clipboard pour traiter un faux doublon (cad 2 attaques dans la meme minute contre le meme adversaire)
function sanitizeRows(rows) {
    let seenKeys = new Set();

    rows.forEach(row => {
        let key = `${row['attacker id'] || ''}_${row['defender id'] || ''}_${row['date time'] || ''}_${row['points'] || ''}`;

        while (seenKeys.has(key)) {
            row['date time'] = incrementOneMinute(row['date time']);
            key = `${row['attacker id'] || ''}_${row['defender id'] || ''}_${row['date time'] || ''}_${row['points'] || ''}`;
        }

        seenKeys.add(key);
    });

    return rows;
}

// Déduit l'année d'une date CSV (DD/MM ou DD-MM) :
// si (mois, jour) <= aujourd'hui -> année courante, sinon année précédente (ex: décembre collé en janvier).
function resolveYearForCsvDate(day, month, now = new Date()) {
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const currentDay = now.getDate();

    const battleMd = month * 100 + day;
    const todayMd = currentMonth * 100 + currentDay;

    return battleMd <= todayMd ? currentYear : currentYear - 1;
}

function enrichCsvRowDateWithYear(row, now = new Date()) {
    const raw = String(row['date time'] || row['date'] || '').trim();
    if (!raw) return row;

    // Déjà ISO (YYYY-MM-DD...)
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
        return row;
    }

    // Année déjà explicite (DD/MM/YYYY...)
    const fullMatch = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(.*))?$/);
    if (fullMatch) {
        const [, day, month, year, timePart] = fullMatch;
        row['date time'] = timePart ? `${year}-${month}-${day} ${timePart}` : `${year}-${month}-${day}`;
        return row;
    }

    // Format sans année (DD/MM HH:MM ou DD-MM)
    const shortMatch = raw.match(/^(\d{2})[-/](\d{2})(?:\s+(.*))?$/);
    if (shortMatch) {
        const dayNum = parseInt(shortMatch[1], 10);
        const monthNum = parseInt(shortMatch[2], 10);
        const year = resolveYearForCsvDate(dayNum, monthNum, now);
        const dayStr = String(dayNum).padStart(2, '0');
        const monthStr = String(monthNum).padStart(2, '0');
        const timePart = shortMatch[3] ? ` ${shortMatch[3].trim()}` : '';
        row['date time'] = `${year}-${monthStr}-${dayStr}${timePart}`;
    }

    return row;
}

function getIsoWeekKey(dateTimeStr) {
    const match = String(dateTimeStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;

    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);

    const dateObj = new Date(Date.UTC(year, month - 1, day));
    const oneJan = new Date(Date.UTC(year, 0, 1));
    const weekNum = Math.ceil((((dateObj - oneJan) / 86400000) + oneJan.getUTCDay() + 1) / 7);
    return `${year}${String(weekNum).padStart(2, '0')}`;
}

function buildUnifiedBattleMergeKey(battle) {
    const kind = String(battle?.kind || '').trim();
    const attId = String(battle?.attackerId || '').trim();
    const defId = String(battle?.defenderId || '').trim();
    const dateTime = String(battle?.dateTime || '').trim();
    const points = Number(battle?.points ?? 0);
    return `${kind}|${attId}|${defId}|${dateTime}|${points}`;
}

function mergeUnifiedBattles(existingBattles, incomingBattles) {
    const map = new Map();

    if (Array.isArray(existingBattles)) {
        for (const b of existingBattles) {
            if (!b) continue;
            map.set(buildUnifiedBattleMergeKey(b), b);
        }
    }

    let added = 0;
    if (Array.isArray(incomingBattles)) {
        for (const b of incomingBattles) {
            if (!b) continue;
            const key = buildUnifiedBattleMergeKey(b);
            if (!map.has(key)) {
                added++;
            }
            map.set(key, b);
        }
    }

    return { merged: Array.from(map.values()), added };
}

// handler function when admin clicks on PASTE button (import CSV battles from clipboard)
async function importSmartClipboard() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
        alert("Your browser does not allow automatic clipboard access.");
        return;
    }
    try {
        const text = await navigator.clipboard.readText();
        if (!text || text.trim().length === 0) {
            alert("The clipboard is empty.");
            return;
        }
        processSmartClipboard(text);
    } catch (err) {
        alert("Unable to read clipboard: " + err.message);
    }
}

// check data in clipboard to identify data (hero or titan battles)
function processSmartClipboard(csvText) {
    Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: function(results) {
            let rows = results.data;

            // 1. On nettoie/sanitize les faux doublons du clipboard via notre fonction dédiée
            rows = sanitizeRows(rows);

            // 2. On identifie s'il s'agit de héros ou de titans
            const hasPetsData = rows.some(row => {
                const attPet = row['attacker pet'] || row['att pet'] || row['attacker pets'] || '';
                const defPet = row['defender pet'] || row['def pet'] || row['defender pets'] || '';
                return String(attPet).trim().length > 0 || String(defPet).trim().length > 0;
            });

            let targetType = hasPetsData ? 'hero' : 'titan';

            // 3. On envoie le tout à la suite
            processCSVTextParsed(rows, targetType);
        },
        error: function(err) {
            alert("CSV detection error: " + err.message);
        }
    });
}

async function processCSVTextParsed(incomingRows, type) {
    const statusEl = document.getElementById('globalStatus');
    if (statusEl) statusEl.innerText = `Importing ${type} battles to the Cloud...`;

    try {
        if (typeof normalizeCsvBattleRow !== 'function') {
            throw new Error("normalizeCsvBattleRow is not available (check csv-legacy.js loading order).");
        }

        const now = new Date();
        // 1. Enrichir l'année, normaliser en structure unifiée et grouper par weekId
        const battlesByWeek = {};
        let skippedCount = 0;

        incomingRows.forEach(row => {
            enrichCsvRowDateWithYear(row, now);
            const battle = normalizeCsvBattleRow(row, type);
            const wk = getIsoWeekKey(battle.dateTime);
            if (!wk) {
                skippedCount++;
                console.warn("⚠️ [Clipboard] Ligne ignorée (date ISO invalide) :", row);
                return;
            }
            if (!battlesByWeek[wk]) battlesByWeek[wk] = [];
            battlesByWeek[wk].push(battle);
        });

        const weeksToUpdate = Object.keys(battlesByWeek).sort();
        if (weeksToUpdate.length === 0) {
            alert("No valid date found in clipboard data to sort by week.");
            if (statusEl) statusEl.innerText = 'Database ready';
            return;
        }

        const targetField = type === 'hero' ? 'heroBattles' : 'titanBattles';
        let totalAdded = 0;

        // 2. Merger dans Firestore semaine par semaine (sans toucher aux champs CSV legacy)
        for (const wk of weeksToUpdate) {
            const incomingForWeek = battlesByWeek[wk];
            const docRef = db.collection("wars").doc(MY_GUILD_ID).collection("weeks").doc(wk);

            const docSnap = await docRef.get();
            const existingData = docSnap.exists ? (docSnap.data() || {}) : { weekId: wk };
            const existingBattles = Array.isArray(existingData[targetField]) ? existingData[targetField] : [];

            const { merged, added } = mergeUnifiedBattles(existingBattles, incomingForWeek);
            totalAdded += added;

            await docRef.set({
                weekId: wk,
                [targetField]: merged
            }, { merge: true });

            console.log(`✅ [Clipboard ${wk}] ${targetField}: ${existingBattles.length} -> ${merged.length} (+${added} mergés)`);
        }

        console.log(`✅ Batailles de ${type} synchronisées avec Firestore pour ${weeksToUpdate.length} semaine(s) (+${totalAdded} ajoutés, ${skippedCount} ignorée(s)).`);

        // 3. Rechargement propre de l'application
        if (typeof reloadApplication === 'function') {
            await reloadApplication();
        } else {
            await loadFromCloud(MAX_HISTORY_WEEKS);
            if (typeof updateNavigationUI === 'function') updateNavigationUI();
            if (typeof updateDatabaseUI === 'function') updateDatabaseUI();
            if (typeof renderDashboard === 'function') renderDashboard();
        }

        const logEl = document.getElementById('smartImportLog');
        if (logEl) {
            logEl.innerText = `✅ ${type.toUpperCase()} battles merged (+${totalAdded})`;
        }

        if (statusEl) statusEl.innerText = '✅ Cloud import successful';
        alert(`🎉 ${type} battles imported and merged (+${totalAdded}) successfully!`);
    } catch (err) {
        console.error("❌ Erreur lors de l'import CSV Cloud :", err);
        alert("Error saving battles: " + err.message);
        if (statusEl) statusEl.innerText = '❌ CSV import error';
    }
}
