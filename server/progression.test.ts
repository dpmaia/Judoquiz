// @vitest-environment node
import {describe, expect, it} from 'vitest';
import {applyScore,progression} from '../src/progression';
import {eligible} from '../src/quiz';
import {gradeAnswers} from './attempts';
import {connectionUrl} from './local-env';
import {simulation} from './validation';

const config = simulation({gradeId: 'branca', count: 10, categories: [], cumulative: true, mode: 'simulado'});

it('respeita a proteção histórica da amarela',()=>{
  for(const [score,grade] of [[1280,'amarela'],[1279,'azul-amarela']] as const)
    expect(applyScore(score+15,'amarela','amarela',0,1).gradeId).toBe(grade);
  expect(applyScore(1700,'amarela','amarela',8,2).gradeId).toBe('amarela-laranja');
  expect(applyScore(1350,'amarela','amarela',4,6).gradeId).toBe('amarela');
});
it.each(progression.thresholds.slice(1).map((level,i)=>[level,progression.thresholds[i]] as const))(
  'promove na entrada e só regride abaixo do limite %o',(level,previous)=>{
    expect(applyScore(level.minimum-10,previous.gradeId,previous.gradeId,1,0).gradeId).toBe(level.gradeId);
    expect(applyScore(level.keep+15,level.gradeId,level.gradeId,0,1).gradeId).toBe(level.gradeId);
    expect(applyScore(level.keep+14,level.gradeId,level.gradeId,0,1).gradeId).toBe(previous.gradeId);
  });
it('preserva todos os limites publicados da V1.2',()=>{
  expect(progression.thresholds.map(v=>v.minimum)).toEqual([0,100,250,450,700,1000,1350,1750,2200,2700,3300,4000]);
  expect(progression.thresholds.map(v=>v.keep)).toEqual([0,80,220,410,650,940,1280,1670,2110,2600,3180,3860]);
});
describe('correção e progressão', () => {
  it('usa as questões iniciais para a Branca virtual e corrige as alternativas no servidor', () => {
    const deck = eligible(config).slice(0, 2);
    const submitted = [
      {questionId: deck[0].id, selected: deck[0].answer},
      {questionId: deck[1].id, selected: deck[1].options.find(option => option !== deck[1].answer)},
    ];
    expect(deck.every(question => question.introducedAt === 'branca-cinza')).toBe(true);
    expect(gradeAnswers(deck, submitted).map(answer => answer.correct)).toEqual([true, false]);
    expect(() => gradeAnswers(deck, [submitted[0], submitted[0]])).toThrow();
    expect(() => gradeAnswers(deck, [{...submitted[0], correct: true}, submitted[1]])).toThrow();
  });

  it('aplica o saldo inteiro, piso, teto e a faixa vigente', () => {
    expect(applyScore(0, 'branca', 'branca', 1, 2)).toEqual({score: 0, gradeId: 'branca', scoreDelta: 0});
    expect(applyScore(95, 'branca', 'branca', 1, 0)).toEqual({score: 105, gradeId: 'branca-cinza', scoreDelta: 10});
    expect(applyScore(105, 'branca-cinza', 'branca-cinza', 0, 2)).toEqual({score: 75, gradeId: 'branca', scoreDelta: -30});
    expect(applyScore(105, 'branca-cinza', 'branca', 2, 0)).toEqual({score: 105, gradeId: 'branca-cinza', scoreDelta: 0});
    expect(applyScore(2_147_483_646, 'marrom', 'marrom', 1, 0)).toEqual({score: 2_147_483_647, gradeId: 'marrom', scoreDelta: 1});
  });
});

it('codifica separadores e porcentagens na URL de conexão', () => {
  const secret = 'exemplo @:/?#%2F com espaços';
  const local = {settings: {}, host: '127.0.0.1', port: '5432', database: 'judoquiz', API_PORT: '3001', FRONTEND_ORIGIN: ''};
  const url = new URL(connectionUrl(local, 'judoquiz_app', secret));
  expect(decodeURIComponent(url.password)).toBe(secret);
  expect(url.host).toBe('127.0.0.1:5432');
});
