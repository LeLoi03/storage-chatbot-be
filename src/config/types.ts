// src/config/types.ts
import { z } from 'zod';
import { type envSchema } from './schemas'; // Will be created next

export type AppConfigFromSchema = z.infer<typeof envSchema>;
export type AppConfig = AppConfigFromSchema;
