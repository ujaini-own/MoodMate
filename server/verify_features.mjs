import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:5000/api';
const USERNAME = `test_${Date.now()}`;
const MOOD_TRIGGER = 'Happy';

async function runTest() {
    console.log('🧪 Starting Automated Feature Verification...');

    // 1. Register User
    console.log(`\n👤 Registering user: ${USERNAME}`);
    const regRes = await fetch(`${BASE_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: USERNAME, password: 'password' })
    });
    const regData = await regRes.json();
    if (!regData.success) throw new Error(`Registration failed: ${JSON.stringify(regData)}`);
    console.log('✅ User registered.');

    // 2. Create Locked Capsule
    console.log(`\n💊 Creating locked capsule (Trigger: ${MOOD_TRIGGER})...`);
    const capRes = await fetch(`${BASE_URL}/capsule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: USERNAME, message: 'Future Message', triggerMood: MOOD_TRIGGER })
    });
    const capData = await capRes.json();
    if (!capData.success) throw new Error(`Capsule creation failed: ${JSON.stringify(capData)}`);
    console.log('✅ Capsule created.');

    // 3. Verify Locked State
    console.log('\n🔒 Verifying locked state...');
    const listRes1 = await fetch(`${BASE_URL}/capsules/${USERNAME}`);
    const listData1 = await listRes1.json();
    const capsule1 = listData1[0];
    if (!capsule1 || capsule1.isUnlocked) throw new Error('Capsule should be LOCKED but is unlocked or missing.');
    console.log('✅ Verified: Capsule is LOCKED.');

    // 4. Trigger Unlock via Mood Log (Chat Simulation)
    console.log(`\n🗣️ Simulating Chat Mood Trigger (${MOOD_TRIGGER})...`);
    const moodRes = await fetch(`${BASE_URL}/mood`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: USERNAME, mood: MOOD_TRIGGER, message: 'I feel happy' })
    });
    const moodData = await moodRes.json();
    if (!moodData.success) throw new Error(`Mood log failed: ${JSON.stringify(moodData)}`);

    if (moodData.unlockedCapsules && moodData.unlockedCapsules.length > 0) {
        console.log(`✅ Server reported ${moodData.unlockedCapsules.length} unlocked capsules.`);
    } else {
        throw new Error('Server did not report any unlocked capsules.');
    }

    // 5. Verify Unlocked State
    console.log('\n🔓 Verifying unlocked state...');
    const listRes2 = await fetch(`${BASE_URL}/capsules/${USERNAME}`);
    const listData2 = await listRes2.json();
    const capsule2 = listData2[0];
    if (!capsule2.isUnlocked) throw new Error('Capsule should be UNLOCKED but is still locked.');
    console.log('✅ Verified: Capsule is UNLOCKED.');

    console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY!');
}

runTest().catch(err => {
    console.error('\n❌ TEST FAILED:', err.message);
    process.exit(1);
});
