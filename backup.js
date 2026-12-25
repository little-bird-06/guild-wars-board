/**
 * backup.js — Sauvegarde (export) et restauration (import) optimisées document par document (semaine par semaine).
 * Format unifié v3.0 : wars, heroBattles, titanBattles (sans CSV legacy heroes/titans).
 *
 * Dépendances globales attendues depuis index.html :
 *   - db (firebase.firestore())
 *   - MY_GUILD_ID (string)
 *   - reloadApplication() (async function)
 */

const BACKUP_VERSION = "3.0";

function extractWeekIdFromBattle(battle) {
    if (!battle || typeof battle !== 'object') return null;

    const rawDate = battle.dateTime || battle.date || '';
    const match = String(rawDate).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;

    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);

    const dateObj = new Date(Date.UTC(year, month - 1, day));
    const oneJan = new Date(Date.UTC(year, 0, 1));
    const weekNum = Math.ceil((((dateObj - oneJan) / 86400000) + oneJan.getUTCDay() + 1) / 7);
    return `${year}${String(weekNum).padStart(2, '0')}`;
}

/**
 * Exporte l'intégralité de la base Firestore semaine par semaine dans un fichier JSON,
 * SANS vider ni modifier appState en mémoire et SANS recharger les 8 semaines ensuite.
 */
async function exportGlobalBackup() {
    const statusEl = document.getElementById('globalStatus');
    const logEl = document.getElementById('smartImportLog');

    if (statusEl) statusEl.innerText = 'Preparing full backup...';
    if (logEl) logEl.innerText = 'Starting backup (week by week)...';

    try {
        const weeksRef = db.collection("wars").doc(MY_GUILD_ID).collection("weeks");
        const snapshot = await weeksRef.orderBy("weekId", "asc").get();

        if (snapshot.empty) {
            if (statusEl) statusEl.innerText = '⚠️ No online data to backup';
            if (logEl) logEl.innerText = 'No weeks found in Firestore.';
            alert("No data found in Firestore to export.");
            return;
        }

        // Objet temporaire isolé — ne touche jamais à appState
        let backupPayload = {
            version: BACKUP_VERSION,
            exportedAt: new Date().toISOString(),
            guildId: MY_GUILD_ID,
            wars: {},
            heroBattles: [],
            titanBattles: []
        };

        const totalWeeks = snapshot.size;
        let processed = 0;

        for (const doc of snapshot.docs) {
            processed++;
            const weekId = doc.id;
            const weekData = doc.data() || {};

            if (statusEl) {
                statusEl.innerText = `Backing up week ${weekId} (${processed}/${totalWeeks})...`;
            }
            if (logEl) {
                logEl.innerText = `Reading week ${weekId} (${processed}/${totalWeeks})...`;
            }

            if (weekData.wars && typeof weekData.wars === 'object') {
                Object.assign(backupPayload.wars, weekData.wars);
            }
            if (Array.isArray(weekData.heroBattles)) {
                backupPayload.heroBattles.push(...weekData.heroBattles);
            }
            if (Array.isArray(weekData.titanBattles)) {
                backupPayload.titanBattles.push(...weekData.titanBattles);
            }
        }

        const jsonStr = JSON.stringify(backupPayload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", url);
        downloadAnchor.setAttribute(
            "download",
            `herowars_gvg_backup_v3_${new Date().toISOString().slice(0, 10)}.json`
        );
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        URL.revokeObjectURL(url);

        // Libère la référence temporaire
        backupPayload = null;

        if (statusEl) statusEl.innerText = `✅ Full backup exported (${totalWeeks} weeks)`;
        if (logEl) logEl.innerText = `✅ Backup exported (${totalWeeks} weeks)`;
        console.log(`📦 Backup global v3.0 exporté avec succès (${totalWeeks} semaines, appState intact) !`);
    } catch (err) {
        console.error("❌ Erreur lors du backup global :", err);
        if (statusEl) statusEl.innerText = '❌ Backup error';
        if (logEl) logEl.innerText = `❌ Backup error: ${err.message}`;
        alert("Backup error: " + err.message);
    }
}

/**
 * Restaure un fichier de backup JSON unifié dans Firestore document par document (semaine par semaine).
 */
async function importBackupFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const statusEl = document.getElementById('globalStatus');
    const logEl = document.getElementById('smartImportLog');

    if (statusEl) statusEl.innerText = 'Restore in progress...';
    if (logEl) logEl.innerText = 'Reading backup file...';

    const reader = new FileReader();
    reader.onload = async function (e) {
        try {
            const parsedGlobalData = JSON.parse(e.target.result);
            const fileVersion = parsedGlobalData && parsedGlobalData.version;
            if (fileVersion !== BACKUP_VERSION) {
                throw new Error(
                    `Incompatible backup version "${fileVersion ?? 'missing'}". Expected "${BACKUP_VERSION}".`
                );
            }

            const weeksDataMap = {};

            function getOrCreateWeekBucket(wk) {
                if (!weeksDataMap[wk]) {
                    weeksDataMap[wk] = {
                        weekId: wk,
                        wars: {},
                        heroBattles: [],
                        titanBattles: []
                    };
                }
                return weeksDataMap[wk];
            }

            // 1. GUERRES (JSON) -> Uniquement via season_day
            if (parsedGlobalData.wars && typeof parsedGlobalData.wars === 'object') {
                for (const [wKey, wData] of Object.entries(parsedGlobalData.wars)) {
                    if (wData && wData.season_day) {
                        const cleanSeasonDay = String(wData.season_day).replace('-', '_').split('_')[0];
                        const wk = cleanSeasonDay.replace(/[^0-9]/g, '');
                        if (wk.length >= 6) {
                            getOrCreateWeekBucket(wk).wars[wKey] = wData;
                        }
                    }
                }
            }

            if (Array.isArray(parsedGlobalData.heroBattles)) {
                parsedGlobalData.heroBattles.forEach(battle => {
                    const wk = extractWeekIdFromBattle(battle);
                    if (wk) {
                        getOrCreateWeekBucket(wk).heroBattles.push(battle);
                    }
                });
            }

            if (Array.isArray(parsedGlobalData.titanBattles)) {
                parsedGlobalData.titanBattles.forEach(battle => {
                    const wk = extractWeekIdFromBattle(battle);
                    if (wk) {
                        getOrCreateWeekBucket(wk).titanBattles.push(battle);
                    }
                });
            }

            const allWeeks = Object.keys(weeksDataMap).sort();
            if (allWeeks.length === 0) {
                throw new Error("No valid week data found in backup file.");
            }

            const totalWeeks = allWeeks.length;
            let processed = 0;
            const failedWeeks = [];

            // 4. Écriture document par document (1 semaine = 1 requête set)
            for (const wk of allWeeks) {
                processed++;
                if (statusEl) {
                    statusEl.innerText = `Restoring week ${wk} (${processed}/${totalWeeks})...`;
                }
                if (logEl) {
                    logEl.innerText = `Writing week ${wk} (${processed}/${totalWeeks})...`;
                }

                try {
                    const docRef = db.collection("wars").doc(MY_GUILD_ID).collection("weeks").doc(wk);
                    await docRef.set(weeksDataMap[wk], { merge: true });
                } catch (weekErr) {
                    console.error(`❌ Erreur lors de l'écriture de la semaine ${wk} :`, weekErr);
                    failedWeeks.push({ weekId: wk, error: weekErr.message });
                }
            }

            // Réinitialise l'input pour permettre de réimporter le même fichier si besoin
            event.target.value = '';

            await reloadApplication();

            if (failedWeeks.length === 0) {
                if (statusEl) statusEl.innerText = `✅ Restore complete (${totalWeeks} weeks)`;
                if (logEl) logEl.innerText = `✅ Restore complete (${totalWeeks} weeks)`;
                alert(`🎉 Restore successful! ${totalWeeks} week(s) imported individually to Firestore.`);
            } else {
                const failedList = failedWeeks.map(f => `${f.weekId} (${f.error})`).join('\n');
                if (statusEl) statusEl.innerText = `⚠️ Restore finished with ${failedWeeks.length} error(s)`;
                if (logEl) logEl.innerText = `⚠️ ${totalWeeks - failedWeeks.length}/${totalWeeks} weeks restored`;
                alert(`⚠️ Restore finished with errors on ${failedWeeks.length}/${totalWeeks} week(s):\n\n${failedList}`);
            }
        } catch (err) {
            console.error("❌ Erreur restore :", err);
            if (statusEl) statusEl.innerText = '❌ Restore error';
            if (logEl) logEl.innerText = `❌ Restore error: ${err.message}`;
            alert("Restore error: " + err.message);
        }
    };
    reader.readAsText(file);
}
