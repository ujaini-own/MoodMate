const BASE_URL = 'http://localhost:5000';

async function testFeatures() {
    const username = `feature_test_${Date.now()}`;
    const password = 'password123';

    console.log(`\n🧪 Testing Features for ${username}...`);

    try {
        // 1. Register
        console.log('1. Registering...');
        const regRes = await fetch(`${BASE_URL}/api/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        if (!regRes.ok) throw new Error(`Register failed: ${regRes.statusText}`);
        console.log('✅ Registered');

        // 2. Log Moods
        console.log('2. Logging moods...');
        const moods = ['Happy', 'Happy', 'Sad', 'Happy', 'Anxious', 'Happy'];
        for (const mood of moods) {
            await fetch(`${BASE_URL}/api/mood`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: username, mood, message: 'Test message' })
            });
        }
        console.log('✅ Moods Logged');

        // 3. Check Analytics
        console.log('3. Checking Analytics...');
        const analyticsRes = await fetch(`${BASE_URL}/api/analytics/${username}`);
        if (!analyticsRes.ok) throw new Error(`Analytics failed: ${analyticsRes.statusText}`);
        const analyticsData = await analyticsRes.json();

        if (analyticsData.insights) {
            console.log('✅ Analytics Insights:', analyticsData.insights);
        } else {
            console.error('❌ Missing Insights in Analytics Data:', analyticsData.keys);
        }

        // 4. Time Capsules
        console.log('4. Testing Time Capsules...');
        const triggerMood = 'Lonely';
        const capRes = await fetch(`${BASE_URL}/api/capsule`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: username, message: 'You are loved!', triggerMood })
        });
        if (!capRes.ok) throw new Error(`Create Capsule failed: ${capRes.statusText}`);
        console.log('✅ Capsule Created');

        // Trigger unlock
        console.log('5. Triggering Unlock...');
        const unlockRes = await fetch(`${BASE_URL}/api/mood`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: username, mood: triggerMood, message: 'Feeling lonely' })
        });
        const unlockData = await unlockRes.json();

        if (unlockData.unlockedCapsules && unlockData.unlockedCapsules.length > 0) {
            console.log('✅ Capsule Unlocked:', unlockData.unlockedCapsules[0].message);
        } else {
            console.error('❌ Capsule did not unlock. Data:', unlockData);
        }

        // 5. Verify Fetch Unlocked
        console.log('6. Fetching Capsules...');
        const fetchedCapsulesRes = await fetch(`${BASE_URL}/api/capsules/${username}`);
        const fetchedCapsules = await fetchedCapsulesRes.json();
        const unlocked = fetchedCapsules.filter(c => c.isUnlocked);
        console.log(`✅ Fetched ${unlocked.length} unlocked capsules.`);

    } catch (error) {
        console.error('❌ TEST FAILED:', error);
    }
}

testFeatures();
