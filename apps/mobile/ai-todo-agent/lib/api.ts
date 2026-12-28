import ky from 'ky';
import { z } from 'zod';

export const serverUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://127.0.0.1:3000';

if (!process.env.EXPO_PUBLIC_API_URL) {
  console.warn('EXPO_PUBLIC_API_URL is not configured.');
}

const api = ky.create({
  prefix: serverUrl,
  timeout: 5_000,
  retry: 0,
});

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  message: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export async function getServerHealth(): Promise<HealthResponse> {
  const response = await api.get('health').json();

  return healthResponseSchema.parse(response);
}
