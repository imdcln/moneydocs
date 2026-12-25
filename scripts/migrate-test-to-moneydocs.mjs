/**
 * Migration script: copies all collections from "test" → "moneydocs"
 * Run with: MONGODB_URI="mongodb://..." node scripts/migrate-test-to-moneydocs.mjs
 * (or with Node 20.6+: node --env-file=.env.local scripts/migrate-test-to-moneydocs.mjs)
 */

import { MongoClient } from "mongodb";
import dns from "node:dns";

// Same DNS fix used in the app
try {
  dns.setDefaultResultOrder?.("ipv4first");
  dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
} catch {}

// Read connection URI from environment variable (never hardcode credentials)
const rawUri = process.env.MONGODB_URI;
if (!rawUri) {
  console.error("❌ Missing MONGODB_URI environment variable.");
  console.error("   Run with: MONGODB_URI=\"mongodb://...\" node scripts/migrate-test-to-moneydocs.mjs");
  console.error("   Or:       node --env-file=.env.local scripts/migrate-test-to-moneydocs.mjs");
  process.exit(1);
}

const DEFAULT_OPTS = "ssl=true&replicaSet=atlas-xtm21f-shard-0&authSource=admin&retryWrites=true&w=majority";

function withDatabase(uri, dbName) {
  const [withoutQuery, existingQuery] = uri.split("?");
  const schemeEnd = withoutQuery.indexOf("://");
  const pathStart = schemeEnd === -1 ? -1 : withoutQuery.indexOf("/", schemeEnd + 3);
  const baseUri = pathStart === -1 ? withoutQuery : withoutQuery.slice(0, pathStart);
  const opts = existingQuery || DEFAULT_OPTS;
  return `${baseUri}/${dbName}?${opts}`;
}

const SOURCE_URI = withDatabase(rawUri, "test");
const TARGET_URI = withDatabase(rawUri, "moneydocs");

async function migrate() {
  const sourceClient = new MongoClient(SOURCE_URI);
  const targetClient = new MongoClient(TARGET_URI);

  try {
    console.log("🔌 Connecting to source (test) and target (moneydocs)...");
    await Promise.all([sourceClient.connect(), targetClient.connect()]);

    const sourceDb = sourceClient.db("test");
    const targetDb = targetClient.db("moneydocs");

    // List all collections in source
    const collections = await sourceDb.listCollections().toArray();

    if (collections.length === 0) {
      console.log("⚠️  No collections found in 'test' database. Nothing to migrate.");
      return;
    }

    console.log(`\n📦 Found ${collections.length} collection(s): ${collections.map((c) => c.name).join(", ")}\n`);

    for (const colInfo of collections) {
      const colName = colInfo.name;
      const sourceCol = sourceDb.collection(colName);
      const targetCol = targetDb.collection(colName);

      const totalDocs = await sourceCol.countDocuments();

      if (totalDocs === 0) {
        console.log(`  ⏭️  ${colName}: empty, skipping.`);
        continue;
      }

      console.log(`  ➡️  Migrating '${colName}' (${totalDocs} document(s))...`);

      // Copy all documents in batches of 500
      const BATCH = 500;
      let inserted = 0;
      const cursor = sourceCol.find();

      let batch = [];
      for await (const doc of cursor) {
        batch.push(doc);
        if (batch.length === BATCH) {
          await targetCol.insertMany(batch, { ordered: false }).catch((e) => {
            // Ignore duplicate key errors (already migrated docs)
            if (e.code !== 11000) throw e;
          });
          inserted += batch.length;
          batch = [];
          process.stdout.write(`     ${inserted}/${totalDocs} copied...\r`);
        }
      }

      // Insert remaining
      if (batch.length > 0) {
        await targetCol.insertMany(batch, { ordered: false }).catch((e) => {
          if (e.code !== 11000) throw e;
        });
        inserted += batch.length;
      }

      // Copy indexes (skip _id_ which is created automatically)
      const indexes = await sourceCol.listIndexes().toArray();
      for (const idx of indexes) {
        if (idx.name === "_id_") continue;
        const { key, name, ...opts } = idx;
        try {
          await targetCol.createIndex(key, { name, ...opts });
        } catch {
          // Index may already exist — safe to ignore
        }
      }

      console.log(`  ✅  ${colName}: ${inserted} document(s) copied + indexes recreated.`);
    }

    console.log("\n🎉 Migration complete! All data is now in 'moneydocs'.");
    console.log("   You can verify in MongoDB Atlas, then drop the old 'test' database when ready.\n");
  } catch (err) {
    console.error("\n❌ Migration failed:", err);
    process.exit(1);
  } finally {
    await Promise.all([sourceClient.close(), targetClient.close()]);
  }
}

migrate();
