import { z } from 'zod';
import { missingPasswordRules } from '@/utils/passwordRules';

export const emailField = z
  .string({ required_error: 'Email is required' })
  .trim()
  .min(1, 'Email is required')
  .max(255, 'Email is too long')
  .email('Please enter a valid email address')
  .transform((e) => e.toLowerCase());

export const otpField = z
  .string({ required_error: 'Verification code is required' })
  .trim()
  .regex(/^\d{6}$/, 'The verification code is 6 digits');

/** New passwords: 8+ characters with upper and lower case letters, a number and a special character. */
export const passwordField = z
  .string({ required_error: 'Password is required' })
  .max(128, 'Password is too long')
  .superRefine((p, ctx) => {
    const missing = missingPasswordRules(p);
    if (missing.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Password needs ${missing.join(', ')}.` });
  });

/** Login checks any existing password, including older ones shorter than today's minimum. */
export const loginPasswordField = z.string({ required_error: 'Password is required' }).min(1, 'Password is required').max(128);

export const requiredText = (message, max = 255) => z.string({ required_error: message }).trim().min(1, message).max(max, 'Too long');

/** Optional text: blank or missing becomes null. */
export const optionalText = (max = 255) =>
  z
    .string()
    .max(max, 'Too long')
    .nullish()
    .transform((v) => (v == null || v.trim() === '' ? null : v.trim()));

/** Optional http(s) URL; blank becomes null. Blocks javascript: and similar links in job posts. */
export const optionalUrl = z
  .string()
  .max(2048, 'URL is too long')
  .nullish()
  .transform((v) => (v == null || v.trim() === '' ? null : v.trim()))
  .refine((v) => v == null || /^https?:\/\//i.test(v), 'Links must start with http:// or https://');

/** Optional email (a job's contact address); blank becomes null. */
export const optionalEmail = z
  .string()
  .max(254, 'Email is too long')
  .nullish()
  .transform((v) => (v == null || v.trim() === '' ? null : v.trim().toLowerCase()))
  .refine((v) => v == null || z.string().email().safeParse(v).success, 'Please enter a valid contact email');

/** Optional company name; blank becomes "" (the column isn't nullable). */
export const optionalCompany = z
  .string()
  .max(255, 'Too long')
  .nullish()
  .transform((v) => (v == null ? '' : v.trim()));

export const enumField = (values, message) =>
  z
    .string({ required_error: message })
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(values, { errorMap: () => ({ message: `${message}: use one of ${values.join(', ')}` }) }));
