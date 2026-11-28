import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI?.trim();
const dbName = process.env.MONGODB_DB?.trim() || "soc_arena";

declare global {
  // eslint-disable-next-line no-var
  var __mongoClientPromise: Promise<MongoClient> | undefined;
}

function requireUri(): string {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set. Add your MongoDB Atlas connection string to .env"
    );
  }
  return uri;
}

function getClientPromise(): Promise<MongoClient> {
  const connectionUri = requireUri();
  if (!global.__mongoClientPromise) {
    const client = new MongoClient(connectionUri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    global.__mongoClientPromise = client.connect();
  }
  return global.__mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(dbName);
}

export function isMongoConfigured(): boolean {
  return Boolean(uri);
}
