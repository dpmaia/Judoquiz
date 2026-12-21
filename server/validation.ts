import {categoryNames, type Category, type QuizConfig} from '../src/domain';
import {virtualGrades} from '../src/progression';

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function object(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !fields.includes(key))) {
    throw new HttpError(400, 'Dados inválidos.');
  }
  return value as Record<string, unknown>;
}

export function username(value: unknown) {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9_]{3,32}$/.test(name)) {
    throw new HttpError(400, 'Use de 3 a 32 letras de a a z, números ou sublinhados no usuário.');
  }
  return name;
}

export function email(value: unknown) {
  const address = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(address) ||
      address.includes('..') || address.startsWith('.') || address.includes('.@') ||
      address.split('@')[0].length > 64 || address.split('@')[1].split('.').some(label => label.startsWith('-') || label.endsWith('-') || label.length > 63)) {
    throw new HttpError(400, 'Informe um e-mail válido.');
  }
  return address;
}

export function password(value: unknown) {
  if (typeof value !== 'string' || [...value].length < 12) {
    throw new HttpError(400, 'Use pelo menos 12 caracteres na senha.');
  }
  if (Buffer.byteLength(value) > 256) {
    throw new HttpError(400, 'A senha está muito longa. Use uma senha mais curta.');
  }
  return value;
}

export const uuid = (value: string) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export function simulation(value: unknown): QuizConfig {
  const {gradeId, count, categories, cumulative, mode} = object(value, ['gradeId', 'count', 'categories', 'cumulative', 'mode','available']);
  if (typeof gradeId !== 'string' || !virtualGrades.some(grade => grade.id === gradeId) ||
      (typeof count!=='number'||!Number.isInteger(count)||count<1||count>100) || !Array.isArray(categories) || categories.length > Object.keys(categoryNames).length ||
      !categories.every(category => typeof category === 'string' && Object.hasOwn(categoryNames, category)) ||
      typeof cumulative !== 'boolean' || (mode !== 'simulado' && mode !== 'treino')) {
    throw new HttpError(400, 'Configuração de simulado inválida.');
  }
  return {gradeId, count, categories: categories as Category[], cumulative, mode};
}
