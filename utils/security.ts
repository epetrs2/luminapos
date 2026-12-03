import DOMPurify from 'dompurify';

// Security Constants following OWASP recommendations
const PBKDF2_ITERATIONS = 310000; // High work factor to prevent GPU cracking
const SALT_SIZE = 16;
const HASH_LENGTH = 256;

// --- INPUT SANITIZATION (XSS Prevention) ---

// HTML entity escaping (fail-safe XSS prevention for HTML templates)
export const escapeHtml = (value: unknown): string => {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Restrict image URLs strictly to safe raster data URIs or HTTPS URLs (blocks javascript:, data:text/html, SVG XSS)
export const sanitizeImageUrl = (url?: string | null): string | null => {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
};

// Constant-time string equality to prevent timing side-channels on hashes/codes
export const constantTimeEqual = (a: string, b: string): boolean => {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
};

// Helper to handle DOMPurify import which can be a factory function or an object depending on the build
const getSanitizer = () => {
    try {
        // If it's a factory function (common in some ESM builds)
        if (typeof DOMPurify === 'function') {
            return (DOMPurify as any)(window);
        }
        // If it's already an instance
        return DOMPurify;
    } catch (e) {
        console.error("Failed to initialize DOMPurify", e);
        // Fail-closed: escape HTML instead of passing raw input through
        return { sanitize: (s: string) => escapeHtml(s) };
    }
};

/**
 * Sanitizes a string to remove potential XSS vectors.
 * Use this for any user input that might be rendered later (names, notes, addresses).
 */
export const sanitize = (input: string): string => {
  const sanitizer = getSanitizer();
  return sanitizer.sanitize ? sanitizer.sanitize(input) : input;
};

/**
 * Recursively sanitizes all string properties in an object or array.
 * Useful for cleaning entire data structures (like imported backups).
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const sanitizeDataStructure = <T>(data: T): T => {
  if (typeof data === 'string') {
    return sanitize(data) as any;
  }
  if (Array.isArray(data)) {
    return data.map(item => sanitizeDataStructure(item)) as any;
  }
  if (typeof data === 'object' && data !== null) {
    const cleanObj: any = {};
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key) && !DANGEROUS_KEYS.has(key)) {
        cleanObj[key] = sanitizeDataStructure((data as any)[key]);
      }
    }
    return cleanObj;
  }
  return data;
};

// --- AUTHENTICATION SECURITY ---

// Generates a cryptographically strong random salt
export const generateSalt = (): string => {
  const array = new Uint8Array(SALT_SIZE);
  window.crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

// Hashes a password using PBKDF2-HMAC-SHA256 (Industry Standard)
export const hashPassword = async (password: string, saltHex: string): Promise<string> => {
  const encoder = new TextEncoder();
  const passwordKey = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  // Convert hex salt back to Uint8Array
  const salt = new Uint8Array(saltHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    HASH_LENGTH
  );

  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

// Verifies a password against a stored hash and salt using constant-time comparison
export const verifyPassword = async (password: string, salt: string, storedHash: string): Promise<boolean> => {
  const hash = await hashPassword(password, salt);
  return constantTimeEqual(hash, storedHash);
};

// Cryptographically strong random recovery/invite code generator
export const generateSecureCode = (groups = 4, charsPerGroup = 4): string => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const total = groups * charsPerGroup;
  const bytes = new Uint8Array(total);
  window.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < total; i++) {
    if (i > 0 && i % charsPerGroup === 0) out += '-';
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
};

// Practical & Strong Password Policy Validation (NIST-aligned)
export const validatePasswordPolicy = (password: string): { isValid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Mínimo 8 caracteres");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Al menos una letra mayúscula");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Al menos una letra minúscula");
  }
  if (!/[0-9]/.test(password)) {
    errors.push("Al menos un número");
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};