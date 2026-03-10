import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:5000';
const USERNAME = 'tester123'; // User we created and added data to

async function runEndToEndCheck() {
    console.log('🚀 Starting Final End-to-End System Check...\n');

    // 1. Server Health
    try {
        const healthRes = await fetch(BASE_URL);
        if (healthRes.ok) {
            console.log('✅ Server Health: ONLINE (HTTP 200)');
        } else {
            throw new Error(`Server returned ${healthRes.status}`);
        }
    } catch (e) {
        console.error('❌ Server Health: OFFLINE or UNREACHABLE', e.message);
        process.exit(1);
    }

    // 2. Generative Art Data (Analytics)
    // We added a mood earlier, so history should NOT be empty.
    console.log(`\n🎨 Checking Generative Art Data for '${USERNAME}'...`);
    const artRes = await fetch(`${BASE_URL}/api/analytics/${USERNAME}`);
    const artData = await artRes.json();

    if (artData.history && artData.history.length > 0) {
        console.log(`✅ Data Found: ${artData.history.length} mood entries.`);
        console.log(`   - Output: Generative Art will render ${artData.history.length} flowing shapes.`);
    } else {
        console.warn('⚠️ No Data Found: Generative Art will show placeholder (User needs to log moods).');
    }

    // 3. Time Capsules
    console.log(`\n💊 Checking Time Capsules for '${USERNAME}'...`);
    let capRes = await fetch(`${BASE_URL}/api/capsules/${USERNAME}`);
    let capsules = await capRes.json();

    // ensure we have at least one locked capsule for UI verification
    const lockedCount = capsules.filter(c => !c.isUnlocked).length;
    if (lockedCount === 0) {
        console.log('   - No locked capsules found. Creating one for UI verification...');
        await fetch(`${BASE_URL}/api/capsule`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: USERNAME, message: 'Visual Verification - Locked', triggerMood: 'Sad' })
        });
        console.log('   - Created new locked capsule (Trigger: Sad).');

        // Refresh list
        capRes = await fetch(`${BASE_URL}/api/capsules/${USERNAME}`);
        capsules = await capRes.json();
    }

    if (Array.isArray(capsules)) {
        const locked = capsules.filter(c => !c.isUnlocked).length;
        const unlocked = capsules.filter(c => c.isUnlocked).length;
        console.log(`✅ Capsules Found: ${capsules.length} Total`);
        console.log(`   - 🔒 Locked: ${locked}`);
        console.log(`   - 🔓 Unlocked: ${unlocked}`);

        if (unlocked > 0) console.log('   - Output: Unlocked capsules will be visible with content revealed.');
        if (locked > 0) console.log('   - Output: Locked capsules will be visible with BLURRED content.');
    } else {
        console.error('❌ Failed to fetch capsules.');
    }

    console.log('\n✨ System Check Complete.');
}

runEndToEndCheck();
