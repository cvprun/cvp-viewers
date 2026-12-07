import {describe, expect, it} from 'vitest';

import {errorMessage} from '@/lib/errors';

describe('errorMessage', () => {
  it('reads the message of an Error', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
  });

  // 이 함수가 존재하는 이유. 평범한 오류 객체는 Error 가 아니라서 String() 을
  // 거치면 '[object Object]' 가 화면에 남는다.
  it('reads the message of a plain error object', () => {
    expect(
      errorMessage({
        message: 'This column already repeats value(s): same',
        details: null,
        hint: null,
        code: 'P0001',
      })
    ).toBe('This column already repeats value(s): same');
  });

  it('reads the error field of a worker JSON response', () => {
    expect(errorMessage({error: 'invalid_token'})).toBe('invalid_token');
  });

  it('falls back to details when there is no message', () => {
    expect(errorMessage({details: 'Key (id)=(1) is not present'})).toBe(
      'Key (id)=(1) is not present'
    );
  });

  it('passes a thrown string through', () => {
    expect(errorMessage('plain failure')).toBe('plain failure');
  });

  it('trims surrounding whitespace', () => {
    expect(errorMessage(new Error('  spaced  '))).toBe('spaced');
  });

  it('never returns [object Object]', () => {
    expect(errorMessage({code: 500})).toBe('Unknown error');
    expect(errorMessage({})).toBe('Unknown error');
    expect(errorMessage(null)).toBe('Unknown error');
    expect(errorMessage(undefined)).toBe('Unknown error');
  });

  it('treats an empty message as nothing to show', () => {
    expect(errorMessage(new Error(''))).toBe('Unknown error');
    expect(errorMessage({message: '   '})).toBe('Unknown error');
  });

  it('takes a caller supplied fallback', () => {
    expect(errorMessage({}, '저장에 실패했습니다')).toBe('저장에 실패했습니다');
  });
});
