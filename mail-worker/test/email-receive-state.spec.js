import { describe, expect, it } from 'vitest';
import { incomingEmailState } from '../src/email/email';
import { emailConst, isDel } from '../src/const/entity-const';

describe('incoming email state', () => {
	it('stores mail without attachments in its final state', () => {
		expect(incomingEmailState(false, true)).toEqual({
			isDel: isDel.NORMAL,
			status: emailConst.status.RECEIVE,
			needsCompletion: false
		});
		expect(incomingEmailState(false, false)).toEqual({
			isDel: isDel.NORMAL,
			status: emailConst.status.NOONE,
			needsCompletion: false
		});
	});

	it('keeps the two-stage flow for mail with attachments', () => {
		expect(incomingEmailState(true, true)).toEqual({
			isDel: isDel.DELETE,
			status: emailConst.status.SAVING,
			needsCompletion: true
		});
	});
});
