import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface ObjectStorage {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  getSignedReadUrl(key: string, expiresInSeconds?: number): Promise<string>;
}

export class InMemoryObjectStorage implements ObjectStorage {
  private readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { body: Buffer.from(body), contentType });
  }

  async getObject(key: string): Promise<Buffer> {
    const entry = this.objects.get(key);
    if (!entry) {
      throw new Error(`Object not found: ${key}`);
    }
    return entry.body;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async getSignedReadUrl(key: string, expiresInSeconds = 120): Promise<string> {
    return `memory://signed/${encodeURIComponent(key)}?exp=${expiresInSeconds}`;
  }
}

export class SupabaseObjectStorage implements ObjectStorage {
  private readonly client: SupabaseClient;
  private readonly bucket: string;
  private bucketChecked = false;

  constructor() {
    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error(
        "SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are required for SupabaseObjectStorage",
      );
    }
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "plainly-reports";
    this.client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketChecked) return;
    const { data } = await this.client.storage.getBucket(this.bucket);
    if (!data) {
      await this.client.storage.createBucket(this.bucket, { public: false });
    }
    this.bucketChecked = true;
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.ensureBucket();
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(key, body, { contentType, upsert: true });
    if (error) {
      throw new Error(`Supabase storage upload failed: ${error.message}`);
    }
  }

  async getObject(key: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.bucket).download(key);
    if (error || !data) {
      throw new Error(`Supabase storage download failed: ${error?.message ?? "empty response"}`);
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deleteObject(key: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([key]);
    if (error) {
      throw new Error(`Supabase storage delete failed: ${error.message}`);
    }
  }

  async getSignedReadUrl(key: string, expiresInSeconds = 120): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(key, expiresInSeconds);
    if (error || !data?.signedUrl) {
      throw new Error(`Supabase signed URL failed: ${error?.message ?? "missing url"}`);
    }
    return data.signedUrl;
  }
}

const globalForStorage = globalThis as unknown as {
  objectStorage: ObjectStorage | undefined;
};

export function getObjectStorage(): ObjectStorage {
  if (!globalForStorage.objectStorage) {
    globalForStorage.objectStorage =
      process.env.NODE_ENV === "test" ? new InMemoryObjectStorage() : new SupabaseObjectStorage();
  }
  return globalForStorage.objectStorage;
}
