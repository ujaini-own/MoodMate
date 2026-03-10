const BASE_URL = 'http://localhost:5000';

async function run() {
    const username = `ver_test_${Date.now()}`;
    console.log(`Starting test for ${username}`);

    try {
        // 1. Register
        let res = await fetch(`${BASE_URL}/api/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password: 'password' })
        });
        console.log(`Register: ${res.status}`);
        if (!res.ok) throw new Error('Reg failed');

        // 2. Log 5 Happy moods (for Pattern & Art)
        console.log('Logging 5 Happy moods...');
        for (let i = 0; i < 5; i++) {
            await fetch(`${BASE_URL}/api/mood`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: username, mood: 'Happy' })
            });
        }

        // 3. Create Capsule (Trigger: Sad)
        console.log('Creating Capsule (Trigger: Sad)...');
        res = await fetch(`${BASE_URL}/api/capsule`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: username, message: 'Cheer up!', triggerMood: 'Sad' })
        });
        console.log(`Create Capsule: ${res.status}`);

        // 4. Log Sad mood to unlock
        console.log('Logging Sad mood...');
        res = await fetch(`${BASE_URL}/api/mood`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: username, mood: 'Sad' })
        });
        const logData = await res.json();
        console.log(`Unlock count: ${logData.unlockedCapsules ? logData.unlockedCapsules.length : 0}`);

        // 5. Check Analytics (Patterns)
        console.log('Checking Analytics...');
        res = await fetch(`${BASE_URL}/api/analytics/${username}`);
        const analytics = await res.json();

        const insights = analytics.insights || {};
        console.log(`Best Day: ${insights.bestDay}`);
        console.log(`Total Logged: ${insights.totalLogged}`);

        if (insights.totalLogged >= 6 && logData.unlockedCapsules.length === 1) {
            console.log('SUCCESS: All backend logic verified.');
        } else {
            console.log('FAILURE: Logic check failed.');
        }

    } catch (err) {
        console.error('Test Error:', err.message);
    }
}

run();
