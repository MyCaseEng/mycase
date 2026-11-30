// Prints the guide tasks as JSON for the pictures script. Run with: node --experimental-strip-types scripts/guide-json.mjs
const { GUIDE } = await import("../src/lib/guide.ts");
process.stdout.write(JSON.stringify(GUIDE));
