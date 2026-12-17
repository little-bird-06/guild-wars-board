/**
 * backup.js — Sauvegarde (export) et restauration (import) optimisées document par document (semaine par semaine).
 *
 * Dépendances globales attendues depuis index.html :
 *   - db (firebase.firestore())
 *   - MY_GUILD_ID (string)
 *   - reloadApplication() (async function)
 *   - getWeekKeyFromDateString(dateStr) (function)
 */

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
            version: "2.2",
            exportedAt: new Date().toISOString(),
            guildId: MY_GUILD_ID,
            wars: {},
            heroes: [],
            titans: []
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
            if (Array.isArray(weekData.heroes)) {
                backupPayload.heroes.push(...weekData.heroes);
            }
            if (Array.isArray(weekData.titans)) {
                backupPayload.titans.push(...weekData.titans);
            }
        }

        const jsonStr = JSON.stringify(backupPayload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", url);
        downloadAnchor.setAttribute(
            "download",
            `herowars_gvg_backup_${new Date().toISOString().slice(0, 10)}.json`
        );
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        URL.revokeObjectURL(url);

        // Libère la référence temporaire
        backupPayload = null;

        if (statusEl) statusEl.innerText = `✅ Full backup exported (${totalWeeks} weeks)`;
        if (logEl) logEl.innerText = `✅ Backup exported (${totalWeeks} weeks)`;
        console.log(`📦 Backup global exporté avec succès (${totalWeeks} semaines, appState intact) !`);
    } catch (err) {
        console.error("❌ Erreur lors du backup global :", err);
        if (statusEl) statusEl.innerText = '❌ Backup error';
        if (logEl) logEl.innerText = `❌ Backup error: ${err.message}`;
        alert("Backup error: " + err.message);
    }
}

/**
 * Restaure un fichier de backup JSON dans Firestore document par document (semaine par semaine),
 * afin d'éviter les erreurs de WriteBatch / transaction trop volumineuse.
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
            const weeksDataMap = {};

            function getOrCreateWeekBucket(wk) {
                if (!weeksDataMap[wk]) {
                    weeksDataMap[wk] = { weekId: wk, wars: {}, heroes: [], titans: [] };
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

            // 2. HÉROS (CSV) -> Via la date de ligne (DD/MM)
            if (Array.isArray(parsedGlobalData.heroes)) {
                parsedGlobalData.heroes.forEach(row => {
                    const dateTime = row['date time'] || row['date'] || '';
                    const wk = getWeekKeyFromDateString(dateTime);
                    if (wk) {
                        getOrCreateWeekBucket(wk).heroes.push(row);
                    }
                });
            }

            // 3. TITANS (CSV) -> Via la date de ligne (DD/MM)
            if (Array.isArray(parsedGlobalData.titans)) {
                parsedGlobalData.titans.forEach(row => {
                    const dateTime = row['date time'] || row['date'] || '';
                    const wk = getWeekKeyFromDateString(dateTime);
                    if (wk) {
                        getOrCreateWeekBucket(wk).titans.push(row);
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
