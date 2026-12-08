// Operational databases must never be seeded with fabricated users or requests.
console.error('Demo seeding is disabled. Create real accounts through the application; use an isolated ephemeral database for automated tests.');
process.exitCode = 1;
