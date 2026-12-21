// @vitest-environment node
import {expect, it} from 'vitest';
import {password} from './validation';

it('informa o mínimo quando a senha é curta', () => {
  expect(() => password('🥋'.repeat(11))).toThrow('Use pelo menos 12 caracteres na senha.');
  expect(password('🥋'.repeat(12))).toBe('🥋'.repeat(12));
});

it.each(['a'.repeat(256), '🥋'.repeat(64)])('orienta a encurtar a senha só acima do limite', limite => {
  expect(password(limite)).toBe(limite);
  expect(() => password(limite + 'a')).toThrow('A senha está muito longa. Use uma senha mais curta.');
});
