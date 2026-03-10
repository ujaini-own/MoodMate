async function run() {
    try {
        console.log('Fetching users...');
        const res = await fetch('http://localhost:5000/api/admin/users');
        console.log('Status:', res.status);
        const data = await res.json();
        console.log('Users count:', data.length);
    } catch (err) {
        console.error('Fetch failed:', err);
    }
}
run();
