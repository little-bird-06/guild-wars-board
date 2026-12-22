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
// 1. Grouper les lignes entrantes par semaine (weekId) en se basant sur leur date
let rowsByWeek = {};
incomingRows.forEach(row => {
    let dateTime = row['date time'] || row['date'] || '';
    let wk = getWeekKeyFromDateString(dateTime);
    if (wk) {
        if (!rowsByWeek[wk]) rowsByWeek[wk] = [];
        rowsByWeek[wk].push(row);
    }
});

let weeksToUpdate = Object.keys(rowsByWeek);
if (weeksToUpdate.length === 0) {
    alert("No valid date found in clipboard data to sort by week.");
    if (statusEl) statusEl.innerText = 'Database ready';
    return;
}

// 2. Mettre à jour chaque semaine concernée dans Firestore
for (let wk of weeksToUpdate) {
    let newRowsForThisWeek = rowsByWeek[wk];
    let docRef = db.collection("wars").doc(MY_GUILD_ID).collection("weeks").doc(wk);

    // On récupère le document existant de la semaine
    let docSnap = await docRef.get();
    let existingData = docSnap.exists ? docSnap.data() : { weekId: wk, wars: {}, heroes: [], titans: [] };

    let targetField = type === 'hero' ? 'heroes' : 'titans';
    let existingRows = existingData[targetField] || [];

    // Fusion propre (gère le chevauchement d'import)
    let mergedRows = mergeUniqueRows(existingRows, newRowsForThisWeek);

    // Enregistrement dans Firestore
    await docRef.set({
        weekId: wk,
        [targetField]: mergedRows
    }, { merge: true });
}

console.log(`✅ Batailles de ${type} synchronisées avec Firestore pour ${weeksToUpdate.length} semaine(s).`);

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
    logEl.innerText = `✅ ${type.toUpperCase()} battles saved to the Cloud`;
}

if (statusEl) statusEl.innerText = '✅ Cloud import successful';
alert(`🎉 ${type} battles imported and saved to the Cloud successfully!`);

} catch (err) {
console.error("❌ Erreur lors de l'import CSV Cloud :", err);
alert("Error saving battles: " + err.message);
if (statusEl) statusEl.innerText = '❌ CSV import error';
}
}

function mergeUniqueRows(existingRows, newRows) {
const uniqueMap = new Map();

// 1. On charge l'historique existant
existingRows.forEach(row => {
const key = `${row['attacker id'] || ''}_${row['defender id'] || ''}_${row['date time'] || ''}_${row['points'] || ''}`;
uniqueMap.set(key, row);
});

// 2. On fusionne les nouvelles lignes (déjà sanitisées en amont)
newRows.forEach(row => {
const key = `${row['attacker id'] || ''}_${row['defender id'] || ''}_${row['date time'] || ''}_${row['points'] || ''}`;
uniqueMap.set(key, row);
});

// 3. On retourne le tableau combiné et dédupliqué
return Array.from(uniqueMap.values());
}


// --- NORMALISATION DES HISTORIQUES CSV EN STRUCTURE UNIFIÉE (ORDRE DE RÉFÉRENCE JSON) ---
