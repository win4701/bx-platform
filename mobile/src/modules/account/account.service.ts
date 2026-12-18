import { accountRepository, type AccountDeletionRequest } from './account.repository';
import { deletionSchema } from './account.schema';
import { secureStore } from '@/core/security/secureStore';

export interface DeleteAccountInput {
  confirmation: string;
  reason?: string;
}

export interface UpdateAccountProfileInput {
  displayName?: string;
  locale?: string;
}

function omitUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const entries = Object.entries(obj).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as Partial<T>;
}

function toDeletionRequest(input: DeleteAccountInput): AccountDeletionRequest {
  const parsed = deletionSchema.parse(input);
  const request: AccountDeletionRequest = {
    confirmation: parsed.confirmation,
  };

  if (typeof parsed.reason === 'string' && parsed.reason.trim().length > 0) {
    request.reason = parsed.reason.trim();
  }

  return request;
}

export const accountService = {
  async getProfile() {
    return accountRepository.getProfile();
  },

  async updateProfile(input: UpdateAccountProfileInput) {
    const payload = omitUndefined(input);
    return accountRepository.updateProfile(payload);
  },

  async exportData() {
    return accountRepository.exportData();
  },

  async deleteAccount(input: DeleteAccountInput): Promise<void> {
    const payload = toDeletionRequest(input);
    await accountRepository.deleteAccount(payload);
    await secureStore.clearSession();
  },
};
