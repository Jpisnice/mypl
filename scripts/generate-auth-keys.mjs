/**
 * Prints JWT_PRIVATE_KEY and JWKS for Convex Auth (RS256).
 * Paste into Convex Dashboard → Settings → Environment Variables.
 * @see https://labs.convex.dev/auth/setup/manual
 */
import { exportJWK, exportPKCS8, generateKeyPair } from "jose";

const keys = await generateKeyPair("RS256", { extractable: true });
const privateKey = await exportPKCS8(keys.privateKey);
const publicKey = await exportJWK(keys.publicKey);
const jwks = JSON.stringify({ keys: [{ use: "sig", ...publicKey }] });

console.log("--- Copy each line below into Convex dashboard (name = value) ---\n");
console.log(`JWT_PRIVATE_KEY=${privateKey.trimEnd().replace(/\n/g, " ")}`);
console.log(`JWKS=${jwks}`);
console.log("\n--- Or use: npx convex env set JWT_PRIVATE_KEY \"...\" (see docs for quoting) ---");
