import {
  calculateAgeFromDOB,
  evaluatePasswordEntropy,
  formatE164Phone,
  formatTitleCase,
  validateEmail,
} from '../validation';

describe('validation utilities', () => {
  describe('validateEmail', () => {
    it('accepts standard RFC 5322 email addresses', () => {
      expect(validateEmail('parent@chorpy.app')).toEqual({ isValid: true });
      expect(validateEmail('  jane.doe+family@example.co.uk  ')).toEqual({ isValid: true });
    });

    it('rejects empty or malformed email addresses', () => {
      expect(validateEmail('')).toEqual({
        isValid: false,
        error: 'Email address is required.',
      });
      expect(validateEmail('not-an-email').isValid).toBe(false);
      expect(validateEmail('missing@tld').isValid).toBe(false);
    });
  });

  describe('evaluatePasswordEntropy', () => {
    it('passes when all 4 entropy rules are satisfied', () => {
      const result = evaluatePasswordEntropy('Chorpy2026');
      expect(result.isValid).toBe(true);
      expect(result.criteria).toEqual({
        minLength: true,
        hasUpper: true,
        hasLower: true,
        hasNumber: true,
      });
    });

    it('flags missing criteria individually', () => {
      const result = evaluatePasswordEntropy('short');
      expect(result.isValid).toBe(false);
      expect(result.criteria).toEqual({
        minLength: false,
        hasUpper: false,
        hasLower: true,
        hasNumber: false,
      });
    });
  });

  describe('formatTitleCase', () => {
    it('trims and capitalizes every word', () => {
      expect(formatTitleCase('  juan   dela cruz  ')).toBe('Juan Dela Cruz');
      expect(formatTitleCase('')).toBe('');
    });
  });

  describe('formatE164Phone', () => {
    it('normalizes Philippine and US phone numbers', () => {
      expect(formatE164Phone('09171234567')).toEqual({
        e164: '+639171234567',
        formatted: '+63 917 123 4567',
        isValid: true,
      });
      expect(formatE164Phone('4155552671')).toEqual({
        e164: '+14155552671',
        formatted: '+1 (415) 555-2671',
        isValid: true,
      });
    });

    it('returns invalid for empty or non-numeric input', () => {
      expect(formatE164Phone('abc').isValid).toBe(false);
      expect(formatE164Phone('').isValid).toBe(false);
    });
  });

  describe('calculateAgeFromDOB', () => {
    it('flags under-18 vs adult dates of birth accurately', () => {
      const now = new Date();
      const childYear = now.getFullYear() - 10;
      const adultYear = now.getFullYear() - 30;

      const childRes = calculateAgeFromDOB(`${childYear}-01-01`);
      expect(childRes.isValidDate).toBe(true);
      expect(childRes.isUnder18).toBe(true);

      const adultRes = calculateAgeFromDOB(`${adultYear}-01-01`);
      expect(adultRes.isValidDate).toBe(true);
      expect(adultRes.isUnder18).toBe(false);
    });

    it('rejects invalid formats, leap-day errors, and future dates', () => {
      expect(calculateAgeFromDOB('2020/01/01').isValidDate).toBe(false);
      expect(calculateAgeFromDOB('2025-02-30').isValidDate).toBe(false);
      expect(calculateAgeFromDOB('2999-01-01').isValidDate).toBe(false);
    });
  });
});
